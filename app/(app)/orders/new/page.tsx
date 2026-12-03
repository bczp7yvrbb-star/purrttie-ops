import { getProducts } from '@/lib/data';
import { productLabel } from '@/lib/format';
import { OrderForm } from '@/components/OrderForm';

export const dynamic = 'force-dynamic';

export default async function NewOrder() {
  const products = (await getProducts(false)).filter((p) => p.kind !== 'packaging');
  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Orders · New</div>
          <h1>Add an order</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            For Shopee, Lazada and TikTok Shop until their connections are approved. Website orders come in by themselves.
          </p>
        </div>
      </div>
      <OrderForm products={products.map((p) => ({ id: p.id, label: productLabel(p), price: p.price, kind: p.kind }))} />
    </>
  );
}
