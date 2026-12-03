export const CHANNELS = [
  { id: 'website', label: 'Website', short: 'Web' },
  { id: 'shopee_my', label: 'Shopee MY', short: 'SPE MY' },
  { id: 'shopee_sg', label: 'Shopee SG', short: 'SPE SG' },
  { id: 'tiktok', label: 'TikTok Shop', short: 'TikTok' },
  { id: 'lazada', label: 'Lazada', short: 'Lazada' },
  { id: 'other', label: 'Other', short: 'Other' },
] as const;

export const STATUSES = [
  { id: 'to_ship', label: 'To ship' },
  { id: 'shipped', label: 'In transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'returned', label: 'Returned' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

export const COURIERS = ['J&T Express', 'SPX Express', 'Lazada Express (LEX)', 'Ninja Van', 'Pos Laju', 'DHL eCommerce', 'Flash Express', 'City-Link', 'Self pickup', 'Other'];

export const STOCK_OUT_REASONS = ['Creator sample', 'Giveaway', 'Expo or offline sale', 'Damaged', 'Lost', 'Personal use', 'Other'];

export function channelLabel(id: string): string {
  return CHANNELS.find((c) => c.id === id)?.label ?? id;
}
export function statusLabel(id: string): string {
  return STATUSES.find((s) => s.id === id)?.label ?? id;
}

export function rm(n: number | string | null | undefined, decimals = 2): string {
  const v = Number(n) || 0;
  return 'RM' + v.toLocaleString('en-MY', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function num(n: number): string {
  return (Number(n) || 0).toLocaleString('en-MY');
}

const TZ = 'Asia/Kuala_Lumpur';

// YYYY-MM-DD in Malaysia time.
export function myDay(d: Date | string): string {
  return new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
}

export function shortDate(d: Date | string | null | undefined): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-MY', { timeZone: TZ, day: 'numeric', month: 'short' });
}

export function dateTime(d: Date | string | null | undefined): string {
  if (!d) return '';
  return new Date(d).toLocaleString('en-MY', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function daysSince(d: Date | string | null | undefined): number | null {
  if (!d) return null;
  return Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
}

export function productLabel(p: { name: string; variant?: string | null } | null | undefined): string {
  if (!p) return 'Unknown item';
  return p.variant ? `${p.name} · ${p.variant}` : p.name;
}

// A link anyone can open to follow a parcel. Uses the stored link if there is one.
export function trackingLink(o: { tracking_url?: string | null; tracking_number?: string | null }): string | null {
  if (o.tracking_url) return o.tracking_url;
  if (o.tracking_number) return `https://parcelsapp.com/en/tracking/${encodeURIComponent(o.tracking_number.trim())}`;
  return null;
}
