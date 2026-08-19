import Link from "next/link";
import { DateTime, Money } from "../../../components/shared/Format";
import { PageHeader } from "../../../components/shared/PageHeader";
import { StatusBadge } from "../../../components/shared/StatusBadge";
import { apiServerFetch } from "../../../lib/server-api";

type ReturnsData = {
  summary: { returnCount: number; returnRate: number; estimatedLoss: string; currency: string };
  items: Array<{ id: string; externalReturnId: string; returnDate: string; status: string; type: string; reason: string | null; quantity: number; estimatedLoss: string; currency: string; marketplace: { displayName: string }; externalOrderId: string; sku: string | null; productName: string | null }>;
  page: { nextCursor: string | null; hasMore: boolean };
};

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const params = listParams(query);
  const data = await apiServerFetch<ReturnsData>(`/returns?${params}`);
  return (
    <>
      <PageHeader title="Returns" description="Understand why products come back and what they cost." />
      <section className="grid gap-4 sm:grid-cols-3">
        <Metric label="Return count" value={String(data.summary.returnCount)} />
        <Metric label="Return rate" value={`${data.summary.returnRate.toFixed(2)}%`} />
        <Metric label="Estimated loss" value={<Money amount={data.summary.estimatedLoss} currency={data.summary.currency} />} />
      </section>
      <form className="filter-bar mt-5">
        <label>Marketplace<select className="input" defaultValue={query.marketplace ?? ""} name="marketplace"><option value="">All</option><option value="AMAZON">Amazon</option><option value="MEESHO">Meesho</option><option value="CSV">CSV</option></select></label>
        <label>Status<select className="input" defaultValue={query.status ?? ""} name="status"><option value="">All</option>{["REQUESTED", "APPROVED", "IN_TRANSIT", "RECEIVED", "REFUNDED", "REJECTED", "UNKNOWN"].map((value) => <option key={value}>{value}</option>)}</select></label>
        <button className="button-secondary self-end">Apply</button>
      </form>
      <section className="card mt-5">
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Returns matching filters</caption>
            <thead><tr><th scope="col">Return</th><th scope="col">Order / SKU</th><th scope="col">Marketplace</th><th scope="col">Date</th><th scope="col">Reason</th><th scope="col">Loss</th><th scope="col">Status</th></tr></thead>
            <tbody>{data.items.map((item) => <tr key={item.id}><td className="font-mono text-xs font-semibold">{item.externalReturnId}<span className="block font-sans text-[10px] font-normal text-[var(--muted)]">{item.type}</span></td><td className="font-mono text-xs">{item.externalOrderId}<span className="block text-[10px] text-[var(--muted)]">{item.sku ?? "—"}</span></td><td>{item.marketplace.displayName}</td><td><DateTime dateOnly value={item.returnDate} /></td><td>{item.reason ?? "—"}</td><td className="font-mono text-xs font-semibold"><Money amount={item.estimatedLoss} currency={item.currency} /></td><td><StatusBadge value={item.status} /></td></tr>)}</tbody>
          </table>
          {!data.items.length ? <p className="empty">No returns match these filters.</p> : null}
        </div>
      </section>
      {data.page.hasMore && data.page.nextCursor ? <div className="mt-5 flex justify-end"><Link className="button-secondary" href={`/returns?${nextParams(params, data.page.nextCursor)}`}>Next page</Link></div> : null}
    </>
  );
}

function listParams(query: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  ["marketplace", "status", "from", "to", "cursor"].forEach((key) => { if (query[key]) params.set(key, query[key]!); });
  return params;
}
function nextParams(params: URLSearchParams, cursor: string) { const next = new URLSearchParams(params); next.set("cursor", cursor); return next.toString(); }
function Metric({ label, value }: { label: string; value: React.ReactNode }) { return <article className="card metric-card"><p className="metric-label">{label}</p><p className="metric-value">{value}</p></article>; }
