import Link from "next/link";
import { DateTime, Money } from "../../../components/shared/Format";
import { PageHeader } from "../../../components/shared/PageHeader";
import { StatusBadge } from "../../../components/shared/StatusBadge";
import { apiServerFetch } from "../../../lib/server-api";

type OrdersPageData = { items: Array<{ id: string; externalOrderId: string; orderDate: string; status: string; marketplace: { code: string; displayName: string }; currency: string; revenue: string; estimatedProfit: string; profitIsEstimated: boolean; settlementStatus: string; skus: string[]; quantity: number }>; page: { nextCursor: string | null; hasMore: boolean } };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const params = new URLSearchParams();
  ["marketplace", "status", "search", "cursor"].forEach((key) => { const value = query[key]; if (value) params.set(key, value); });
  if (query.from) params.set("from", dateBoundary(query.from, false));
  if (query.to) params.set("to", dateBoundary(query.to, true));
  const data = await apiServerFetch<OrdersPageData>(`/orders?${params}`);
  return <><PageHeader title="Orders" description="Manage orders across all your connected marketplaces and report imports." />
    <form className="filter-bar" method="get"><label>Search<input className="input" defaultValue={query.search} name="search" placeholder="Order ID or SKU" /></label><label>Marketplace<select className="input" defaultValue={query.marketplace ?? ""} name="marketplace"><option value="">All</option><option value="AMAZON">Amazon</option><option value="MEESHO">Meesho</option><option value="CSV">CSV</option></select></label><label>Status<select className="input" defaultValue={query.status ?? ""} name="status"><option value="">All</option>{["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED", "UNKNOWN"].map((value) => <option key={value}>{value}</option>)}</select></label><label>From<input className="input" defaultValue={query.from?.slice(0, 10)} name="from" type="date" /></label><button className="button-secondary self-end" type="submit">Apply filters</button></form>
    <section className="card mt-5 overflow-hidden p-0"><div className="table-wrap p-2"><table><caption className="sr-only">Filtered unified orders</caption><thead><tr><th scope="col">Order</th><th scope="col">Marketplace</th><th scope="col">Date</th><th scope="col">SKU</th><th scope="col">Revenue</th><th scope="col">Profit</th><th scope="col">Status</th></tr></thead><tbody>{data.items.map((order) => <tr key={order.id}><td><Link className="font-mono text-xs font-semibold text-[var(--primary-dark)] hover:underline" href={`/orders/${order.id}`}>{order.externalOrderId}</Link></td><td><span className="inline-flex items-center gap-2"><i className="grid h-7 w-7 place-items-center rounded-full bg-[var(--primary-soft)] text-[10px] not-italic font-bold text-[var(--primary-dark)]">{order.marketplace.displayName.charAt(0)}</i>{order.marketplace.displayName}</span></td><td><DateTime dateOnly value={order.orderDate} /></td><td className="font-mono text-xs">{order.skus.join(", ") || "—"}</td><td className="font-mono text-xs font-semibold"><Money amount={order.revenue} currency={order.currency} /></td><td className="font-mono text-xs"><Money amount={order.estimatedProfit} currency={order.currency} />{order.profitIsEstimated ? <span className="block font-sans text-[10px] text-amber-700">estimated</span> : null}</td><td><StatusBadge value={order.status} /></td></tr>)}</tbody></table>{!data.items.length ? <p className="empty">No orders match these filters.</p> : null}</div></section>
    {data.page.hasMore && data.page.nextCursor ? <div className="mt-5 flex justify-end"><Link className="button-secondary" href={`/orders?${nextParams(params, data.page.nextCursor)}`}>Next page</Link></div> : null}
  </>;
}

function nextParams(params: URLSearchParams, cursor: string) { const next = new URLSearchParams(params); next.set("cursor", cursor); return next.toString(); }
function dateBoundary(value: string, endOfDay: boolean) {
  if (value.includes("T")) return value;
  return `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`;
}
