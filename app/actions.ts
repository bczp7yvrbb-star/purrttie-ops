'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { COOKIE, makeSession, passwordMatches } from '@/lib/auth';

export type ActionState = { error?: string; ok?: string } | undefined;

function s(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}
function n(form: FormData, key: string): number | null {
  const v = s(form, key);
  if (v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}
function refresh() {
  revalidatePath('/', 'layout');
}

// ---- Login -------------------------------------------------------------------------

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  if (!process.env.APP_PASSWORD || !process.env.APP_SECRET) {
    return { error: 'The app password is not set yet. Add APP_PASSWORD and APP_SECRET in Vercel, then redeploy.' };
  }
  if (!passwordMatches(s(form, 'password'))) return { error: 'Wrong password. Try again.' };
  const session = await makeSession();
  (await cookies()).set(COOKIE, session.value, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: session.maxAge,
  });
  const next = s(form, 'next');
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect('/login');
}

// ---- Orders ------------------------------------------------------------------------

export async function saveOrder(_: ActionState, form: FormData): Promise<ActionState> {
  const id = s(form, 'id');
  const synced = s(form, 'source') === 'sync';
  let items: { product_id: string; qty: number; unit_price: number }[] = [];
  try {
    items = JSON.parse(s(form, 'items') || '[]');
  } catch {
    return { error: 'The item list could not be read. Reload the page and try again.' };
  }
  items = items.filter((i) => i.product_id && Number(i.qty) > 0);
  if (!synced && items.length === 0) return { error: 'Add at least one item with a quantity.' };

  const date = s(form, 'order_date');
  const payload: Record<string, unknown> = {
    id: id || undefined,
    status: s(form, 'status') || 'to_ship',
    courier: s(form, 'courier'),
    tracking_number: s(form, 'tracking_number'),
    tracking_url: s(form, 'tracking_url'),
    notes: s(form, 'notes'),
  };
  if (!synced) {
    Object.assign(payload, {
      channel: s(form, 'channel'),
      order_ref: s(form, 'order_ref'),
      customer: s(form, 'customer'),
      order_date: !date
        ? undefined
        : date === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }) && !id
          ? new Date().toISOString()
          : new Date(`${date}T12:00:00+08:00`).toISOString(),
      total: n(form, 'total') ?? items.reduce((a, i) => a + Number(i.qty) * Number(i.unit_price || 0), 0),
      source: 'manual',
      affects_stock: form.get('affects_stock') === 'on',
      items,
    });
    if (!payload.channel) return { error: 'Choose the sales channel.' };
  }

  const { data, error } = await db().rpc('save_order', { payload });
  if (error) {
    if (error.message.includes('orders_channel_external')) return { error: 'That order already exists.' };
    return { error: 'Could not save the order: ' + error.message };
  }
  refresh();
  redirect(`/orders/${data}?saved=1`);
}

export async function setOrderStatus(form: FormData) {
  const id = s(form, 'id');
  const status = s(form, 'status');
  if (!id || !status) return;
  await db().rpc('save_order', { payload: { id, status } });
  refresh();
}

export async function deleteOrder(form: FormData) {
  const id = s(form, 'id');
  if (!id) return;
  const { error } = await db().rpc('delete_order', { p_order: id });
  if (error) throw new Error(error.message);
  refresh();
  redirect('/orders?deleted=1');
}

// ---- Stock -------------------------------------------------------------------------

