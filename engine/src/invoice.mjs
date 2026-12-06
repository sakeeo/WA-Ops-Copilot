import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { q, one } from './db.mjs';

const DATA_DIR = process.env.DATA_DIR || './data';
const GOTENBERG_URL = process.env.GOTENBERG_URL || 'http://gotenberg:3000';

export function fmtRp(n) {
  const num = Number(n || 0);
  return num.toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

export function buildInvoiceHtml({ business, order, product, qty, subtotal, deliveryFee, total, number, dueAt }) {
  const rows = `
    <tr>
      <td>${escapeHtml(product.name)}</td>
      <td class="num">${qty} × Rp${fmtRp(product.price)}</td>
      <td class="num">Rp${fmtRp(subtotal)}</td>
    </tr>`;
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<style>
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color:#1f2937; padding:32px; }
  h1 { font-size:20px; margin:0 0 4px; }
  .muted { color:#6b7280; font-size:12px; }
  .head { display:flex; justify-content:space-between; border-bottom:2px solid #16a34a; padding-bottom:12px; margin-bottom:16px; }
  table { width:100%; border-collapse:collapse; margin-top:12px; }
  th, td { text-align:left; padding:8px; border-bottom:1px solid #e5e7eb; font-size:13px; }
  .num { text-align:right; }
  .total { font-weight:700; font-size:15px; }
  .box { margin-top:20px; padding:12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; font-size:13px; }
</style></head><body>
  <div class="head">
    <div>
      <h1>${escapeHtml(business?.name || 'Warung')}</h1>
      <div class="muted">${escapeHtml(business?.address || '')}</div>
    </div>
    <div style="text-align:right">
      <strong>INVOICE</strong><br>
      <span class="muted">${escapeHtml(number)}</span><br>
      <span class="muted">Order ${escapeHtml(order.code)}</span>
    </div>
  </div>
  <div class="muted">Tanggal: ${new Date().toLocaleDateString('id-ID')} &nbsp;•&nbsp; Jatuh tempo: ${dueAt ? new Date(dueAt).toLocaleDateString('id-ID') : '-'}</div>
  <table>
    <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Jumlah</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <table style="margin-top:8px">
    <tr><td>Subtotal</td><td class="num">Rp${fmtRp(subtotal)}</td></tr>
    <tr><td>Ongkir</td><td class="num">Rp${fmtRp(deliveryFee)}</td></tr>
    <tr><td class="total">Total</td><td class="num total">Rp${fmtRp(total)}</td></tr>
  </table>
  <div class="box">
    <strong>Instruksi pembayaran</strong><br>
    Transfer ke <strong>BCA 1234567890 a.n. Warung Bu Sari</strong><br>
    atau scan QRIS di kasir. Cantumkan kode <strong>${escapeHtml(order.code)}</strong> pada berita transfer.
  </div>
</body></html>`;
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/**
 * Render HTML → PDF via Gotenberg, persist to data/invoices, record invoice row,
 * and mark the order invoiced. Returns the invoice row.
 */
export async function issueInvoice({ business, order, product, qty, subtotal, deliveryFee, total }) {
  const number = `INV-${order.code}`;
  const dueAt = new Date(Date.now() + 24 * 3600 * 1000); // due H+1
  const html = buildInvoiceHtml({ business, order, product, qty, subtotal, deliveryFee, total, number, dueAt });

  const dir = path.join(DATA_DIR, 'invoices');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${order.code}.pdf`);
  const pdfUrl = `/files/invoices/${order.code}.pdf`;

  let rendered = false;
  try {
    const form = new FormData();
    form.append('files', new Blob([html], { type: 'text/html' }), 'index.html');
    const res = await fetch(`${GOTENBERG_URL}/forms/chromium/convert/html`, { method: 'POST', body: form });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(file, buf);
      rendered = true;
    } else {
      console.error('gotenberg status', res.status);
    }
  } catch (err) {
    console.error('gotenberg error', err.message);
  }

  if (!rendered) {
    // Fallback: keep the HTML so the demo still shows something.
    await writeFile(file.replace(/\.pdf$/, '.html'), html);
  }

  const inv = await one(
    `insert into invoices (order_id, number, pdf_url, due_at)
     values ($1,$2,$3,$4)
     on conflict (order_id) do update set pdf_url=excluded.pdf_url
     returning *`,
    [order.id, number, pdfUrl, dueAt]
  );
  await q(`update orders set status='invoiced', updated_at=now() where id=$1`, [order.id]);
  return inv;
}
