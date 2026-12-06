import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fmtRp } from './invoice.mjs';

const DATA_DIR = process.env.DATA_DIR || './data';
const OUTBOX = path.join(DATA_DIR, 'outbox.log');

export function isDemo() {
  return process.env.DEMO_MODE !== 'false' || !process.env.WA_ACCESS_TOKEN;
}

/**
 * Send a text message. Demo mode appends to data/outbox.log (no Meta account).
 * Production uses WhatsApp Cloud API.
 */
export async function sendText(waId, text) {
  if (isDemo()) {
    await mkdir(DATA_DIR, { recursive: true });
    await appendFile(OUTBOX, `[${new Date().toISOString()}] -> ${waId}\n${text}\n\n`);
    return { demo: true, to: waId };
  }
  const url = `https://graph.facebook.com/v21.0/${process.env.WA_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: waId,
      type: 'text',
      text: { body: text },
    }),
  });
  return { demo: false, status: res.status };
}

export function money(n) {
  return 'Rp' + fmtRp(n);
}