export async function stockOut(_: ActionState, form: FormData): Promise<ActionState> {
  const qty = n(form, 'qty');
  if (!qty || qty <= 0 || !Number.isInteger(qty)) return { error: 'Enter a whole number above 0.' };
  const { error } = await db().rpc('stock_out', {
    p_product: s(form, 'product_id'),
    p_qty: qty,
    p_reason: s(form, 'reason') || 'Other',
    p_note: s(form, 'note'),
    p_with_packaging: form.get('with_packaging') === 'on',
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: `Took out ${qty}.` };
}

export async function setCount(_: ActionState, form: FormData): Promise<ActionState> {
  const count = n(form, 'count');
  if (count === null || count < 0 || !Number.isInteger(count)) return { error: 'Enter the counted number (0 or more).' };
  const { error } = await db().rpc('set_count', { p_product: s(form, 'product_id'), p_count: count, p_note: s(form, 'note') });
  if (error) return { error: error.message };
  refresh();
  return { ok: `Stock set to ${count}.` };
}

export async function saveProduct(_: ActionState, form: FormData): Promise<ActionState> {
  const original = s(form, 'original_id');
  const id = (s(form, 'id') || original).toUpperCase();
  const name = s(form, 'name');
  if (!name) return { error: 'Give it a name.' };
  if (!id) return { error: 'Give it a SKU code.' };
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(id)) return { error: 'SKU can only use letters, numbers, dots, dashes and underscores.' };

  const row = {
    name,
    variant: s(form, 'variant'),
    kind: s(form, 'kind') || 'product',
    price: n(form, 'price') ?? 0,
    unit_cost: n(form, 'unit_cost'),
    low_at: n(form, 'low_at') ?? 10,
    sort: n(form, 'sort') ?? 500,
    active: form.get('active') === 'on',
  };

  if (original) {
    const { error } = await db().from('products').update(row).eq('id', original);
    if (error) return { error: error.message };
  } else {
    const opening = n(form, 'stock') ?? 0;
    const { error } = await db().from('products').insert({ id, ...row, stock: 0 });
    if (error) return { error: error.message.includes('duplicate') ? 'That SKU already exists.' : error.message };
    if (opening > 0 && row.kind !== 'bundle') {
      await db().from('movements').insert({ product_id: id, delta: opening, reason: 'opening', ref_type: 'opening', note: 'Starting stock' });
      await db().from('products').update({ stock: opening }).eq('id', id);
    }
  }

  // Packaging and bundle parts used per unit sold.
  const productId = original || id;
  const parts: { parent_id: string; component_id: string; qty: number }[] = [];
  for (const [key, value] of form.entries()) {
    if (!key.startsWith('use:')) continue;
    const qty = Number(value);
    if (Number.isInteger(qty) && qty > 0) parts.push({ parent_id: productId, component_id: key.slice(4), qty });
  }
  await db().from('recipes').delete().eq('parent_id', productId);
  if (parts.length) {
    const { error } = await db().from('recipes').insert(parts);
    if (error) return { error: 'Saved, but the packaging rules failed: ' + error.message };
  }
  refresh();
  redirect(`/inventory/${encodeURIComponent(productId)}?saved=1`);
}

// ---- Inbound -----------------------------------------------------------------------

export async function saveBatch(_: ActionState, form: FormData): Promise<ActionState> {
  const qty = n(form, 'qty_ordered');
  if (!s(form, 'product_id')) return { error: 'Choose the product.' };
  if (!qty || qty <= 0) return { error: 'Enter how many you ordered.' };
  const row = {
    product_id: s(form, 'product_id'),
    supplier: s(form, 'supplier') || null,
    qty_ordered: qty,
    unit_cost: n(form, 'unit_cost'),
    forwarder: s(form, 'forwarder') || null,
    tracking_number: s(form, 'tracking_number') || null,
    tracking_url: s(form, 'tracking_url') || null,
    ordered_at: s(form, 'ordered_at') || undefined,
    eta: s(form, 'eta') || null,
    status: s(form, 'tracking_number') ? 'shipped' : 'ordered',
    notes: s(form, 'notes') || null,
  };
  const id = s(form, 'id');
  const { error } = id
    ? await db().from('inbound_batches').update(row).eq('id', id).neq('status', 'received')
    : await db().from('inbound_batches').insert(row);
  if (error) return { error: error.message };
  refresh();
  redirect('/inbound?saved=1');
}

export async function receiveBatch(_: ActionState, form: FormData): Promise<ActionState> {
  const qty = n(form, 'qty_received');
  if (qty === null || qty < 0) return { error: 'Enter how many arrived.' };
  const { error } = await db().rpc('receive_batch', {
    p_batch: s(form, 'id'),
    p_qty: qty,
    p_date: s(form, 'received_at') || null,
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: `${qty} added to stock.` };
}

export async function cancelBatch(form: FormData) {
  await db().from('inbound_batches').update({ status: 'cancelled' }).eq('id', s(form, 'id')).neq('status', 'received');
  refresh();
}

// ---- Settings ----------------------------------------------------------------------

export async function addAlias(_: ActionState, form: FormData): Promise<ActionState> {
  const alias = s(form, 'alias');
  const product = s(form, 'product_id');
  if (!alias || !product) return { error: 'Choose which product this is.' };
  const { data, error } = await db().rpc('add_alias', { p_alias: alias, p_product: product });
  if (error) return { error: error.message };
  refresh();
  return { ok: `Matched. ${data} order${data === 1 ? '' : 's'} updated.` };
}

export async function removeAlias(form: FormData) {
  await db().from('sku_aliases').delete().eq('alias', s(form, 'alias'));
  refresh();
}
