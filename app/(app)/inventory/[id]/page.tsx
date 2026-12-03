import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBatches, getMovements, getProduct, getProducts, getRecipes, usageRates } from '@/lib/data';
import { dateTime, productLabel, rm, shortDate, trackingLink } from '@/lib/format';
import { ProductForm, StockOutForm, CountForm } from '@/components/forms';
import { Flash } from '@/components/ui';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

const REASON: Record<string, string> = {
  sale: 'Sold',
  stock_out: 'Taken out',
  received: 'Received',
  count: 'Count correction',
  opening: 'Starting stock',
};

export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const id = decodeURIComponent((await params).id);
  const flash = await searchParams;
  const [product, all, recipes, moves, batches, usage] = await Promise.all([
    getProduct(id),
    getProducts(),
    getRecipes(),
    getMovements(id),
    getBatches(id),
    usageRates(),
  ]);
  if (!product) notFound();
  const byId = new Map(all.map((p) => [p.id, p]));

  // Look up the orders behind each sale so the history shows where every unit went.
  const orderIds = [...new Set(moves.filter((m) => m.ref_type === 'order' && m.ref_id).map((m) => m.ref_id as string))];
  const { data: orderRows } = orderIds.length
    ? await db().from('orders').select('id, order_ref, channel, status, tracking_number, tracking_url').in('id', orderIds)
    : { data: [] as any[] };
  const orders = new Map((orderRows ?? []).map((o: any) => [o.id, o]));

  const uses: Record<string, number> = {};
  for (const r of recipes.filter((r) => r.parent_id === id)) uses[r.component_id] = r.qty;
  const usedBy = recipes.filter((r) => r.component_id === id).map((r) => byId.get(r.parent_id)).filter(Boolean);
  const rate = usage.rates.get(id);
  const sold30 = moves.filter((m) => (m.reason === 'sale' || m.reason === 'stock_out') && Date.now() - new Date(m.created_at).getTime() < 30 * 86400000).reduce((a, m) => a - m.delta, 0);
  const isBundle = product.kind === 'bundle';

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb"><Link href={`/inventory?tab=${product.kind}`}>Inventory</Link> · <span className="mono">{product.id}</span></div>
          <h1>{productLabel(product)}</h1>
        </div>
      </div>
      <Flash params={flash} />

      {!isBundle && (
        <section className="kpis">
          <div className="card kpi hero"><span className="label">In stock</span><span className="value">{product.stock}</span><span className="delta flat">{product.stock <= product.low_at ? `At or below ${product.low_at}, reorder` : `Warns at ${product.low_at}`}</span></div>
          <div className="card kpi"><span className="label">Used, 30 days</span><span className="value">{sold30}</span></div>
          <div className="card kpi"><span className="label">Days left</span><span className="value">{rate ? Math.round(product.stock / rate) : 'n/a'}</span></div>
          <div className="card kpi"><span className="label">{product.kind === 'packaging' ? 'Cost each' : 'Price'}</span><span className="value">{product.kind === 'packaging' ? (product.unit_cost != null ? rm(product.unit_cost) : 'n/a') : rm(product.price)}</span></div>
        </section>
      )}

      <div className="grid">
        <section className="card span-7">
          <div className="card-head"><h2>Where it went and where it came from</h2><span className="small muted">Latest first</span></div>
          {moves.length ? (
            <div className="list">
              {moves.map((m) => {
                const o = m.ref_type === 'order' ? orders.get(m.ref_id) : null;
                const b = m.ref_type === 'batch' ? batches.find((x) => x.id === m.ref_id) : null;
                const link = o ? trackingLink(o) : null;
                return (
                  <div key={m.id} className="row">
                    <span className="row-main">
                      <span className="row-title small">
                        {REASON[m.reason] || m.reason}
                        {o && (
                          <> · <Link href={`/orders/${o.id}`}>{o.order_ref || 'order'}</Link></>
                        )}
                        {b && <> · {b.supplier || 'supplier'}</>}
                      </span>
                      <span className="row-sub tiny">
                        {dateTime(m.created_at)}
                        {m.note ? ` · ${m.note}` : ''}
                        {o?.tracking_number ? ` · ${o.tracking_number}` : ''}
                      </span>
                    </span>
                    <span className="row-end">
                      {link && <a className="btn small" href={link} target="_blank" rel="noopener noreferrer">Track</a>}
                      <span className="mono" style={{ color: m.delta < 0 ? 'var(--bad)' : 'var(--good)', minWidth: 48, textAlign: 'right' }}>
                        {m.delta > 0 ? '+' : ''}{m.delta}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty">{isBundle ? 'Bundles are not stocked. Their parts are taken out when one sells.' : 'No stock changes yet.'}</div>
          )}
        </section>

        <div className="span-5" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!isBundle && (
            <section className="card form">
              <h2>Take out of stock</h2>
              <p className="tiny muted" style={{ margin: 0 }}>For anything that leaves without a platform order: creator samples, giveaways, expo sales, damaged.</p>
              <StockOutForm productId={product.id} hasPackaging={Object.keys(uses).length > 0} />
            </section>
          )}
          {!isBundle && (
            <section className="card form">
              <h2>Count</h2>
              <CountForm productId={product.id} current={product.stock} />
            </section>
          )}
          <section className="card blue">
            <div className="card-head"><h2>Purchases</h2><Link href="/inbound">Add purchase</Link></div>
            {batches.length ? (
              <div className="list">
                {batches.map((b) => (
                  <div key={b.id} className="row">
                    <span className="row-main">
                      <span className="row-title small">{b.supplier || 'Supplier not set'} · {b.qty_received ?? b.qty_ordered} units</span>
                      <span className="row-sub tiny">Ordered {shortDate(b.ordered_at)}{b.received_at ? `, received ${shortDate(b.received_at)}` : ''}{b.unit_cost != null ? ` · ${rm(b.unit_cost)} each` : ''}</span>
                    </span>
                    <span className={`pill ${b.status === 'received' ? 'ok' : b.status === 'cancelled' ? 'bad' : 'warn'}`}>{b.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty small">No purchases recorded yet.</div>
            )}
          </section>
          {usedBy.length > 0 && (
            <section className="card">
              <h2>Used by</h2>
              <p className="small muted">{usedBy.map((p) => productLabel(p!)).join(', ')}</p>
            </section>
          )}
        </div>
      </div>

      <details className="panel">
        <summary>Edit details and packaging rules</summary>
        <div>
          <ProductForm
            initial={product}
            uses={uses}
            packaging={all.filter((p) => p.kind === 'packaging').map((p) => ({ id: p.id, label: p.variant || p.name }))}
            products={product.kind === 'bundle' ? all.filter((p) => p.kind === 'product').map((p) => ({ id: p.id, label: productLabel(p) })) : []}
          />
        </div>
      </details>
    </>
  );
}
