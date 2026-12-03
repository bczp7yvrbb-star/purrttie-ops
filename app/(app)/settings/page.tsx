import { getAliases, getProducts, getStockStart, getUnmatched } from '@/lib/data';
import { lastSync } from '@/lib/sync';
import { shopifyReady } from '@/lib/shopify';
import { dateTime, productLabel } from '@/lib/format';
import { SyncNowButton } from '@/components/Sync';
import { AliasForm } from '@/components/forms';
import { removeAlias, logout } from '@/app/actions';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [products, unmatched, aliases, sync, start] = await Promise.all([getProducts(), getUnmatched(), getAliases(), lastSync(), getStockStart()]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const options = products.filter((p) => p.kind !== 'packaging').map((p) => ({ id: p.id, label: productLabel(p) }));

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Settings</div>
          <h1>Connections and matching</h1>
        </div>
        <form action={logout}><button className="btn small" type="submit">Sign out</button></form>
      </div>

      <div className="grid">
        <section className="card span-6 form">
          <div className="card-head"><h2>Website (Shopify)</h2><span className={`pill ${shopifyReady() ? 'ok' : 'warn'}`}>{shopifyReady() ? 'Connected' : 'Not connected'}</span></div>
          <p className="small muted" style={{ margin: 0 }}>
            New and updated purrttie.com orders come in when anyone opens the app (at most every 10 minutes) and once a day by themselves.
            Tracking numbers come from the EasyParcel booking in Shopify.
          </p>
          {sync ? (
            <div className={`msg ${sync.ok ? 'info' : 'error'}`}>
              Last sync {dateTime(sync.at)}: {sync.ok ? `${sync.count} order${sync.count === 1 ? '' : 's'} saved.${sync.store ? ` Store: ${sync.store}.` : ''}` : sync.error || sync.skipped}
            </div>
          ) : (
            <div className="msg info">Not synced yet.</div>
          )}
          {shopifyReady() && <SyncNowButton />}
        </section>

        <section className="card span-6 form">
          <div className="card-head"><h2>Shopee, Lazada, TikTok Shop</h2><span className="pill warn">Manual for now</span></div>
          <p className="small muted" style={{ margin: 0 }}>
            Add these orders with Add order. Once Shopee approves the Open Platform app, and TikTok and Lazada apps are set up, their orders can come in by themselves too.
          </p>
          <p className="small muted" style={{ margin: 0 }}>
            Stock tracking started {dateTime(start)}. Orders dated earlier show in sales reports but never change stock.
          </p>
        </section>
      </div>

      <section className="card form">
        <div className="card-head"><h2>Items not matched to a product</h2><span className={`pill ${unmatched.length ? 'bad' : 'ok'}`}>{unmatched.length}</span></div>
        <p className="small muted" style={{ margin: 0 }}>
          A website item whose SKU is unknown does not change stock. Match it once and every past and future order with that name updates.
        </p>
        {unmatched.length ? (
          <div className="list">
            {unmatched.map((u) => (
              <div key={u.key} className="row" style={{ alignItems: 'flex-start' }}>
                <span className="row-main">
                  <span className="row-title">{u.title || u.sku}</span>
                  <span className="row-sub tiny mono">{u.sku ? `SKU ${u.sku}` : 'No SKU'} · {u.qty} unit{u.qty === 1 ? '' : 's'} · orders {u.orders.slice(0, 5).join(', ')}{u.orders.length > 5 ? '…' : ''}</span>
                  <div style={{ marginTop: 8 }}><AliasForm alias={u.sku || u.title || u.key} products={options} /></div>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">Every item is matched.</div>
        )}
      </section>

      <details className="panel">
        <summary>Other names for products ({aliases.length})</summary>
        <div className="list">
          {aliases.map((a) => (
            <div key={a.alias} className="row">
              <span className="row-main">
                <span className="row-title small mono">{a.alias}</span>
                <span className="row-sub tiny">means {productLabel(byId.get(a.product_id))}</span>
              </span>
              <form action={removeAlias}>
                <input type="hidden" name="alias" value={a.alias} />
                <button className="btn small danger" type="submit">Remove</button>
              </form>
            </div>
          ))}
        </div>
      </details>
    </>
  );
}
