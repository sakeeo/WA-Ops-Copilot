import { many, one, q } from './db.mjs';
import { sendText } from './sender.mjs';
import { fmtRp } from './invoice.mjs';

const OWNER_WA = process.env.OWNER_WA || 'owner';

/**
 * Payment reminders at H+1 and H+3 for invoiced (unpaid) orders.
 * Stops automatically once the order is paid.
 */
export async function runReminders() {
  const rows = await many(
    `select i.id as invoice_id, i.number, i.pdf_url, i.issued_at, i.reminder_count,
            o.code, o.total, c.wa_id, c.name
       from invoices i
       join orders o on o.id = i.order_id
       join customers c on c.id = o.customer_id
      where o.status = 'invoiced'
        and i.reminder_count < 2
      order by i.issued_at asc`
  );

  let sent = 0;
  for (const r of rows) {
    const ageDays = Math.floor((Date.now() - new Date(r.issued_at).getTime()) / 86400000);
    const due = (ageDays >= 1 && r.reminder_count === 0) || (ageDays >= 3 && r.reminder_count === 1);
    if (!due) continue;
    const text =
      `Pengingat pembayaran untuk pesanan ${r.code}.\n` +
      `Jumlah: Rp${fmtRp(r.total)}\n` +
      `Invoice: ${r.number}\n` +
      `Bayar di: http://localhost:8080${r.pdf_url}\n\n` +
      `Jika sudah membayar, mohon abaikan pesan ini. Terima kasih 🙏`;
    try {
      await sendText(r.wa_id, text);
      await q(`update invoices set reminded_at=now(), reminder_count=reminder_count+1 where id=$1`, [r.invoice_id]);
      sent += 1;
    } catch (err) {
      console.error('reminder send error', err.message);
    }
  }
  return { candidates: rows.length, sent };
}

/**
 * Daily digest: orders, revenue, unpaid, unanswered chats, open handoffs.
 */
export async function runDigest() {
  const stats = await one(
    `select
       (select count(*) from orders where created_at::date = current_date) as orders_today,
       (select coalesce(sum(total),0) from orders
          where created_at::date = current_date and status in ('confirmed','invoiced','paid')) as revenue_today,
       (select count(*) from orders where status = 'invoiced') as unpaid_orders,
       (select count(*) from handoffs where status = 'open') as open_handoffs,
       (select count(*) from conversations where last_message_at::date = current_date) as active_chats,
       (select count(*) from messages m
          join conversations c on c.id = m.conversation_id
         where m.direction = 'in' and m.created_at::date = current_date) as inbound_today`
  );

  const business = await one(`select name from businesses order by created_at limit 1`);
  const text = [
    `📊 Laporan Harian — ${business?.name || 'Warung'}`,
    `Tanggal: ${new Date().toLocaleDateString('id-ID')}`,
    '',
    `• Pesanan hari ini: ${stats.orders_today}`,
    `• Omzet hari ini: Rp${fmtRp(stats.revenue_today)}`,
    `• Pesanan belum dibayar: ${stats.unpaid_orders}`,
    `• Chat aktif hari ini: ${stats.active_chats} (${stats.inbound_today} pesan masuk)`,
    `• Handoff terbuka: ${stats.open_handoffs}`,
  ].join('\n');

  await sendText(OWNER_WA, text);
  return { ...stats, text };
}
