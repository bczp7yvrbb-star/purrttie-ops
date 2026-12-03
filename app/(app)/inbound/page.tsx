import Link from 'next/link';
import { getBatches, getProducts } from '@/lib/data';
import { productLabel, rm, shortDate, daysSince } from '@/lib/format';
import { BatchForm, ReceiveForm } from '@/components/forms';
import { cancelBatch } from '@/app/actions';
import { Flash } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function InboundPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const [batches, products] = await Promise.all([getBatches(), getProducts()]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const open = batches.filter((b) => b.status === 'ordered' || b.status === 'shipped');
  const done = batches.filter((b) => b.status === 'received' || b.status === 'cancelled');
  const onTheWay = open.reduce((a, b) => a + b.qty_ordered, 0);
  const spend = batches.filter((b) => b.status !== 'cancelled' && b.unit_cost != null).reduce((a, b) => a + (b.qty_received ?? b.qty_ordered) * (b.unit_cost ?? 0), 0);

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Inbound</div>
          <h1>Where stock comes from</h1>
        </div>
      </div>
      <Flash params={params} />

      <section className="kpis">
        <div className="card kpi hero"><span className="label">Units on the way</span><span className="value">{onTheWay}</span><span className="delta flat">{open.length} open purchase{open.length === 1 ? '' : 's'}</span></div>
        <div className="card kpi"><span className="label">Received batches</span><span className="value">{batches.filter((b) => b.status === 'received').length}</span></div>
        <div className="card kpi"><span className="label">Recorded spend</span><span className="value">{rm(spend, 0)}</span></div>
        <div className="card kpi"><span className="label">Suppliers</span><span className="value">{new Set(batches.map((b) => b.supplier).filter(Boolean)).size}</span></div>
      </section>

      <section className="card">
        <div className="card-head"><h2>On the way</h2></div>
        {open.length ? (
          <div className="list">
            {open.map((b) => {
              const late = b.eta && new Date(b.eta) < new Date();
              return (
                <div key={b.id} className="row" style={{ alignItems: 'flex-start' }}>
                  <span className="row-main">
                    <Link href={`/inventory/${encodeURIComponent(b.product_id)}`} className="row-title">{productLabel(byId.get(b.product_id))}</Link>
                    <span className="row-sub">
                      {b.qty_ordered} units from {b.supplier || 'supplier not set'} · ordered {shortDate(b.ordered_at)} ({daysSince(b.ordered_at)}d ago)
                      {b.eta ? ` · expected ${shortDate(b.eta)}` : ''}
                    </span>
                    <span className="row-sub tiny mono">{[b.forwarder, b.tracking_number].filter(Boolean).join(' · ')}</span>
                    {b.notes && <span className="row-sub tiny">{b.notes}</span>}
                    <div style={{ marginTop: 8 }}><ReceiveForm id={b.id} ordered={b.qty_ordered} /></div>
                  </span>
                  <span className="row-end">
                    {late && <span className="pill bad">Late</span>}
                    <span className={`pill ${b.status === 'shipped' ? 'shipped' : 'to_ship'}`}>{b.status === 'shipped' ? 'Shipped' : 'Ordered'}</span>
                    {(b.tracking_url || b.tracking_number) && (
                      <a className="btn small" target="_blank" rel="noopener noreferrer" href={b.tracking_url || `https://parcelsapp.com/en/tracking/${encodeURIComponent(b.tracking_number!)}`}>Track</a>
                    )}
                    <form action={cancelBatch}>
                      <input type="hidden" name="id" value={b.id} />
                      <button className="btn small danger" type="submit">Cancel</button>
                    </form>
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">Nothing on the way. Record your next purchase below.</div>
        )}
      </section>

      <details className="panel" open={!batches.length}>
        <summary>Record a purchase</summary>
        <div>
          <BatchForm products={products.filter((p) => p.kind !== 'bundle').map((p) => ({ id: p.id, label: productLabel(p) }))} />
        </div>
      </details>

      <section className="card">
        <div className="card-head"><h2>History</h2></div>
        {done.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Item</th><th>Supplier</th><th>Ordered</th><th>Received</th><th className="n">Units</th><th className="n">Cost each</th><th>Status</th></tr></thead>
              <tbody>
                {done.map((b) => (
                  <tr key={b.id}>
                    <td><Link href={`/inventory/${encodeURIComponent(b.product_id)}`}>{productLabel(byId.get(b.product_id))}</Link></td>
                    <td>{b.supplier}</td>
                    <td>{shortDate(b.ordered_at)}</td>
                    <td>{shortDate(b.received_at)}</td>
                    <td className="n">{b.qty_received ?? b.qty_ordered}{b.qty_received != null && b.qty_received !== b.qty_ordered ? ` of ${b.qty_ordered}` : ''}</td>
                    <td className="n">{b.unit_cost != null ? rm(b.unit_cost) : ''}</td>
                    <td><span className={`pill ${b.status === 'received' ? 'ok' : 'bad'}`}>{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">Received purchases show here.</div>
        )}
      </section>
    </>
  );
}
