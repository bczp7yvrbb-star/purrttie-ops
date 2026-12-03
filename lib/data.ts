import 'server-only';
import { db, getSetting } from '@/lib/db';
import { myDay } from '@/lib/format';

export type Product = {
  id: string;
  name: string;
  variant: string;
  kind: 'product' | 'packaging' | 'bundle';
  stock: number;
  price: number;
  unit_cost: number | null;
  low_at: number;
  sort: number;
  active: boolean;
};

export type OrderItem = {
  id: number;
  product_id: string | null;
  raw_sku: string | null;
  raw_title: string | null;
  qty: number;
  unit_price: number;
};

export type Order = {
  id: string;
  channel: string;
  external_id: string | null;
  order_ref: string | null;
  order_date: string;
  customer: string | null;
  total: number;
  status: string;
  courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  notes: string | null;
  source: 'manual' | 'sync';
  affects_stock: boolean;
  created_at: string;
  order_items: OrderItem[];
};

export type Batch = {
  id: string;
  product_id: string;
  supplier: string | null;
  qty_ordered: number;
  qty_received: number | null;
  unit_cost: number | null;
  forwarder: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  ordered_at: string;
  eta: string | null;
  received_at: string | null;
  status: string;
  notes: string | null;
};

const ORDER_COLS =
  'id, channel, external_id, order_ref, order_date, customer, total, status, courier, tracking_number, tracking_url, shipped_at, delivered_at, notes, source, affects_stock, created_at, order_items(id, product_id, raw_sku, raw_title, qty, unit_price)';

