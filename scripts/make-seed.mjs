// Builds supabase/seed.sql from scripts/v1-data.json (the stock in the V1 tracker).
// Run: node scripts/make-seed.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('./v1-data.json', import.meta.url), 'utf8'));
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const lines = [
  '-- Purrttie Ops: starting data copied from the V1 stock tracker.',
  '-- Run once, after schema.sql. Running it again resets these products to the numbers below.',
  'begin;',
];

const row = (p, kind) =>
  `(${q(p.id)}, ${q(p.name)}, ${q(p.variant || '')}, ${q(kind)}, ${p.stock ?? 0}, ${p.price ?? 0}, ${p.sort ?? 0})`;

const all = [
  ...data.products.map((p) => row(p, 'product')),
  ...data.packaging.map((p) => row(p, 'packaging')),
  ...data.bundles.map((p) => row({ ...p, stock: 0 }, 'bundle')),
];
lines.push(
  'insert into products (id, name, variant, kind, stock, price, sort) values',
  all.join(',\n') ,
  'on conflict (id) do update set name = excluded.name, variant = excluded.variant, kind = excluded.kind,',
  '  stock = excluded.stock, price = excluded.price, sort = excluded.sort;',
);

const recipes = [];
for (const p of data.products) for (const c of p.uses) recipes.push(`(${q(p.id)}, ${q(c)}, 1)`);
for (const b of data.bundles) for (const c of b.parts) recipes.push(`(${q(b.id)}, ${q(c)}, 1)`);
lines.push(
  'insert into recipes (parent_id, component_id, qty) values',
  recipes.join(',\n'),
  'on conflict (parent_id, component_id) do nothing;',
);

lines.push(
  'insert into sku_aliases (alias, product_id) values',
  data.aliases.map(([a, p]) => `(${q(a)}, ${q(p)})`).join(',\n'),
  'on conflict (alias) do update set product_id = excluded.product_id;',
);

// Record the starting count so every product's history begins with where it stood.
lines.push(
  "insert into movements (product_id, delta, reason, ref_type, note)",
  "select id, stock, 'opening', 'opening', 'Starting stock from V1' from products",
  "where kind <> 'bundle' and not exists (select 1 from movements m where m.product_id = products.id and m.reason = 'opening');",
);

// Stock changes start now: older website orders are imported for reports only.
lines.push("update settings set value = now()::text where key = 'stock_start';", 'commit;', '');

writeFileSync(new URL('../supabase/seed.sql', import.meta.url), lines.join('\n'));
console.log('Wrote supabase/seed.sql with', all.length, 'products');
