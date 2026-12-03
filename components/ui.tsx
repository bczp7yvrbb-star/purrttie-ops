import Link from 'next/link';
import { channelLabel, statusLabel, trackingLink, rm, shortDate, productLabel, daysSince } from '@/lib/format';
import { Icons } from '@/components/icons';
import type { Order, Product } from '@/lib/data';

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill ${status}`}>{statusLabel(status)}</span>;
}

export function ChannelPill({ channel }: { channel: string }) {
  return <span className="pill ch">{channelLabel(channel)}</span>;
}

export function TrackButton({ order }: { order: Pick<Order, 'tracking_url' | 'tracking_number'> }) {
  const href = trackingLink(order);
  if (!href) return null;
  return (
    <a className="btn small" href={href} target="_blank" rel="noopener noreferrer">
      Track <Icons.external />
    </a>
  );
}

export function Delta({ now, before, money = false, invert = false }: { now: number; before: number; money?: boolean; invert?: boolean }) {
  if (!before && !now) return <span className="delta flat">No change</span>;
  if (!before) return <span className="delta up">New this period</span>;
  const pct = ((now - before) / before) * 100;
  const up = pct > 0.5;
  const down = pct < -0.5;
  const good = invert ? down : up;
  const cls = up || down ? (good ? 'up' : 'down') : 'flat';
  const arrow = up ? '▲' : down ? '▼' : '•';
  return (
    <span className={`delta ${cls}`} title={`Previous period: ${money ? rm(before) : before}`}>
      {arrow} {Math.abs(pct).toFixed(0)}% vs previous
    </span>
  );
}

export function itemsSummary(order: Order, products: Map<string, Product>): string {
  return order.order_items
    .filter((i) => i.qty > 0)
    .map((i) => {
      const p = i.product_id ? products.get(i.product_id) : null;
      const name = p ? productLabel(p) : i.raw_title || i.raw_sku || 'Unknown item';
      return `${i.qty} × ${name}`;
    })
    .join(', ');
}

export function OrderRow({ order, products, showAge = false }: { order: Order; products: Map<string, Product>; showAge?: boolean }) {
  const unmatched = order.order_items.some((i) => !i.product_id && i.qty > 0);
  const ageFrom = order.status === 'shipped' ? order.shipped_at || order.order_date : order.order_date;
  const age = daysSince(ageFrom);
  return (
    <div className="row">
      <Link href={`/orders/${order.id}`} className="row-main" style={{ textDecoration: 'none' }}>
        <span className="row-title">
          {order.order_ref || 'No order number'} <span className="muted small">· {shortDate(order.order_date)}</span>
        </span>
        <span className="row-sub">{itemsSummary(order, products) || 'No items'}</span>
        {(order.tracking_number || order.courier) && (
          <span className="row-sub mono tiny">
            {order.courier ? `${order.courier} ` : ''}
            {order.tracking_number || ''}
          </span>
        )}
      </Link>
      <div className="row-end">
        <ChannelPill channel={order.channel} />
        <StatusPill status={order.status} />
        {unmatched && <span className="pill warn">SKU not matched</span>}
        {showAge && age !== null && (
          <span className={`pill ${age >= (order.status === 'shipped' ? 7 : 2) ? 'bad' : ''}`}>{age === 0 ? 'Today' : `${age}d`}</span>
        )}
        <span className="mono small">{rm(order.total)}</span>
        <TrackButton order={order} />
      </div>
    </div>
  );
}

export function Flash({ params }: { params: Record<string, string | undefined> }) {
  if (params.saved) return <div className="msg ok" role="status">Saved.</div>;
  if (params.deleted) return <div className="msg ok" role="status">Deleted, and its stock has been put back.</div>;
  return null;
}
