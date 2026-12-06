import express from 'express';
import { mkdir } from 'node:fs/promises';
import { handleInbound, getCatalog } from './flow.mjs';
import { runReminders, runDigest } from './jobs.mjs';
import { sendText } from './sender.mjs';
import { q, one } from './db.mjs';

const app = express();
app.use(express.json({ limit: '1mb' }));

const DATA_DIR = process.env.DATA_DIR || './data';
await mkdir(DATA_DIR, { recursive: true }).catch(() => {});

// Serve generated invoice PDFs + demo outbox.
app.use('/files', express.static(DATA_DIR));

app.get('/', (_req, res) => {
  res.json({ service: 'wa-ops-copilot-engine', status: 'ok' });
});

app.get('/healthz', async (_req, res) => {
  try {
    await one('select 1 as ok');
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ ok: false, error: err.message });
  }
});

app.get('/catalog', async (_req, res) => {
  res.json(await getCatalog());
});

// ── Inbound message (called by n8n or the simulator directly) ──────────────
app.post('/flow/inbound', async (req, res) => {
  const { wa_id, wa_message_id, body, name } = req.body || {};
  if (!wa_id || !body) {
    return res.status(400).json({ error: 'wa_id and body are required' });
  }
  try {
    const result = await handleInbound({
      wa_id: String(wa_id),
      wa_message_id: wa_message_id || `sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      body: String(body),
      name,
    });
    res.json(result);
  } catch (err) {
    console.error('inbound error', err);
    res.status(500).json({ error: err.message });
  }
});

// ── Scheduled jobs (triggered by n8n cron workflows) ───────────────────────
app.post('/jobs/reminders', async (_req, res) => {
  try {
    res.json(await runReminders());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/jobs/digest', async (_req, res) => {
  try {
    res.json(await runDigest());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Admin approval of a handoff reply (called via n8n /webhook/approve) ─────
app.post('/handoffs/approve', async (req, res) => {
  const { handoff_id, reply } = req.body || {};
  if (!handoff_id || !reply) {
    return res.status(400).json({ error: 'handoff_id and reply are required' });
  }
  try {
    const row = await one(
      `select h.*, c.wa_id, c.id as customer_id, conv.id as conversation_id
         from handoffs h
         join conversations conv on conv.id = h.conversation_id
         join customers c on c.id = conv.customer_id
        where h.id = $1`,
      [handoff_id]
    );
    if (!row) return res.status(404).json({ error: 'handoff not found' });

    await sendText(row.wa_id, reply);
    await q(`insert into messages (conversation_id, direction, body) values ($1,'out',$2)`, [
      row.conversation_id,
      reply,
    ]);
    await q(`update handoffs set status='resolved', resolved_at=now() where id=$1`, [handoff_id]);
    await q(`update conversations set handoff=false, state='CLOSED', updated_at=now() where id=$1`, [
      row.conversation_id,
    ]);
    res.json({ ok: true, handoff_id, sent_to: row.wa_id });
  } catch (err) {
    console.error('approve error', err);
    res.status(500).json({ error: err.message });
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => {
  console.log(`wa-ops-copilot engine listening on :${port}`);
});
