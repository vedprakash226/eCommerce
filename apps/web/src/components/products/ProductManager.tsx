"use client";

import { FormEvent, useState } from "react";
import { mapMarketplaceProduct, saveProduct, saveProductCost } from "../../app/(workspace)/actions";
import { Money } from "../shared/Format";

type Product = {
  id: string;
  masterSku: string;
  name: string;
  costs: Array<{ id: string; marketplaceCode: string; marketplaceName: string; amount: string; currency: string; effectiveFrom: string }>;
  listings: Array<{ id: string; sku: string; marketplaceCode: string }>;
};

export function ProductManager({ products }: Readonly<{ products: Product[] }>) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const result = await saveProduct({ masterSku: String(form.get("masterSku")), name: String(form.get("name")) });
    setBusy(false);
    setMessage(result.ok ? "Product saved. Refreshing…" : result.error);
    if (result.ok) location.reload();
  }

  async function cost(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const result = await saveProductCost(id, {
      marketplaceCode: String(form.get("marketplaceCode")),
      amount: String(form.get("amount")),
      currency: "INR",
      effectiveFrom: String(form.get("effectiveFrom"))
    });
    setBusy(false);
    setMessage(result.ok ? "Cost updated. Profit recalculation is queued." : result.error);
    if (result.ok) location.reload();
  }

  async function map(event: FormEvent<HTMLFormElement>, listingId: string) {
    event.preventDefault();
    const productId = String(new FormData(event.currentTarget).get("productId"));
    setBusy(true);
    const result = await mapMarketplaceProduct(listingId, productId);
    setBusy(false);
    setMessage(result.ok ? "Marketplace SKU mapping updated." : result.error);
    if (result.ok) location.reload();
  }

  return (
    <div className="space-y-5">
      <form className="card grid gap-4 md:grid-cols-[1fr_2fr_auto]" onSubmit={addProduct}>
        <label className="label">Master SKU<input className="input mt-2 font-mono" name="masterSku" required /></label>
        <label className="label">Product name<input className="input mt-2" name="name" required /></label>
        <button className="button-primary self-end" disabled={busy}>Add product</button>
      </form>
      {message ? <p aria-live="polite" className="notice" role="status">{message}</p> : null}
      <section className="card overflow-hidden p-0">
        <div className="table-wrap p-2">
          <table>
            <caption className="sr-only">Products, marketplace SKU mappings, and seller-entered costs</caption>
            <thead><tr><th scope="col">Product</th><th scope="col">Marketplace listings</th><th scope="col">Current costs</th><th scope="col">Set cost</th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td><strong>{product.name}</strong><span className="block font-mono text-xs text-[var(--muted)]">{product.masterSku}</span></td>
                  <td>
                    <div className="space-y-3">
                      {product.listings.map((listing) => (
                        <form className="flex min-w-72 items-center gap-2" key={listing.id} onSubmit={(event) => void map(event, listing.id)}>
                          <span className="min-w-28 font-mono text-xs">{listing.marketplaceCode}: {listing.sku}</span>
                          <select aria-label={`Master product for ${listing.sku}`} className="input" defaultValue={product.id} name="productId">
                            {products.map((target) => <option key={target.id} value={target.id}>{target.masterSku}</option>)}
                          </select>
                          <button className="button-secondary" disabled={busy}>Map</button>
                        </form>
                      ))}
                      {!product.listings.length ? <span className="text-[var(--muted)]">No listings mapped</span> : null}
                    </div>
                  </td>
                  <td>{product.costs.length ? product.costs.map((item) => <div key={item.id}>{item.marketplaceName}: <Money amount={item.amount} currency={item.currency} /><span className="block text-xs text-[var(--muted)]">Effective {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(item.effectiveFrom))}</span></div>) : <span className="text-amber-700">Missing cost</span>}</td>
                  <td>
                    <form className="grid min-w-72 gap-2" onSubmit={(event) => void cost(event, product.id)}>
                      <select aria-label="Marketplace" className="input" name="marketplaceCode"><option value="AMAZON">Amazon</option><option value="MEESHO">Meesho</option><option value="CSV">CSV</option></select>
                      <input aria-label="Cost in INR" className="input w-28" min="0" name="amount" placeholder="0.00" required step="0.01" type="number" />
                      <input aria-label="Cost effective date" className="input" defaultValue={new Date().toISOString().slice(0, 10)} name="effectiveFrom" required type="date" />
                      <button className="button-secondary" disabled={busy}>Save</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!products.length ? <p className="empty">Add a master product or import orders to begin SKU mapping.</p> : null}
        </div>
      </section>
    </div>
  );
}
