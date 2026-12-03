import { getOrders, getProducts } from '@/lib/data';
import { OrderRow } from '@/components/ui';
import { setOrderStatus } from '@/app/actions';

export const dynamic = 'force-dynamic';

export default async function LogisticsPage() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [open, recent, products] = await Promise.all([
    getOrders({ status: ['to_ship', 'shipped'], limit: 500 }),
    getOrders({ status: ['delivered', 'returned'], from: since, limit: 200 }),
    getProducts(),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const toShip = open.filter((o) => o.status === 'to_ship').sort((a, b) => a.order_date.localeCompare(b.order_date));
  const transit = open
    .filter((o) => o.status === 'shipped')
    .sort((a, b) => (a.shipped_at || a.order_date).localeCompare(b.shipped_at || b.order_date));
  const stuck = transit.filter((o) => Date.now() - new Date(o.shipped_at || o.order_date).getTime() > 7 * 86400000);
  const delivered = recent.filter((o) => o.status === 'delivered');
  const returned = recent.filter((o) => o.status === 'returned');

  const quick = (id: string, status: string, label: string) => (
    <form action={setOrderStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className="btn small" type="submit">{label}</button>
    </form>
  );

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Logistics</div>
          <h1>Where every parcel is</h1>
        </div>
      </div>

      <section className="kpis" aria-label="Shipping numbers">
        <div className="card kpi hero"><span className="label">To ship</span><span className="value">{toShip.length}</span><span className="delta flat">Oldest first below</span></div>
        <div className="card kpi"><span className="label">In transit</span><span className="value">{transit.length}</span></div>
        <div className="card kpi"><span className="label">Over 7 days</span><span className="value" style={{ color: stuck.length ? 'var(--bad)' : undefined }}>{stuck.length}</span></div>
        <div className="card kpi"><span className="label">Delivered, 30 days</span><span className="value">{delivered.length}</span></div>
      </section>

      <section className="card">
        <div className="card-head"><h2>To ship</h2><span className="small muted">Red age means waiting over 2 days</span></div>
        {toShip.length ? (
          <div className="list">
            {toShip.map((o) => (
              <div key={o.id}>
                <OrderRow order={o} products={byId} showAge />
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">Nothing waiting to ship.</div>
        )}
      </section>

      <section className="card">
        <div className="card-head"><h2>In transit</h2><span className="small muted">Red age means over 7 days since shipping</span></div>
        {transit.length ? (
          <div className="list">
            {transit.map((o) => (
              <div key={o.id} style={{ borderBottom: '1px solid var(--line)' }}>
                <OrderRow order={o} products={byId} showAge />
                <div className="chips" style={{ paddingBottom: 12 }}>
                  {quick(o.id, 'delivered', 'Mark delivered')}
                  {quick(o.id, 'returned', 'Mark returned')}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">No parcels on the road.</div>
        )}
      </section>

      <div className="grid">
        <section className="card span-7">
          <div className="card-head"><h2>Delivered, last 30 days</h2></div>
          {delivered.length ? (
            <div className="list">{delivered.slice(0, 30).map((o) => <OrderRow key={o.id} order={o} products={byId} />)}</div>
          ) : (
            <div className="empty">No deliveries recorded in the last 30 days.</div>
          )}
        </section>
        <section className="card span-5">
          <div className="card-head"><h2>Returned, last 30 days</h2></div>
          {returned.length ? (
            <div className="list">{returned.map((o) => <OrderRow key={o.id} order={o} products={byId} />)}</div>
          ) : (
            <div className="empty">No returns.</div>
          )}
          <p className="tiny muted" style={{ margin: '12px 0 0' }}>A return does not put stock back by itself, because returned items are not always sellable. Add them back with Count on the product.</p>
        </section>
      </div>
    </>
  );
}
