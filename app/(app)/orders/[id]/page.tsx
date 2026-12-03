import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getOrder, getProducts } from '@/lib/data';
import { dateTime, productLabel, rm, trackingLink, myDay } from '@/lib/format';
import { ChannelPill, StatusPill, TrackButton, Flash } from '@/components/ui';
import { OrderForm } from '@/components/OrderForm';
import { deleteOrder, setOrderStatus } from '@/app/actions';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const flash = await searchParams;
  const [order, products] = await Promise.all([getOrder(id), getProducts()]);
  if (!order) notFound();
  const byId = new Map(products.map((p) => [p.id, p]));
  const { data: moves } = await db().from('movements').select('product_id, delta').eq('ref_type', 'order').eq('ref_id', id);
  const taken = new Map<string, number>();
  for (const m of moves ?? []) taken.set(m.product_id, (taken.get(m.product_id) ?? 0) + m.delta);
  const takenRows = [...taken.entries()].filter(([, d]) => d !== 0);
  const link = trackingLink(order);
  const synced = order.source === 'sync';

  const quick = [
    order.status === 'to_ship' && { status: 'shipped', label: 'Mark in transit' },
    ['to_ship', 'shipped'].includes(order.status) && { status: 'delivered', label: 'Mark delivered' },
    ['shipped', 'delivered'].includes(order.status) && { status: 'returned', label: 'Mark returned' },
  ].filter(Boolean) as { status: string; label: string }[];

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb"><Link href="/orders">Orders</Link> · {order.order_ref || 'Order'}</div>
          <h1>{order.order_ref || 'Order without number'}</h1>
        </div>
        <div className="topbar-actions">
          <ChannelPill channel={order.channel} />
          <StatusPill status={order.status} />
        </div>
      </div>
      <Flash params={flash} />

      <div className="grid">
        <section className="card span-7">
          <div className="card-head"><h2>Items</h2><span className="mono">{rm(order.total)}</span></div>
          <div className="list">
            {order.order_items.map((i) => {
              const p = i.product_id ? byId.get(i.product_id) : null;
              return (
                <div key={i.id} className="row">
                  <span className="row-main">
                    {p ? (
                      <Link href={`/inventory/${encodeURIComponent(p.id)}`} className="row-title">{productLabel(p)}</Link>
                    ) : (
                      <span className="row-title">{i.raw_title || i.raw_sku} <span className="pill warn">not matched</span></span>
                    )}
                    <span className="row-sub mono tiny">{p?.id || i.raw_sku || 'No SKU'}</span>
                  </span>
                  <span className="mono">{i.qty} × {rm(i.unit_price)}</span>
                </div>
              );
            })}
          </div>
          {order.order_items.some((i) => !i.product_id && i.qty > 0) && (
            <div className="msg error" style={{ marginTop: 12 }}>
              An item here is not matched to a product, so its stock did not change. <Link href="/settings">Match it in Settings</Link>.
            </div>
          )}
          <h3 style={{ marginTop: 16 }}>Taken from stock</h3>
          {takenRows.length ? (
            <p className="small muted" style={{ marginBottom: 0 }}>
              {takenRows.map(([pid, d]) => `${-d} × ${productLabel(byId.get(pid))}`).join(', ')}
            </p>
          ) : (
            <p className="small muted" style={{ marginBottom: 0 }}>
              Nothing.{' '}
              {order.status === 'cancelled'
                ? 'Cancelled orders give their stock back.'
                : !order.affects_stock
                  ? 'This order is set not to change stock.'
                  : 'This website order is from before stock tracking started, so it was already in your starting count.'}
            </p>
          )}
        </section>

        <section className="card blue span-5 form">
          <h2>Delivery</h2>
          <dl className="small" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', margin: 0 }}>
            <dt className="muted">Ordered</dt><dd style={{ margin: 0 }}>{dateTime(order.order_date)}</dd>
            <dt className="muted">Courier</dt><dd style={{ margin: 0 }}>{order.courier || 'Not booked yet'}</dd>
            <dt className="muted">Tracking</dt><dd style={{ margin: 0 }} className="mono">{order.tracking_number || 'None yet'}</dd>
            <dt className="muted">Shipped</dt><dd style={{ margin: 0 }}>{dateTime(order.shipped_at) || 'Not yet'}</dd>
            <dt className="muted">Delivered</dt><dd style={{ margin: 0 }}>{dateTime(order.delivered_at) || 'Not yet'}</dd>
            {order.customer && <><dt className="muted">Customer</dt><dd style={{ margin: 0 }}>{order.customer}</dd></>}
          </dl>
          <div className="chips">
            {link && <TrackButton order={order} />}
            {quick.map((q) => (
              <form key={q.status} action={setOrderStatus}>
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="status" value={q.status} />
                <button className="btn small" type="submit">{q.label}</button>
              </form>
            ))}
          </div>
          {synced && <p className="tiny muted" style={{ margin: 0 }}>This order comes from purrttie.com. Items and total update from Shopify; you can still change the status, tracking and notes below.</p>}
        </section>
      </div>

      <details className="panel">
        <summary>Edit order</summary>
        <div>
          <OrderForm
            products={products.filter((p) => p.kind !== 'packaging').map((p) => ({ id: p.id, label: productLabel(p), price: p.price, kind: p.kind }))}
            initial={{
              id: order.id,
              source: order.source,
              channel: order.channel,
              order_ref: order.order_ref,
              order_date: myDay(order.order_date),
              customer: order.customer,
              total: order.total,
              status: order.status,
              courier: order.courier,
              tracking_number: order.tracking_number,
              tracking_url: order.tracking_url,
              notes: order.notes,
              affects_stock: order.affects_stock,
              items: order.order_items.filter((i) => i.product_id).map((i) => ({ product_id: i.product_id!, qty: i.qty, unit_price: i.unit_price })),
            }}
          />
        </div>
      </details>

      {!synced && (
        <details className="panel">
          <summary>Delete order</summary>
          <div className="form">
            <p className="small muted" style={{ margin: 0 }}>Deleting puts every item and packaging piece back into stock. This cannot be undone.</p>
            <form action={deleteOrder}>
              <input type="hidden" name="id" value={order.id} />
              <button className="btn danger" type="submit">Delete this order</button>
            </form>
          </div>
        </details>
      )}
    </>
  );
}
