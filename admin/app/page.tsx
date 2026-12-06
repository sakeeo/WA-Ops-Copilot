import Link from 'next/link';
import { query } from '@/lib/db';
import { rp, dt, statusClass } from '@/lib/format';

export const dynamic = 'force-dynamic';

type Stats = {
  orders_today: number;
  revenue_total: string;
  unpaid: number;
  open_handoffs: number;
  conversations: number;
  inbound: number;
};

type Order = {
  id: string;
  code: string;
  status: string;
  total: string;
  method: string;
  created_at: string;
  customer_name: string | null;
  wa_id: string;
};

export default async function Dashboard() {
  const [stats] = await query<Stats>(`
    select
      (select count(*)::int from orders where created_at::date = current_date) as orders_today,
      (select coalesce(sum(total),0) from orders where status in ('confirmed','invoiced','paid')) as revenue_total,
      (select count(*)::int from orders where status = 'invoiced') as unpaid,
      (select count(*)::int from handoffs where status = 'open') as open_handoffs,
      (select count(*)::int from conversations) as conversations,
      (select count(*)::int from messages where direction = 'in') as inbound
  `);

  const recent = await query<Order>(`
    select o.id, o.code, o.status, o.total, o.method, o.created_at,
           c.name as customer_name, c.wa_id
      from orders o
      join customers c on c.id = o.customer_id
     order by o.created_at desc
     limit 8
  `);

  return (
    <>
      <h1>Dashboard</h1>
      <p className="sub">Ringkasan operasional warung — data langsung dari database.</p>

      <div className="grid">
        <div className="stat">
          <div className="label">Pesanan hari ini</div>
          <div className="value">{stats?.orders_today ?? 0}</div>
        </div>
        <div className="stat">
          <div className="label">Total omzet</div>
          <div className="value accent">{rp(stats?.revenue_total)}</div>
        </div>
        <div className="stat">
          <div className="label">Belum dibayar</div>
          <div className="value">{stats?.unpaid ?? 0}</div>
        </div>
        <div className="stat">
          <div className="label">Handoff terbuka</div>
          <div className="value">{stats?.open_handoffs ?? 0}</div>
        </div>
        <div className="stat">
          <div className="label">Percakapan</div>
          <div className="value">{stats?.conversations ?? 0}</div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 15, marginTop: 0 }}>Pesanan terbaru</h2>
        {recent.length === 0 ? (
          <div className="empty">Belum ada pesanan. Coba kirim pesan di simulator.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Kode</th>
                <th>Pelanggan</th>
                <th>Metode</th>
                <th>Total</th>
                <th>Status</th>
                <th>Waktu</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id}>
                  <td className="mono">{o.code}</td>
                  <td>{o.customer_name || o.wa_id}</td>
                  <td>{o.method}</td>
                  <td>{rp(o.total)}</td>
                  <td>
                    <span className={statusClass(o.status)}>{o.status}</span>
                  </td>
                  <td>{dt(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="msg">
        Lihat <Link href="/orders" style={{ color: 'var(--accent2)' }}>semua pesanan</Link>,{' '}
        <Link href="/conversations" style={{ color: 'var(--accent2)' }}>percakapan</Link>, atau{' '}
        <Link href="/handoffs" style={{ color: 'var(--accent2)' }}>antrean handoff</Link>.
      </p>
    </>
  );
}
