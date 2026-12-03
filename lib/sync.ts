import 'server-only';
import { db, getSetting, setSetting } from '@/lib/db';
import { fetchShopifyOrders, shopCheck, shopifyReady } from '@/lib/shopify';

export type SyncResult = { ok: boolean; at: string; count: number; error?: string; skipped?: string; store?: string; domain?: string; scope?: string; found?: number; tests?: number };

const STALE_MINUTES = 10;

export async function lastSync(): Promise<SyncResult | null> {
  const raw = await getSetting('shopify_last_sync');
  try {
    return raw ? (JSON.parse(raw) as SyncResult) : null;
  } catch {
    return null;
  }
}

// Pull website orders from Shopify into the database. `force` skips the "synced recently" check;
// `full` re-reads every order Shopify allows (safe: saving the same order twice changes nothing).
export async function syncShopify(force = false, full = false): Promise<SyncResult> {
  const at = new Date().toISOString();
  if (!shopifyReady()) return { ok: false, at, count: 0, skipped: 'Shopify is not connected yet' };

  if (!force) {
    const prev = await lastSync();
    if (prev?.ok && Date.now() - new Date(prev.at).getTime() < STALE_MINUTES * 60000) {
      return { ...prev, skipped: 'Synced recently' };
    }
  }

  const since = await getSetting('shopify_synced_until');
  let count = 0;
  try {
    // Look back a few minutes past the last sync so nothing on the boundary is missed.
    const from = since && !full ? new Date(new Date(since).getTime() - 5 * 60000).toISOString() : null;
    const { orders, found, tests } = await fetchShopifyOrders(from);
    const shop = full ? await shopCheck() : null;
    for (const payload of orders) {
      const { error } = await db().rpc('save_order', { payload });
      if (error) throw new Error(`Saving order ${payload.order_ref}: ${error.message}`);
      count++;
    }
    await setSetting('shopify_synced_until', at);
    const result: SyncResult = { ok: true, at, count, found, tests, ...(shop ?? {}) };
    await setSetting('shopify_last_sync', JSON.stringify(result));
    return result;
  } catch (e) {
    const result: SyncResult = { ok: false, at, count, error: e instanceof Error ? e.message : String(e) };
    await setSetting('shopify_last_sync', JSON.stringify(result));
    return result;
  }
}
