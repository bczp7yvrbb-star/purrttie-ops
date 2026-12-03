'use client';

import { useActionState } from 'react';
import { saveProduct, stockOut, setCount, saveBatch, receiveBatch, addAlias, type ActionState } from '@/app/actions';
import { STOCK_OUT_REASONS } from '@/lib/format';

function Msg({ state }: { state: ActionState }) {
  if (state?.error) return <div className="msg error" role="alert">{state.error}</div>;
  if (state?.ok) return <div className="msg ok" role="status">{state.ok}</div>;
  return null;
}

type Opt = { id: string; label: string };

export function ProductForm({
  initial,
  packaging,
  products,
  uses,
}: {
  initial?: { id: string; name: string; variant: string; kind: string; price: number; unit_cost: number | null; low_at: number; sort: number; active: boolean };
  packaging: Opt[];
  products: Opt[];
  uses: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(saveProduct, undefined);
  const editing = Boolean(initial);
  return (
    <form action={action} className="form">
      {initial && <input type="hidden" name="original_id" value={initial.id} />}
      <div className="fields two">
        <label className="field" htmlFor="name">
          Product name
          <input id="name" name="name" required defaultValue={initial?.name || ''} placeholder="Glide Cat Comb" />
        </label>
        <label className="field" htmlFor="variant">
          Variant <span className="hint">Colour, size or model</span>
          <input id="variant" name="variant" defaultValue={initial?.variant || ''} placeholder="E19 Everyday Comb" />
        </label>
        <label className="field" htmlFor="sku">
          SKU code {editing && <span className="hint">Cannot change once created</span>}
          <input id="sku" name="id" className="mono" required={!editing} disabled={editing} defaultValue={initial?.id || ''} placeholder="PURR-GCC-08E19" />
        </label>
        <label className="field" htmlFor="kind">
          Type
          <select id="kind" name="kind" defaultValue={initial?.kind || 'product'}>
            <option value="product">Product</option>
            <option value="packaging">Packaging material</option>
            <option value="bundle">Bundle (not stocked itself, uses its parts)</option>
          </select>
        </label>
        <label className="field" htmlFor="price">
          Price per unit sold (RM) <span className="hint">Used for estimates</span>
          <input id="price" name="price" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={initial?.price ?? ''} />
        </label>
        <label className="field" htmlFor="unit_cost">
          Landed cost per unit (RM) <span className="hint">Optional</span>
          <input id="unit_cost" name="unit_cost" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={initial?.unit_cost ?? ''} />
        </label>
        <label className="field" htmlFor="low_at">
          Warn when stock is at or below
          <input id="low_at" name="low_at" type="number" inputMode="numeric" min={0} step={1} defaultValue={initial?.low_at ?? 10} />
        </label>
        {!editing ? (
          <label className="field" htmlFor="stock">
            Starting stock
            <input id="stock" name="stock" type="number" inputMode="numeric" min={0} step={1} defaultValue={0} />
          </label>
        ) : (
          <label className="field" htmlFor="sort">
            List order <span className="hint">Lower shows first</span>
            <input id="sort" name="sort" type="number" inputMode="numeric" step={1} defaultValue={initial?.sort ?? 500} />
          </label>
        )}
      </div>
      <label className="check" htmlFor="active">
        <input id="active" name="active" type="checkbox" defaultChecked={initial?.active ?? true} />
        Show in lists and order forms
      </label>

      <fieldset style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 12, margin: 0 }}>
        <legend className="small" style={{ fontWeight: 700, padding: '0 6px' }}>Each unit sold also uses</legend>
        <p className="tiny muted" style={{ margin: '0 0 10px' }}>Set how many of each are used per unit. Leave at 0 for none. For a bundle, list its products here.</p>
        <div className="fields two">
          {[...packaging, ...products].filter((o) => o.id !== initial?.id).map((o) => (
            <label key={o.id} className="field" htmlFor={`use-${o.id}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{o.label}</span>
              <input id={`use-${o.id}`} name={`use:${o.id}`} type="number" inputMode="numeric" min={0} step={1} defaultValue={uses[o.id] ?? 0} style={{ width: 80 }} />
            </label>
          ))}
        </div>
      </fieldset>

      <Msg state={state} />
      <div>
        <button className="btn primary" type="submit" disabled={pending}>{pending ? 'Saving…' : editing ? 'Save changes' : 'Add product'}</button>
      </div>
    </form>
  );
}

export function StockOutForm({ productId, hasPackaging }: { productId: string; hasPackaging: boolean }) {
  const [state, action, pending] = useActionState(stockOut, undefined);
  return (
    <form action={action} className="form">
      <input type="hidden" name="product_id" value={productId} />
      <div className="fields three">
        <label className="field" htmlFor="so-qty">
          Quantity
          <input id="so-qty" name="qty" type="number" inputMode="numeric" min={1} step={1} defaultValue={1} required />
        </label>
        <label className="field" htmlFor="so-reason">
          Reason
          <select id="so-reason" name="reason">
            {STOCK_OUT_REASONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label className="field" htmlFor="so-note">
          Note <span className="hint">Who or where</span>
          <input id="so-note" name="note" placeholder="@creator handle, event name" />
        </label>
      </div>
      {hasPackaging && (
        <label className="check" htmlFor="so-pack">
          <input id="so-pack" name="with_packaging" type="checkbox" defaultChecked />
          Also take out its packaging
        </label>
      )}
      <Msg state={state} />
      <div><button className="btn" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Take out of stock'}</button></div>
    </form>
  );
}

export function CountForm({ productId, current }: { productId: string; current: number }) {
  const [state, action, pending] = useActionState(setCount, undefined);
  return (
    <form action={action} className="form">
      <input type="hidden" name="product_id" value={productId} />
      <div className="fields two">
        <label className="field" htmlFor="c-count">
          Counted on the shelf
          <input id="c-count" name="count" type="number" inputMode="numeric" min={0} step={1} defaultValue={current} required />
        </label>
        <label className="field" htmlFor="c-note">
          Note <span className="hint">Optional</span>
          <input id="c-note" name="note" placeholder="Monthly count" />
        </label>
      </div>
      <Msg state={state} />
      <div><button className="btn" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Set stock to this count'}</button></div>
    </form>
  );
}

export function BatchForm({ products }: { products: Opt[] }) {
  const [state, action, pending] = useActionState(saveBatch, undefined);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  return (
    <form action={action} className="form">
      <div className="fields two">
        <label className="field" htmlFor="b-product">
          Product or packaging
          <select id="b-product" name="product_id" required defaultValue="">
            <option value="" disabled>Choose</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="field" htmlFor="b-supplier">
          Supplier
          <input id="b-supplier" name="supplier" placeholder="Nanavue, Meowcook, 龙游德利克" />
        </label>
        <label className="field" htmlFor="b-qty">
          Quantity ordered
          <input id="b-qty" name="qty_ordered" type="number" inputMode="numeric" min={1} step={1} required />
        </label>
        <label className="field" htmlFor="b-cost">
          Landed cost per unit (RM) <span className="hint">Optional</span>
          <input id="b-cost" name="unit_cost" type="number" inputMode="decimal" min={0} step="0.01" />
        </label>
        <label className="field" htmlFor="b-ordered">
          Order date
          <input id="b-ordered" name="ordered_at" type="date" defaultValue={today} />
        </label>
        <label className="field" htmlFor="b-eta">
          Expected arrival <span className="hint">Optional</span>
          <input id="b-eta" name="eta" type="date" />
        </label>
        <label className="field" htmlFor="b-forwarder">
          Forwarder
          <input id="b-forwarder" name="forwarder" defaultValue="Askdeer Express" />
        </label>
        <label className="field" htmlFor="b-track">
          Tracking number <span className="hint">China or forwarder</span>
          <input id="b-track" name="tracking_number" className="mono" />
        </label>
      </div>
      <label className="field" htmlFor="b-url">
        Tracking link <span className="hint">Optional</span>
        <input id="b-url" name="tracking_url" type="url" placeholder="https://" />
      </label>
      <label className="field" htmlFor="b-notes">
        Notes
        <textarea id="b-notes" name="notes" placeholder="Taobao order number, what was paid, anything to check on arrival" />
      </label>
      <Msg state={state} />
      <div><button className="btn primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save purchase'}</button></div>
    </form>
  );
}

export function ReceiveForm({ id, ordered }: { id: string; ordered: number }) {
  const [state, action, pending] = useActionState(receiveBatch, undefined);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  if (state?.ok) return <div className="msg ok" role="status">{state.ok}</div>;
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="id" value={id} />
      <label className="field" htmlFor={`r-qty-${id}`}>
        Arrived
        <input id={`r-qty-${id}`} name="qty_received" type="number" inputMode="numeric" min={0} step={1} defaultValue={ordered} required />
      </label>
      <label className="field" htmlFor={`r-date-${id}`}>
        On
        <input id={`r-date-${id}`} name="received_at" type="date" defaultValue={today} />
      </label>
      <button className="btn primary small" type="submit" disabled={pending}>{pending ? 'Adding…' : 'Add to stock'}</button>
      {state?.error && <div className="msg error" role="alert" style={{ flexBasis: '100%' }}>{state.error}</div>}
    </form>
  );
}

export function AliasForm({ alias, products }: { alias: string; products: Opt[] }) {
  const [state, action, pending] = useActionState(addAlias, undefined);
  if (state?.ok) return <div className="msg ok" role="status">{state.ok}</div>;
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="alias" value={alias} />
      <label className="field" htmlFor={`a-${alias}`} style={{ flex: '3 1 220px' }}>
        This is
        <select id={`a-${alias}`} name="product_id" defaultValue="" required>
          <option value="" disabled>Choose the product</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <button className="btn primary small" type="submit" disabled={pending}>{pending ? 'Matching…' : 'Match'}</button>
      {state?.error && <div className="msg error" role="alert" style={{ flexBasis: '100%' }}>{state.error}</div>}
    </form>
  );
}
