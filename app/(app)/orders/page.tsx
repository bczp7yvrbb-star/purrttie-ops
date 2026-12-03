import Link from 'next/link';
import { getOrders, getProducts, rangeFrom } from '@/lib/data';
import { CHANNELS, STATUSES, rm } from '@/lib/format';
import { Flash, OrderRow } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const range = params.r || (params.from && params.to) ? rangeFrom(params) : null;
  const [orders, products] = await Promise.all([
    getOrders({
      channel: params.channel || undefined,
      status: params.status || undefined,
      q: params.q || undefined,
      from: range?.from,
      to: range?.to,
      limit: 500,
    }),
    getProducts(),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const total = orders.filter((o) => o.status !== 'cancelled').reduce((a, o) => a + o.total, 0);

  const link = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v) next.set(k, v);
    const qs = next.toString();
    return `/orders${qs ? `?${qs}` : ''}`;
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Orders</div>
          <h1>All channels</h1>
        </div>
        <div className="topbar-actions">
          <Link href="/orders/new" className="btn primary">Add order</Link>
        </div>
      </div>
      <Flash params={params} />

      <section className="card form">
        <div className="chips" role="group" aria-label="Channel">
          <Link className="chip" href={link({ channel: undefined })} aria-current={!params.channel ? 'true' : undefined}>All channels</Link>
          {CHANNELS.map((c) => (
            <Link key={c.id} className="chip" href={link({ channel: c.id })} aria-current={params.channel === c.id ? 'true' : undefined}>{c.label}</Link>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Status">
          <Link className="chip" href={link({ status: undefined })} aria-current={!params.status ? 'true' : undefined}>Any status</Link>
          {STATUSES.map((s) => (
            <Link key={s.id} className="chip" href={link({ status: s.id })} aria-current={params.status === s.id ? 'true' : undefined}>{s.label}</Link>
          ))}
        </div>
        <form method="get" action="/orders" className="inline-form">
          {params.channel && <input type="hidden" name="channel" value={params.channel} />}
          {params.status && <input type="hidden" name="status" value={params.status} />}
          <label className="field" htmlFor="q" style={{ flex: '3 1 220px' }}>
            Search
            <input id="q" name="q" type="search" defaultValue={params.q || ''} placeholder="Order number, tracking number, customer" />
          </label>
          <button className="btn" type="submit">Search</button>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>{orders.length} order{orders.length === 1 ? '' : 's'}</h2>
          <span className="mono small muted">{rm(total)} excluding cancelled</span>
        </div>
        {orders.length ? (
          <div className="list">{orders.map((o) => <OrderRow key={o.id} order={o} products={byId} />)}</div>
        ) : (
          <div className="empty">No orders match. Website orders appear here by themselves; add Shopee, Lazada and TikTok orders with Add order.</div>
        )}
      </section>
    </>
  );
}
