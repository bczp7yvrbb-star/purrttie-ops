import type { Order, Product } from '@/lib/data';
import { CHANNELS, channelLabel, myDay, productLabel, rm, shortDate } from '@/lib/format';

export type Line = { key: string; label: string; productId: string | null; units: number; revenue: number };

// Split an order's total across its lines. Uses each line's price, or the order total by quantity when no prices were entered.
function lineRevenue(o: Order): number[] {
  const priced = o.order_items.map((i) => i.qty * (i.unit_price || 0));
  const sum = priced.reduce((a, b) => a + b, 0);
  if (sum > 0) return priced;
  const qty = o.order_items.reduce((a, i) => a + i.qty, 0) || 1;
  return o.order_items.map((i) => (o.total * i.qty) / qty);
}

export function summarize(orders: Order[], products: Map<string, Product>, days: string[]) {
  const live = orders.filter((o) => o.status !== 'cancelled');
  const byDay = new Map(days.map((d) => [d, { revenue: 0, units: 0, orders: 0 }]));
  const byChannel = new Map<string, { revenue: number; orders: number }>();
  const lines = new Map<string, Line>();
  let revenue = 0;
  let units = 0;

  for (const o of live) {
    revenue += o.total;
    const day = byDay.get(myDay(o.order_date));
    const ch = byChannel.get(o.channel) ?? { revenue: 0, orders: 0 };
    ch.revenue += o.total;
    ch.orders += 1;
    byChannel.set(o.channel, ch);
    const rev = lineRevenue(o);
    let orderUnits = 0;
    o.order_items.forEach((i, idx) => {
      const p = i.product_id ? products.get(i.product_id) : undefined;
      if (p?.kind === 'packaging') return;
      orderUnits += i.qty;
      const key = i.product_id || (i.raw_title || i.raw_sku || 'unknown').toLowerCase();
      const l = lines.get(key) ?? { key, label: p ? productLabel(p) : i.raw_title || i.raw_sku || 'Unknown item', productId: i.product_id, units: 0, revenue: 0 };
      l.units += i.qty;
      l.revenue += rev[idx];
      lines.set(key, l);
    });
    units += orderUnits;
    if (day) {
      day.revenue += o.total;
      day.units += orderUnits;
      day.orders += 1;
    }
  }

  return {
    revenue,
    orders: live.length,
    cancelled: orders.length - live.length,
    units,
    aov: live.length ? revenue / live.length : 0,
    byDay: days.map((d) => ({ day: d, ...byDay.get(d)! })),
    byChannel: CHANNELS.map((c) => ({ id: c.id, label: c.label, ...(byChannel.get(c.id) ?? { revenue: 0, orders: 0 }) })).filter(
      (c) => c.orders > 0,
    ),
    top: [...lines.values()].sort((a, b) => b.revenue - a.revenue || b.units - a.units),
  };
}

export type Insight = { text: string; tone: 'good' | 'warn' | 'bad' | 'info' };

export function buildInsights(args: {
  now: ReturnType<typeof summarize>;
  prev: ReturnType<typeof summarize>;
  products: Product[];
  rates: Map<string, number>;
  trackingDays: number;
  openOrders: Order[];
  rangeDays: number;
  unmatched: number;
}): Insight[] {
  const { now, prev, products, rates, trackingDays, openOrders, rangeDays, unmatched } = args;
  const out: Insight[] = [];

  if (now.orders === 0) {
    out.push({ text: 'No orders in this period yet. Pick a wider date range, or add marketplace orders under Orders.', tone: 'info' });
  } else {
    if (prev.revenue > 0) {
      const pct = ((now.revenue - prev.revenue) / prev.revenue) * 100;
      if (Math.abs(pct) >= 5) {
        out.push({
          text: `Revenue is ${pct > 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(0)}% on the previous ${rangeDays} days (${rm(now.revenue, 0)} vs ${rm(prev.revenue, 0)}).`,
          tone: pct > 0 ? 'good' : 'bad',
        });
      }
    }
    const topCh = [...now.byChannel].sort((a, b) => b.revenue - a.revenue)[0];
    if (topCh && now.revenue > 0) {
      const share = (topCh.revenue / now.revenue) * 100;
      out.push({
        text: `${topCh.label} brought in ${share.toFixed(0)}% of revenue from ${topCh.orders} order${topCh.orders === 1 ? '' : 's'}.${share > 70 && now.byChannel.length > 1 ? ' Sales lean heavily on one channel.' : ''}`,
        tone: 'info',
      });
    }
    const best = now.top[0];
    if (best) out.push({ text: `Best seller: ${best.label}, ${best.units} unit${best.units === 1 ? '' : 's'} for about ${rm(best.revenue, 0)}.`, tone: 'good' });
    if (now.cancelled > 0) out.push({ text: `${now.cancelled} order${now.cancelled === 1 ? ' was' : 's were'} cancelled in this period.`, tone: 'warn' });
  }

  // Shipping
  const late = openOrders.filter((o) => o.status === 'to_ship' && Date.now() - new Date(o.order_date).getTime() > 2 * 86400000);
  if (late.length) out.push({ text: `${late.length} order${late.length === 1 ? ' has' : 's have'} waited more than 2 days to ship.`, tone: 'bad' });
  const stuck = openOrders.filter((o) => o.status === 'shipped' && Date.now() - new Date(o.shipped_at || o.order_date).getTime() > 7 * 86400000);
  if (stuck.length) out.push({ text: `${stuck.length} parcel${stuck.length === 1 ? ' has' : 's have'} been in transit over 7 days. Check them in Logistics.`, tone: 'warn' });

  // Stock
  const runOut = products
    .filter((p) => p.kind !== 'bundle' && p.active && rates.get(p.id))
    .map((p) => ({ p, days: p.stock / rates.get(p.id)! }))
    .filter((x) => x.days <= 30)
    .sort((a, b) => a.days - b.days);
  for (const x of runOut.slice(0, 3)) {
    out.push({
      text: `${productLabel(x.p)} runs out in about ${Math.max(0, Math.round(x.days))} days at the current pace (${x.p.stock} left). Reorder now.`,
      tone: x.days <= 14 ? 'bad' : 'warn',
    });
  }
  if (trackingDays < 7) out.push({ text: `Stock pace is based on ${Math.max(1, Math.round(trackingDays))} day${Math.round(trackingDays) === 1 ? '' : 's'} of tracking, so days left will settle after a week.`, tone: 'info' });

  if (rangeDays >= 14 && now.orders > 0) {
    const sold = new Set(now.top.map((l) => l.productId).filter(Boolean));
    const idle = products.filter((p) => p.kind === 'product' && p.active && p.stock > 0 && !sold.has(p.id));
    if (idle.length) {
      const held = idle.reduce((a, p) => a + p.stock, 0);
      out.push({
        text: `No sales in this period for ${idle.slice(0, 4).map(productLabel).join(', ')}${idle.length > 4 ? ` and ${idle.length - 4} more` : ''}. They hold ${held} units of stock.`,
        tone: 'warn',
      });
    }
  }
  if (unmatched > 0) out.push({ text: `${unmatched} website item name${unmatched === 1 ? ' is' : 's are'} not matched to a product, so stock did not change for them. Fix in Settings.`, tone: 'bad' });

  return out;
}

export function dayTick(day: string): string {
  return shortDate(`${day}T12:00:00+08:00`);
}

export { channelLabel };
