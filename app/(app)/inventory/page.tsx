import Link from 'next/link';
import { getProducts, getRecipes, usageRates } from '@/lib/data';
import { rm } from '@/lib/format';
import { Flash } from '@/components/ui';

export const dynamic = 'force-dynamic';

const TABS = [
  { key: 'product', label: 'Products' },
  { key: 'packaging', label: 'Packaging' },
  { key: 'bundle', label: 'Bundles' },
];

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const tab = TABS.some((t) => t.key === params.tab) ? params.tab! : 'product';
  const [products, recipes, usage] = await Promise.all([getProducts(), getRecipes(), usageRates()]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const shown = products.filter((p) => p.kind === tab && (p.active || params.all));

  const groups = new Map<string, typeof shown>();
  for (const p of shown) groups.set(p.name, [...(groups.get(p.name) ?? []), p]);

  const units = products.filter((p) => p.kind === 'product').reduce((a, p) => a + p.stock, 0);
  const value = products.filter((p) => p.kind === 'product').reduce((a, p) => a + p.stock * p.price, 0);
  const low = products.filter((p) => p.kind !== 'bundle' && p.active && p.stock <= p.low_at).length;

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Inventory</div>
          <h1>Stock on hand</h1>
        </div>
        <div className="topbar-actions">
          <Link href="/inventory/new" className="btn primary">Add product</Link>
        </div>
      </div>
      <Flash params={params} />

      <section className="kpis" aria-label="Stock numbers">
        <div className="card kpi hero"><span className="label">Retail value in stock</span><span className="value">{rm(value, 0)}</span><span className="delta flat">At your selling prices</span></div>
        <div className="card kpi"><span className="label">Product units</span><span className="value">{units}</span></div>
        <div className="card kpi"><span className="label">Low or out</span><span className="value" style={{ color: low ? 'var(--warn)' : undefined }}>{low}</span></div>
        <div className="card kpi"><span className="label">SKUs</span><span className="value">{products.filter((p) => p.kind === 'product' && p.active).length}</span></div>
      </section>

      <div className="chips" role="group" aria-label="Type">
        {TABS.map((t) => (
          <Link key={t.key} href={`/inventory?tab=${t.key}`} className="chip" aria-current={tab === t.key ? 'true' : undefined}>{t.label}</Link>
        ))}
      </div>

      {[...groups.entries()].map(([name, items]) => (
        <section key={name} className="card">
          <div className="card-head">
            <h2>{name}</h2>
            {tab !== 'bundle' && <span className="mono small muted">{items.reduce((a, p) => a + p.stock, 0)} units</span>}
          </div>
          <div className="list">
            {items.map((p) => {
              const rate = usage.rates.get(p.id);
              const days = rate ? Math.round(p.stock / rate) : null;
              const uses = recipes.filter((r) => r.parent_id === p.id).map((r) => `${r.qty > 1 ? r.qty + ' × ' : ''}${byId.get(r.component_id)?.variant || r.component_id}`);
              return (
                <Link key={p.id} href={`/inventory/${encodeURIComponent(p.id)}`} className="row">
                  <span className="row-main">
                    <span className="row-title">
                      {p.variant || p.name}{' '}
                      {!p.active && <span className="pill">Hidden</span>}
                      {p.kind !== 'bundle' && p.stock <= 0 && <span className="pill bad">Out</span>}
                      {p.kind !== 'bundle' && p.stock > 0 && p.stock <= p.low_at && <span className="pill low">Low</span>}
                    </span>
                    <span className="row-sub mono tiny">{p.id}{p.kind !== 'packaging' ? ` · ${rm(p.price)}` : ''}</span>
                    {uses.length > 0 && <span className="row-sub tiny">{p.kind === 'bundle' ? 'Contains' : 'Each sale also uses'}: {uses.join(', ')}</span>}
                  </span>
                  <span className="row-end">
                    {days !== null && p.kind !== 'bundle' && <span className={`pill ${days <= 14 ? 'bad' : days <= 30 ? 'warn' : ''}`}>~{days}d left</span>}
                    {p.kind !== 'bundle' && <span className="big-num">{p.stock}</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      {!shown.length && <div className="card empty">Nothing here yet.</div>}
      {!params.all && products.some((p) => !p.active && p.kind === tab) && (
        <Link href={`/inventory?tab=${tab}&all=1`} className="small">Show hidden items</Link>
      )}
      <p className="tiny muted">Days left comes from how fast each item was used (sales and stock outs) over the last 30 days.</p>
    </>
  );
}