function fail(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Could not load ${what}: ${error.message}`);
}

export async function getProducts(includeInactive = true): Promise<Product[]> {
  let q = db().from('products').select('*').order('sort').order('id');
  if (!includeInactive) q = q.eq('active', true);
  const { data, error } = await q;
  fail(error, 'products');
  return (data ?? []).map((p) => ({ ...p, price: Number(p.price), unit_cost: p.unit_cost == null ? null : Number(p.unit_cost) }));
}

export async function getProduct(id: string): Promise<Product | null> {
  const { data, error } = await db().from('products').select('*').eq('id', id).maybeSingle();
  fail(error, 'product');
  return data ? { ...data, price: Number(data.price), unit_cost: data.unit_cost == null ? null : Number(data.unit_cost) } : null;
}

export async function getRecipes(): Promise<{ parent_id: string; component_id: string; qty: number }[]> {
  const { data, error } = await db().from('recipes').select('parent_id, component_id, qty');
  fail(error, 'packaging rules');
  return data ?? [];
}

export async function getOrders(opts: {
  from?: string;
  to?: string;
  channel?: string;
  status?: string | string[];
  q?: string;
  limit?: number;
}): Promise<Order[]> {
  let q = db().from('orders').select(ORDER_COLS).order('order_date', { ascending: false });
  if (opts.from) q = q.gte('order_date', opts.from);
  if (opts.to) q = q.lt('order_date', opts.to);
  if (opts.channel) q = q.eq('channel', opts.channel);
  if (Array.isArray(opts.status)) q = q.in('status', opts.status);
  else if (opts.status) q = q.eq('status', opts.status);
  if (opts.q) {
    const s = opts.q.replace(/[%,()]/g, ' ').trim();
    if (s) q = q.or(`order_ref.ilike.%${s}%,tracking_number.ilike.%${s}%,customer.ilike.%${s}%,notes.ilike.%${s}%`);
  }
  q = q.limit(opts.limit ?? 1000);
  const { data, error } = await q;
  fail(error, 'orders');
  return (data ?? []).map(normalOrder);
}

export async function getOrder(id: string): Promise<Order | null> {
  const { data, error } = await db().from('orders').select(ORDER_COLS).eq('id', id).maybeSingle();
  fail(error, 'order');
  return data ? normalOrder(data) : null;
}

function normalOrder(o: any): Order {
  return {
    ...o,
    total: Number(o.total),
    order_items: (o.order_items ?? []).map((i: any) => ({ ...i, unit_price: Number(i.unit_price) })),
  };
}

export async function getBatches(productId?: string): Promise<Batch[]> {
  let q = db().from('inbound_batches').select('*').order('ordered_at', { ascending: false }).order('created_at', { ascending: false });
  if (productId) q = q.eq('product_id', productId);
  const { data, error } = await q;
  fail(error, 'purchase batches');
  return (data ?? []).map((b) => ({ ...b, unit_cost: b.unit_cost == null ? null : Number(b.unit_cost) }));
}

export async function getMovements(productId: string, limit = 200) {
  const { data, error } = await db()
    .from('movements')
    .select('id, delta, reason, ref_type, ref_id, note, created_at')
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(limit);
  fail(error, 'stock history');
  return data ?? [];
}

export async function getStockStart(): Promise<Date> {
  const v = await getSetting('stock_start');
  return v ? new Date(v) : new Date();
}

// How fast each item is used up (sales plus stock outs), per day, over the last 30 days of tracking.
export async function usageRates(): Promise<{ rates: Map<string, number>; windowDays: number }> {
  const start = await getStockStart();
  const since = new Date(Math.max(Date.now() - 30 * 86400000, start.getTime()));
  const windowDays = Math.max(1, (Date.now() - since.getTime()) / 86400000);
  const { data, error } = await db()
    .from('movements')
    .select('product_id, delta')
    .in('reason', ['sale', 'stock_out'])
    .gte('created_at', since.toISOString())
    .limit(20000);
  fail(error, 'stock usage');
  const used = new Map<string, number>();
  for (const m of data ?? []) used.set(m.product_id, (used.get(m.product_id) ?? 0) - m.delta);
  const rates = new Map<string, number>();
  for (const [id, u] of used) if (u > 0) rates.set(id, u / windowDays);
  return { rates, windowDays };
}

export async function getUnmatched() {
  const { data, error } = await db()
    .from('order_items')
    .select('raw_sku, raw_title, qty, order_id, orders!inner(order_ref, channel)')
    .is('product_id', null)
    .limit(2000);
  fail(error, 'unmatched items');
  const groups = new Map<string, { key: string; sku: string | null; title: string | null; qty: number; orders: Set<string> }>();
  for (const r of (data ?? []) as any[]) {
    const key = (r.raw_sku || r.raw_title || '').toLowerCase();
    if (!key) continue;
    const g = groups.get(key) ?? { key, sku: r.raw_sku, title: r.raw_title, qty: 0, orders: new Set<string>() };
    g.qty += r.qty;
    g.orders.add(r.orders?.order_ref || r.order_id);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ ...g, orders: [...g.orders] }));
}

export async function getAliases() {
  const { data, error } = await db().from('sku_aliases').select('alias, product_id').order('alias');
  fail(error, 'SKU names');
  return data ?? [];
}

// ---- Date ranges (Malaysia time) -------------------------------------------------

export type Range = { key: string; from: string; to: string; label: string; days: string[] };

function dayStartUTC(day: string): Date {
  return new Date(`${day}T00:00:00+08:00`);
}
function addDays(day: string, n: number): string {
  const d = dayStartUTC(day);
  d.setUTCDate(d.getUTCDate() + n);
  return myDay(d);
}

export function rangeFrom(params: { r?: string; from?: string; to?: string }, earliest?: string): Range {
  const today = myDay(new Date());
  const key = params.r || (params.from && params.to ? 'custom' : '30d');
  let from = today;
  let to = today;
  let label = 'Today';
  if (key === '7d') { from = addDays(today, -6); label = 'Last 7 days'; }
  else if (key === '30d') { from = addDays(today, -29); label = 'Last 30 days'; }
  else if (key === '90d') { from = addDays(today, -89); label = 'Last 90 days'; }
  else if (key === 'month') { from = today.slice(0, 8) + '01'; label = 'This month'; }
  else if (key === 'lastmonth') {
    const firstThis = today.slice(0, 8) + '01';
    to = addDays(firstThis, -1);
    from = to.slice(0, 8) + '01';
    label = 'Last month';
  } else if (key === 'all') { from = earliest || addDays(today, -364); label = 'All time'; }
  else if (key === 'custom' && params.from && params.to) {
    from = params.from <= params.to ? params.from : params.to;
    to = params.from <= params.to ? params.to : params.from;
    label = `${from} to ${to}`;
  }
  const days: string[] = [];
  for (let d = from, i = 0; d <= to && i < 800; d = addDays(d, 1), i++) days.push(d);
  return {
    key,
    from: dayStartUTC(from).toISOString(),
    to: dayStartUTC(addDays(to, 1)).toISOString(),
    label,
    days,
  };
}

export function previousRange(r: Range): Range {
  const n = r.days.length;
  const first = r.days[0];
  const prevFrom = addDays(first, -n);
  const days: string[] = [];
  for (let i = 0; i < n; i++) days.push(addDays(prevFrom, i));
  return { key: 'prev', from: dayStartUTC(prevFrom).toISOString(), to: dayStartUTC(first).toISOString(), label: 'Previous period', days };
}
