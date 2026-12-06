import Link from 'next/link';
import { query } from '@/lib/db';
import { rp, dt, statusClass } from '@/lib/format';

export const dynamic = 'force-dynamic';

type Stats = {
  orders_today: number;
  unpaid: number;
  open_handoffs: number;
  conversations: number;
};

type SeriesDay = {
  day: string;
  revenue: string;
  orders: number;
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
      (select count(*)::int from orders where status = 'invoiced') as unpaid,
      (select count(*)::int from handoffs where status = 'open') as open_handoffs,
      (select count(*)::int from conversations) as conversations
  `);

  const series = await query<SeriesDay>(`
    select to_char(d::date, 'YYYY-MM-DD') as day,
           coalesce(sum(o.total), 0)::text as revenue,
           count(o.id)::int as orders
      from generate_series(current_date - interval '6 days', current_date, interval '1 day') d
      left join orders o
        on o.created_at::date = d::date
       and o.status in ('confirmed', 'invoiced', 'paid')
     group by d
     order by d
  `);

  const recent = await query<Order>(`
    select o.id, o.code, o.status, o.total, o.method, o.created_at,
           c.name as customer_name, c.wa_id
      from orders o
      join customers c on c.id = o.customer_id
     order by o.created_at desc
     limit 8
  `);

  const maxRev = Math.max(0, ...series.map((s) => Number(s.revenue)));
  const todayRev = Number(series[series.length - 1]?.revenue ?? 0);
  const yesterdayRev = Number(series[series.length - 2]?.revenue ?? 0);
  const weekTotal = series.reduce((sum, s) => sum + Number(s.revenue), 0);
  const todayKey = series[series.length - 1]?.day;

  let deltaText = 'Belum ada omzet hari ini';
  if (todayRev > 0) {
    if (yesterdayRev > 0) {
      const pct = ((todayRev - yesterdayRev) / yesterdayRev) * 100;
      deltaText = `${pct >= 0 ? '+' : ''}${pct.toFixed(0)}% vs kemarin`;
    } else {
      deltaText = `+${rp(todayRev)} vs kemarin`;
    }
  }

  const today = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const statRows = [
    { k: 'Pesanan hari ini', v: stats?.orders_today ?? 0 },
    { k: 'Belum dibayar', v: stats?.unpaid ?? 0 },
    { k: 'Handoff terbuka', v: stats?.open_handoffs ?? 0 },
    { k: 'Percakapan', v: stats?.conversations ?? 0 },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="sub">Operasional Warung Bu Sari, hari ini</p>
        </div>
        <div className="page-meta">{today}</div>
      </div>

      <div className="overview">
        <section className="card">
          <div className="panel-head">
            <span className="label">Omzet, 7 hari terakhir</span>
            <span className="meta">Total {rp(weekTotal)}</span>
          </div>
          <div className="figure">{rp(todayRev)}</div>
          <div className="delta">{deltaText}</div>
          <div className="chart" role="img" aria-label="Omzet tujuh hari terakhir">
            {series.map((d) => {
              const rev = Number(d.revenue);
              const h = maxRev > 0 ? Math.max(4, Math.round((rev / maxRev) * 100)) : 4;
              const isToday = d.day === todayKey;
              const label = new Date(d.day).toLocaleDateString('id-ID', { weekday: 'short' });
              return (
                <div className="col" key={d.day}>
                  <div className="bar-wrap">
                    <div
                      className={isToday ? 'bar today' : 'bar'}
                      style={{ height: `${h}%` }}
                      title={`${label}: ${rp(rev)}`}
                    />
                  </div>
                  <span className={isToday ? 'day today' : 'day'}>{label}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="panel-head">
            <span className="label">Hari ini</span>
          </div>
          <div className="stat-list">
            {statRows.map((row) => (
              <div className="stat-row" key={row.k}>
                <span className="k">{row.k}</span>
                <span className="v">{row.v}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="panel-head">
          <span className="label">Pesanan terbaru</span>
          <Link href="/orders" className="link">
            Semua pesanan
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="empty">Belum ada pesanan. Coba kirim pesan di simulator.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Kode</th>
                <th>Pelanggan</th>
                <th>Metode</th>
                <th className="num">Total</th>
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
                  <td className="num">{rp(o.total)}</td>
                  <td>
                    <span className={statusClass(o.status)}>{o.status}</span>
                  </td>
                  <td className="mono" style={{ color: 'var(--text-2)' }}>
                    {dt(o.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
