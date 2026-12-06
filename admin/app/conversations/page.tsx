import { query } from '@/lib/db';
import { dt } from '@/lib/format';

export const dynamic = 'force-dynamic';

type Conv = {
  id: string;
  state: string;
  handoff: boolean;
  last_message_at: string | null;
  wa_id: string;
  name: string | null;
  last_msg: string | null;
  msg_count: number;
};

export default async function ConversationsPage() {
  const convs = await query<Conv>(`
    select c.id, c.state, c.handoff, c.last_message_at, cu.wa_id, cu.name,
      (select body from messages m where m.conversation_id = c.id order by m.created_at desc limit 1) as last_msg,
      (select count(*)::int from messages m where m.conversation_id = c.id) as msg_count
      from conversations c
      join customers cu on cu.id = c.customer_id
     order by c.last_message_at desc nulls last
     limit 100
  `);

  return (
    <>
      <h1>Percakapan</h1>
      <p className="sub">State machine tiap pelanggan + pesan terakhir.</p>

      <div className="card">
        {convs.length === 0 ? (
          <div className="empty">Belum ada percakapan.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Pelanggan</th>
                <th>State</th>
                <th>Pesan terakhir</th>
                <th>Jumlah</th>
                <th>Terakhir aktif</th>
              </tr>
            </thead>
            <tbody>
              {convs.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.name || c.wa_id}
                    <div className="tag mono">{c.wa_id}</div>
                  </td>
                  <td>
                    <span className={c.handoff ? 'badge red' : 'badge'}>{c.state}</span>
                  </td>
                  <td>
                    <div className="msg clamp">{c.last_msg || '-'}</div>
                  </td>
                  <td>{c.msg_count}</td>
                  <td>{dt(c.last_message_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
