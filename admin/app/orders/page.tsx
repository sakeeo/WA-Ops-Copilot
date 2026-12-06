import { query } from '@/lib/db';
import { rp, dt, statusClass } from '@/lib/format';

export const dynamic = 'force-dynamic';

type Order = {
  id: string;
  code: string;
  status: string;
  subtotal: string;
  delivery_fee: string;
  total: string;
  method: string;
  address: string | null;
  created_at: string;
  customer_name: string | null;
  wa_id: string;
  items: string | null;
  invoice_number: string | null;
};

export default async function OrdersPage() {
  const orders = await query<Order>(`
    select o.*, c.name as customer_name, c.wa_id,
      (select string_agg(oi.qty || '× ' || coalesce(p.name, '?'), ', ')
         from order_items oi left join products p on p.id = oi.product_id
        where oi.order_id = o.id) as items,
      (select number from invoices where order_id = o.id) as invoice_number
      from orders o
      join customers c on c.id = o.customer_id
     order by o.created_at desc
     limit 100
  `);

  return (
    <>
      <h1>Pesanan</h1>
      <p className="sub">Total dihitung server-side dari item & harga katalog — bukan dari teks AI.</p>

      <div className="card">
        {orders.length === 0 ? (
          <div className="empty">Belum ada pesanan.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Kode / Invoice</th>
                <th>Pelanggan</th>
                <th>Item</th>
                <th>Metode</th>
                <th>Total</th>
                <th>Status</th>
                <th>Waktu</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="mono">
                    {o.code}
                    {o.invoice_number ? <div className="tag">{o.invoice_number}</div> : null}
                  </td>
                  <td>
                    {o.customer_name || o.wa_id}
                    <div className="tag mono">{o.wa_id}</div>
                  </td>
                  <td>{o.items || '-'}</td>
                  <td>
                    {o.method}
                    {o.address ? <div className="tag">{o.address}</div> : null}
                  </td>
                  <td>
                    {rp(o.total)}
                    <div className="tag">ongkir {rp(o.delivery_fee)}</div>
                  </td>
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
    </>
  );
}
