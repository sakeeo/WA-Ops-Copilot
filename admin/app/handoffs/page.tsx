import { query } from '@/lib/db';
import { dt, statusClass } from '@/lib/format';

export const dynamic = 'force-dynamic';

type Handoff = {
  id: string;
  reason: string;
  status: string;
  created_at: string;
  wa_id: string;
  name: string | null;
  last_msg: string | null;
};

export default async function HandoffsPage() {
  const open = await query<Handoff>(`
    select h.id, h.reason, h.status, h.created_at, cu.wa_id, cu.name,
      (select body from messages m where m.conversation_id = h.conversation_id order by m.created_at desc limit 1) as last_msg
      from handoffs h
      join conversations c on c.id = h.conversation_id
      join customers cu on cu.id = c.customer_id
     where h.status = 'open'
     order by h.created_at desc
  `);

  const recent = await query<Handoff>(`
    select h.id, h.reason, h.status, h.created_at, cu.wa_id, cu.name, null as last_msg
      from handoffs h
      join conversations c on c.id = h.conversation_id
      join customers cu on cu.id = c.customer_id
     where h.status <> 'open'
     order by h.created_at desc
     limit 10
  `);

  return (
    <>
      <h1>Antrean Handoff</h1>
      <p className="sub">Kasus yang diserahkan ke manusia. Setujui lalu kirim balasan.</p>

      <div className="card">
        <h2 style={{ fontSize: 15, marginTop: 0 }}>Terbuka ({open.length})</h2>
        {open.length === 0 ? (
          <div className="empty">Tidak ada handoff terbuka. 🎉</div>
        ) : (
          open.map((h) => (
            <div key={h.id} className="card handoff" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <strong>{h.name || h.wa_id}</strong>{' '}
                  <span className="tag mono">{h.wa_id}</span>
                  <div className="tag">Alasan: {h.reason} • {dt(h.created_at)}</div>
                </div>
                <span className={statusClass(h.status)}>{h.status}</span>
              </div>
              <p className="msg">Pesan terakhir: {h.last_msg || '-'}</p>
              <form action="/api/approve" method="post">
                <input type="hidden" name="handoff_id" value={h.id} />
                <textarea
                  name="reply"
                  placeholder="Tulis balasan admin untuk pelanggan…"
                  defaultValue={`Halo ${h.name || 'kak'}, terima kasih sudah menghubungi kami. Admin akan membantu Anda sekarang.`}
                />
                <div style={{ marginTop: 8 }}>
                  <button className="btn" type="submit">Setujui & Kirim</button>
                </div>
              </form>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h2 style={{ fontSize: 15, marginTop: 0 }}>Selesai terbaru</h2>
        {recent.length === 0 ? (
          <div className="empty">Belum ada handoff selesai.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Pelanggan</th>
                <th>Alasan</th>
                <th>Status</th>
                <th>Waktu</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((h) => (
                <tr key={h.id}>
                  <td>{h.name || h.wa_id}</td>
                  <td>{h.reason}</td>
                  <td>
                    <span className={statusClass(h.status)}>{h.status}</span>
                  </td>
                  <td>{dt(h.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
