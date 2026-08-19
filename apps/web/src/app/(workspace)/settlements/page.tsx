import Link from "next/link";
import { DateTime, Money } from "../../../components/shared/Format";
import { PageHeader } from "../../../components/shared/PageHeader";
import { StatusBadge } from "../../../components/shared/StatusBadge";
import { apiServerFetch } from "../../../lib/server-api";

type SettlementData = {
  summary: { expectedAmount: string; receivedAmount: string; fees: string; difference: string; currency: string };
  items: Array<{ id: string; externalSettlementId: string; settlementDate: string; currency: string; expectedAmount: string; receivedAmount: string | null; fees: string; difference: string; status: string; marketplace: { displayName: string } }>;
  page: { nextCursor: string | null; hasMore: boolean };
};

export default async function SettlementsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const params = listParams(query);
  const data = await apiServerFetch<SettlementData>(`/settlements?${params}`);
  return (
    <>
      <PageHeader title="Settlements" description="Track marketplace settlements and find payment mismatches. Nexus never moves marketplace funds." />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric currency={data.summary.currency} label="Expected" value={data.summary.expectedAmount} />
        <Metric currency={data.summary.currency} label="Received" value={data.summary.receivedAmount} />
        <Metric currency={data.summary.currency} label="Fees" value={data.summary.fees} />
        <Metric currency={data.summary.currency} label="Difference" value={data.summary.difference} />
      </section>
      <form className="filter-bar mt-5">
        <label>Marketplace<select className="input" defaultValue={query.marketplace ?? ""} name="marketplace"><option value="">All</option><option value="AMAZON">Amazon</option><option value="MEESHO">Meesho</option><option value="CSV">CSV</option></select></label>
        <label>Status<select className="input" defaultValue={query.status ?? ""} name="status"><option value="">All</option>{["MATCHED", "PENDING", "MISMATCH", "UNKNOWN"].map((value) => <option key={value}>{value}</option>)}</select></label>
        <button className="button-secondary self-end">Apply</button>
      </form>
      <section className="card mt-5">
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Marketplace settlement reconciliation</caption>
            <thead><tr><th scope="col">Settlement</th><th scope="col">Marketplace</th><th scope="col">Date</th><th scope="col">Expected</th><th scope="col">Received</th><th scope="col">Fees</th><th scope="col">Difference</th><th scope="col">Status</th></tr></thead>
            <tbody>{data.items.map((item) => <tr key={item.id}><td><Link className="font-mono text-xs font-semibold text-[var(--primary-dark)] hover:underline" href={`/settlements/${item.id}`}>{item.externalSettlementId}</Link></td><td>{item.marketplace.displayName}</td><td><DateTime dateOnly value={item.settlementDate} /></td><td className="font-mono text-xs"><Money amount={item.expectedAmount} currency={item.currency} /></td><td className="font-mono text-xs">{item.receivedAmount ? <Money amount={item.receivedAmount} currency={item.currency} /> : "—"}</td><td className="font-mono text-xs"><Money amount={item.fees} currency={item.currency} /></td><td className="font-mono text-xs font-semibold"><Money amount={item.difference} currency={item.currency} /></td><td><StatusBadge value={item.status} /></td></tr>)}</tbody>
          </table>
          {!data.items.length ? <p className="empty">No settlements match these filters.</p> : null}
        </div>
      </section>
      {data.page.hasMore && data.page.nextCursor ? <div className="mt-5 flex justify-end"><Link className="button-secondary" href={`/settlements?${nextParams(params, data.page.nextCursor)}`}>Next page</Link></div> : null}
    </>
  );
}

function listParams(query: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  ["marketplace", "status", "from", "to", "cursor"].forEach((key) => { if (query[key]) params.set(key, query[key]!); });
  return params;
}
function nextParams(params: URLSearchParams, cursor: string) { const next = new URLSearchParams(params); next.set("cursor", cursor); return next.toString(); }
function Metric({ label, value, currency }: { label: string; value: string; currency: string }) { return <article className="card metric-card"><p className="metric-label">{label}</p><p className="metric-value"><Money amount={value} currency={currency} /></p></article>; }
