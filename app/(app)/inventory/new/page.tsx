import { getProducts } from '@/lib/data';
import { productLabel } from '@/lib/format';
import { ProductForm } from '@/components/forms';

export const dynamic = 'force-dynamic';

export default async function NewProduct() {
  const all = await getProducts();
  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">Inventory · New</div>
          <h1>Add a product, packaging or bundle</h1>
        </div>
      </div>
      <section className="card">
        <ProductForm
          uses={{}}
          packaging={all.filter((p) => p.kind === 'packaging').map((p) => ({ id: p.id, label: p.variant || p.name }))}
          products={all.filter((p) => p.kind === 'product').map((p) => ({ id: p.id, label: productLabel(p) }))}
        />
      </section>
    </>
  );
}
