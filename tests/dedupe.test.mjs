import test from 'node:test';
import assert from 'node:assert/strict';

const hasDb = Boolean(process.env.DATABASE_URL);

test('duplicate wa_message_id is processed exactly once (idempotency)', { skip: !hasDb && 'DATABASE_URL not set' }, async () => {
  const { handleInbound } = await import('../engine/src/flow.mjs');
  const { q, pool } = await import('../engine/src/db.mjs');

  const wa = 'test-' + Date.now();
  const mid = 'mid-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  const payload = { wa_id: wa, wa_message_id: mid, body: 'Berapa harga nasi goreng?' };

  const first = await handleInbound(payload);
  const second = await handleInbound(payload);
  const third = await handleInbound(payload);

  assert.equal(first.duplicate, false, 'first delivery is processed');
  assert.equal(second.duplicate, true, 'second delivery is ignored');
  assert.equal(third.duplicate, true, 'third delivery is ignored');

  const res = await q('select count(*)::int as c from messages where wa_message_id=$1', [mid]);
  assert.equal(res.rows[0].c, 1, 'only one stored message');

  await pool.end();
});
