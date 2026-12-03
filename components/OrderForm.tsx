'use client';

import { useActionState, useMemo, useState } from 'react';
import { saveOrder } from '@/app/actions';
import { CHANNELS, COURIERS, STATUSES } from '@/lib/format';

type P = { id: string; label: string; price: number; kind: string };
type Item = { product_id: string; qty: number; unit_price: number };
type Initial = {
  id?: string;
  source?: 'manual' | 'sync';
  channel?: string;
  order_ref?: string | null;
  order_date?: string;
  customer?: string | null;
  total?: number;
  status?: string;
  courier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  notes?: string | null;
  affects_stock?: boolean;
  items?: Item[];
};

export function OrderForm({ products, initial = {} }: { products: P[]; initial?: Initial }) {
  const [state, action, pending] = useActionState(saveOrder, undefined);
  const synced = initial.source === 'sync';
  const [items, setItems] = useState<Item[]>(initial.items?.length ? initial.items : [{ product_id: '', qty: 1, unit_price: 0 }]);
  const [total, setTotal] = useState<string>(initial.total != null ? String(initial.total) : '');
  const [totalTouched, setTotalTouched] = useState(initial.total != null);
  const priceOf = useMemo(() => new Map(products.map((p) => [p.id, p.price])), [products]);
  const sum = items.reduce((a, i) => a + (Number(i.qty) || 0) * (Number(i.unit_price) || 0), 0);

  function update(idx: number, patch: Partial<Item>) {
    setItems((list) => list.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  const productOptions = (
    <>
      <option value="">Choose product</option>
      <optgroup label="Products">
        {products.filter((p) => p.kind === 'product').map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </optgroup>
      <optgroup label="Bundles">
        {products.filter((p) => p.kind === 'bundle').map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </optgroup>
    </>
  );

  return (
    <form action={action} className="form">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="source" value={initial.source || 'manual'} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />

      {!synced && (
        <section className="card form">
          <h2>Order</h2>
          <div className="fields three">
            <label className="field" htmlFor="channel">
              Channel
              <select id="channel" name="channel" defaultValue={initial.channel || 'shopee_my'} required>
                {CHANNELS.filter((c) => c.id !== 'website').map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <label className="field" htmlFor="order_ref">
              Order number
              <input id="order_ref" name="order_ref" defaultValue={initial.order_ref || ''} placeholder="From Seller Centre" />
            </label>
            <label className="field" htmlFor="order_date">
              Order date
              <input id="order_date" name="order_date" type="date" defaultValue={initial.order_date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })} required />
            </label>
          </div>
          <label className="field" htmlFor="customer">
            Customer <span className="hint">Optional</span>
            <input id="customer" name="customer" defaultValue={initial.customer || ''} />
          </label>
        </section>
      )}

      {!synced && (
        <section className="card form">
          <h2>Items</h2>
          {items.map((it, idx) => (
            <div key={idx} className="inline-form" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
              <label className="field" htmlFor={`p${idx}`} style={{ flex: '3 1 220px' }}>
                Product
                <select
                  id={`p${idx}`}
                  value={it.product_id}
                  onChange={(e) => update(idx, { product_id: e.target.value, unit_price: priceOf.get(e.target.value) ?? 0 })}
                >
                  {productOptions}
                </select>
              </label>
              <label className="field" htmlFor={`q${idx}`} style={{ flex: '1 1 70px' }}>
                Qty
                <input id={`q${idx}`} type="number" inputMode="numeric" min={1} step={1} value={it.qty} onChange={(e) => update(idx, { qty: Number(e.target.value) })} />
              </label>
              <label className="field" htmlFor={`u${idx}`} style={{ flex: '1 1 100px' }}>
                Price each (RM)
                <input id={`u${idx}`} type="number" inputMode="decimal" min={0} step="0.01" value={it.unit_price} onChange={(e) => update(idx, { unit_price: Number(e.target.value) })} />
              </label>
              {items.length > 1 && (
                <button type="button" className="btn small danger" onClick={() => setItems((l) => l.filter((_, i) => i !== idx))}>
                  Remove
                </button>
              )}
            </div>
          ))}
          <div>
            <button type="button" className="btn small" onClick={() => setItems((l) => [...l, { product_id: '', qty: 1, unit_price: 0 }])}>
              Add another item
            </button>
          </div>
          <div className="fields two">
            <label className="field" htmlFor="total">
              Order total (RM) <span className="hint">What you actually received after discounts. Items add up to RM{sum.toFixed(2)}.</span>
              <input
                id="total"
                name="total"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={totalTouched ? total : sum.toFixed(2)}
                onChange={(e) => { setTotal(e.target.value); setTotalTouched(true); }}
              />
            </label>
            <label className="check" htmlFor="affects_stock" style={{ alignSelf: 'end', paddingBottom: 10 }}>
              <input id="affects_stock" name="affects_stock" type="checkbox" defaultChecked={initial.affects_stock ?? true} />
              Take these items out of stock
            </label>
          </div>
        </section>
      )}

      <section className="card form">
        <h2>Shipping</h2>
        <div className="fields two">
          <label className="field" htmlFor="status">
            Status
            <select id="status" name="status" defaultValue={initial.status || 'to_ship'}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="field" htmlFor="courier">
            Courier
            <select id="courier" name="courier" defaultValue={initial.courier || ''}>
              <option value="">Not booked yet</option>
              {[...new Set([...(initial.courier ? [initial.courier] : []), ...COURIERS])].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="field" htmlFor="tracking_number">
            Tracking number
            <input id="tracking_number" name="tracking_number" className="mono" defaultValue={initial.tracking_number || ''} autoComplete="off" />
          </label>
          <label className="field" htmlFor="tracking_url">
            Tracking link <span className="hint">Optional. Leave empty to use a universal tracker.</span>
            <input id="tracking_url" name="tracking_url" type="url" defaultValue={initial.tracking_url || ''} placeholder="https://" />
          </label>
        </div>
        <label className="field" htmlFor="notes">
          Notes
          <textarea id="notes" name="notes" defaultValue={initial.notes || ''} />
        </label>
      </section>

      {state?.error && <div className="msg error" role="alert">{state.error}</div>}
      <div>
        <button className="btn primary" type="submit" disabled={pending}>
          {pending ? 'Saving…' : initial.id ? 'Save changes' : 'Save order'}
        </button>
      </div>
    </form>
  );
}
