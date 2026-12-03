import Link from 'next/link';
import { getOrders, getProducts, getUnmatched, previousRange, rangeFrom, usageRates } from '@/lib/data';
import { summarize, buildInsights } from '@/lib/analytics';
import { RangePicker } from '@/components/RangePicker';
import { TrendChart, Bars, Ring } from '@/components/charts';
import { Delta, OrderRow } from '@/components/ui';
import { num, productLabel, rm } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const range = rangeFrom(params, '2026-07-01');
  const prev = previousRange(range);

  const [orders, prevOrders, products, open, usage, unmatched] = await Promise.all([
    getOrders({ from: range.from, to: range.to }),
    getOrders({ from: prev.from, to: prev.to }),
    getProducts(),
    getOrders({ status: ['to_ship', 'shipped'], limit: 300 }),
    usageRates(),
    getUnmatched(),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const now = summarize(orders, byId, range.days);
  const before = summarize(prevOrders, byId, prev.days);
  const insights = buildInsights({
    now,
    prev: before,
    products,
    rates: usage.rates,
    trackingDays: usage.windowDays,
    openOrders: open,
    rangeDays: range.days.length,
    unmatched: unmatched.length,
  });

  const sentOut = orders.filter((o) => ['shipped', 'delivered'].includes(o.status)).length;
  const delivered = orders.filter((o) => o.status === 'delivered').length;
  const alerts = products
    .filter((p) => p.kind !== 'bundle' && p.active)
    .map((p) => {
      const rate = usage.rates.get(p.id);
      return { p, days: rate ? p.stock / rate : null };
    })
    .filter((x) => x.p.stock <= x.p.low_at || (x.days !== null && x.days <= 30))
    .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999) || a.p.stock - b.p.stock)
    .slice(0, 6);

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Overview · {range.label}</div>
          <h1>Purrttie performance</h1>
        </div>
        <div className="topbar-actions">
          <Link href="/orders/new" className="btn primary">Add order</Link>
        </div>
      </div>

      <RangePicker range={range} path="/" />

      <section className="kpis" aria-label="Key numbers">
        <div className="card kpi hero">
          <span className="label">Revenue</span>
          <span className="value">{rm(now.revenue)}</span>
          <Delta now={now.revenue} before={before.revenue} money />
        </div>
        <div className="card kpi">
          <span className="label">Orders</span>
          <span className="value">{num(now.orders)}</span>
          <Delta now={now.orders} before={before.orders} />
        </div>
        <div className="card kpi">
          <span className="label">Units sold</span>
          <span className="value">{num(now.units)}</span>
          <Delta now={now.units} before={before.units} />
        </div>
        <div className="card kpi">
          <span className="label">Avg order</span>
          <span className="value">{rm(now.aov, 0)}</span>
          <Delta now={now.aov} before={before.aov} money />
        </div>
      </section>

      <div className="grid">
        <section className="card span-8">
          <div className="card-head">
            <h2>Revenue by day</h2>
            <div className="legend"><span>This period</span><span className="prev">Previous {range.days.length} days</span></div>
          </div>
          <TrendChart days={range.days} current={now.byDay.map((d) => d.revenue)} previous={before.byDay.map((d) => d.revenue)} />
        </section>

        <section className="card tint span-4">
          <div className="card-head"><h2>Insights</h2></div>
          <ul className="insights">
            {insights.map((i, k) => (
              <li key={k} className={i.tone}>{i.text}</li>
            ))}
          </ul>
        </section>

        <section className="card span-4">
          <div className="card-head">
            <h2>Sales by channel</h2>
            <Link href="/orders">View all</Link>
          </div>
          <Bars rows={[...now.byChannel].sort((a, b) => b.revenue - a.revenue).map((c) => ({ label: c.label, value: c.revenue, sub: `${c.orders} order${c.orders === 1 ? '' : 's'}` }))} />
        </section>

        <section className="card blue span-4">
          <div className="card-head">
            <h2>Shipping</h2>
            <Link href="/logistics">View all</Link>
          </div>
          <div className="form">
            <Ring value={sentOut} total={now.orders} label="Sent out" sub={`${sentOut} of ${now.orders} orders in this period, ${delivered} delivered`} />
            <div className="chips">
              <span className="pill to_ship">{open.filter((o) => o.status === 'to_ship').length} to ship</span>
              <span className="pill shipped">{open.filter((o) => o.status === 'shipped').length} in transit</span>
            </div>
          </div>
        </section>

        <section className="card span-4">
          <div className="card-head">
            <h2>Stock to watch</h2>
            <Link href="/inventory">View all</Link>
          </div>
          {alerts.length ? (
            <div className="list">
              {alerts.map(({ p, days }) => (
                <Link key={p.id} href={`/inventory/${encodeURIComponent(p.id)}`} className="row">
                  <span className="row-main">
                    <span className="row-title small">{productLabel(p)}</span>
                    <span className="row-sub tiny">{days !== null ? `About ${Math.max(0, Math.round(days))} days left` : `At or below ${p.low_at}`}</span>
                  </span>
                  <span className={`pill ${p.stock <= 0 ? 'bad' : 'warn'}`}>{p.stock} left</span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">Nothing is running low.</div>
          )}
        </section>

        <section className="card span-12">
          <div className="card-head">
            <h2>Top products</h2>
            <Link href="/inventory">View all</Link>
          </div>
          {now.top.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Product</th><th className="n">Units</th><th className="n">Revenue</th><th className="n hide-sm">Share</th><th className="n">In stock</th></tr>
                </thead>
                <tbody>
                  {now.top.slice(0, 10).map((l) => {
                    const p = l.productId ? byId.get(l.productId) : undefined;
                    return (
                      <tr key={l.key}>
                        <td>{p ? <Link href={`/inventory/${encodeURIComponent(p.id)}`}>{l.label}</Link> : <span>{l.label} <span className="pill warn">not matched</span></span>}</td>
                        <td className="n">{l.units}</td>
                        <td className="n">{rm(l.revenue, 0)}</td>
                        <td className="n hide-sm">{now.revenue ? ((l.revenue / now.revenue) * 100).toFixed(0) : 0}%</td>
                        <td className="n">{p && p.kind !== 'bundle' ? p.stock : ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">No sales in this period yet.</div>
          )}
        </section>

        <section className="card span-12">
          <div className="card-head">
            <h2>Latest orders</h2>
            <Link href="/orders">View all</Link>
          </div>
          {orders.length ? (
            <div className="list">
              {orders.slice(0, 5).map((o) => <OrderRow key={o.id} order={o} products={byId} />)}
            </div>
          ) : (
            <div className="empty">No orders in this period.</div>
          )}
        </section>
      </div>
    </>
  );
}
