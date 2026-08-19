import Link from "next/link";
import { ProfileForm } from "../../../components/profile/ProfileForm";
import { DateTime, Money } from "../../../components/shared/Format";
import { Icon } from "../../../components/shared/Icon";
import { PageHeader } from "../../../components/shared/PageHeader";
import { StatusBadge } from "../../../components/shared/StatusBadge";
import { apiServerFetch } from "../../../lib/server-api";

type ProfileResponse = { user: { email: string; status: string }; profile: { fullName: string; businessName: string; phoneNumber: string | null } | null };
type Dashboard = {
  periodDays: number;
  kpis: { revenue: string; totalOrders: number; estimatedProfit: string; returnRate: number; currency: string };
  trend: Array<{ date: string; revenue: string; profit: string; orders: number }>;
  connections: Array<{ id: string; marketplaceName: string; displayName: string; status: string; lastSuccessfulSyncAt: string | null }>;
  attention: Array<{ id: string; severity: string; title: string; message: string; href?: string | null }>;
  recentOrders: Array<{ id: string; externalOrderId: string; marketplaceName: string; orderDate: string; status: string; revenue: string; estimatedProfit: string; currency: string }>;
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const profile = await apiServerFetch<ProfileResponse>("/profile");
  if (!profile.profile) {
    return <><PageHeader eyebrow="Welcome" title="Create your seller workspace" description="Add the business details used to scope all marketplace data. Your 7-day trial starts when you save this profile." /><ProfileForm initialProfile={null} /></>;
  }
  const { days } = await searchParams;
  const dashboard = await apiServerFetch<Dashboard>(`/dashboard?days=${encodeURIComponent(days ?? "30")}`);
  return (
    <>
      <PageHeader title="Overview" description={`Here’s what’s happening across ${profile.profile.businessName}.`} action={<PeriodLinks selected={dashboard.periodDays} />} />
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <section aria-label="Key performance indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Revenue"><Money amount={dashboard.kpis.revenue} currency={dashboard.kpis.currency} /></Kpi>
            <Kpi label="Orders">{dashboard.kpis.totalOrders.toLocaleString("en-IN")}</Kpi>
            <Kpi label="Estimated profit"><Money amount={dashboard.kpis.estimatedProfit} currency={dashboard.kpis.currency} /></Kpi>
            <Kpi label="Return rate">{dashboard.kpis.returnRate.toFixed(2)}%</Kpi>
          </section>
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="section-title">Sales & profit</h2><p className="mt-1 text-xs text-[var(--muted)]">Daily performance for the selected period</p></div><ChartLegend /></div>
            <Trend data={dashboard.trend} />
          </section>
          <section className="card overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-[var(--surface-high)] bg-[var(--surface-low)] px-5 py-4 sm:px-6"><div><h2 className="section-title">Marketplace performance</h2><p className="mt-1 text-xs text-[var(--muted)]">Connection health and last successful sync</p></div><Link className="text-xs font-semibold text-[var(--primary-dark)] hover:underline" href="/settings/connections">Manage</Link></div>
            <div className="table-wrap px-2 pb-2"><table><caption className="sr-only">Marketplace connection performance</caption><thead><tr><th scope="col">Marketplace</th><th scope="col">Last sync</th><th scope="col">Status</th></tr></thead><tbody>{dashboard.connections.map((item) => <tr key={item.id}><td><div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--primary-soft)] text-xs font-bold text-[var(--primary-dark)]">{item.marketplaceName.charAt(0)}</span><div><p className="font-semibold">{item.displayName}</p><p className="text-xs text-[var(--muted)]">{item.marketplaceName}</p></div></div></td><td className="text-[var(--muted)]">{item.lastSuccessfulSyncAt ? <DateTime value={item.lastSuccessfulSyncAt} /> : "Not synced yet"}</td><td><StatusBadge value={item.status} /></td></tr>)}</tbody></table>{!dashboard.connections.length ? <p className="empty">No marketplaces connected.</p> : null}</div>
          </section>
        </div>
        <aside className="space-y-6 xl:col-span-4">
          <section className="rounded-2xl border border-red-100 bg-red-50/65 p-5 shadow-[var(--shadow-sm)] sm:p-6">
            <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Icon className="text-[var(--danger)]" name="alert" size={19} /><h2 className="section-title">Needs attention</h2></div><span className="text-xs text-[var(--muted)]">{dashboard.attention.length} open</span></div>
            <div className="mt-4 space-y-3">{dashboard.attention.length ? dashboard.attention.map((item) => <Link className="group block rounded-xl border-l-4 border-l-[var(--danger)] bg-white p-4 shadow-sm transition-shadow hover:shadow-md" href={item.href ?? "/dashboard"} key={item.id}><div className="flex items-start justify-between gap-3"><strong className="text-sm text-[var(--foreground)]">{item.title}</strong><StatusBadge value={item.severity} /></div><p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{item.message}</p><span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-dark)]">Review <Icon className="transition-transform group-hover:translate-x-0.5" name="arrow" size={14} /></span></Link>) : <p className="empty">Nothing needs attention right now.</p>}</div>
          </section>
          <section className="card p-0">
            <div className="flex items-center justify-between border-b border-[var(--surface-high)] bg-[var(--surface-low)] px-5 py-4"><h2 className="section-title">Recent orders</h2><Link className="text-xs font-semibold text-[var(--primary-dark)] hover:underline" href="/orders">View all</Link></div>
            <div className="divide-y divide-[var(--surface-high)] p-2">{dashboard.recentOrders.map((order) => <Link className="flex items-center justify-between gap-4 rounded-xl p-3 transition-colors hover:bg-[var(--surface-low)]" href={`/orders/${order.id}`} key={order.id}><div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate font-mono text-xs font-semibold text-[var(--primary-dark)]">{order.externalOrderId}</span><span className="rounded bg-[var(--surface-container)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--muted)]">{order.marketplaceName}</span></div><p className="mt-1 text-xs text-[var(--muted)]"><DateTime dateOnly value={order.orderDate} /></p></div><div className="flex shrink-0 flex-col items-end gap-1"><strong className="font-mono text-xs"><Money amount={order.revenue} currency={order.currency} /></strong><StatusBadge value={order.status} /></div></Link>)}{!dashboard.recentOrders.length ? <p className="empty">Orders will appear after a sync or import.</p> : null}</div>
          </section>
        </aside>
      </div>
    </>
  );
}

function Kpi({ label, children }: Readonly<{ label: string; children: React.ReactNode }>) { return <article className="card metric-card"><p className="metric-label">{label}</p><p className="metric-value">{children}</p></article>; }
function PeriodLinks({ selected }: Readonly<{ selected: number }>) { return <div aria-label="Dashboard period" className="inline-flex rounded-lg bg-[var(--surface-container)] p-1">{[7, 30, 90].map((days) => <Link aria-current={selected === days ? "page" : undefined} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${selected === days ? "bg-white text-[var(--primary-dark)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--foreground)]"}`} href={`/dashboard?days=${days}`} key={days}>{days}D</Link>)}</div>; }
function ChartLegend() { return <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[var(--primary)]" />Revenue</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-orange-500" />Profit</span></div>; }
function Trend({ data }: Readonly<{ data: Dashboard["trend"] }>) {
  if (!data.length) return <p className="empty mt-4">Trend data will appear after orders are imported.</p>;
  const width = 720; const height = 240; const pad = 12;
  const values = data.flatMap((item) => [Number(item.revenue), Number(item.profit)]);
  const min = Math.min(0, ...values); const max = Math.max(1, ...values); const range = max - min || 1;
  const points = (field: "revenue" | "profit") => data.map((item, index) => { const x = data.length === 1 ? width / 2 : pad + (index / (data.length - 1)) * (width - pad * 2); const y = height - pad - ((Number(item[field]) - min) / range) * (height - pad * 2); return `${x.toFixed(1)},${y.toFixed(1)}`; }).join(" ");
  const revenue = points("revenue"); const profit = points("profit");
  const firstX = data.length === 1 ? width / 2 : pad; const lastX = data.length === 1 ? width / 2 : width - pad;
  return <div className="mt-5"><div aria-describedby="trend-values" aria-label="Daily revenue and profit line chart" className="h-64 w-full" role="img"><svg className="h-full w-full overflow-visible" preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}><defs><linearGradient id="revenue-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#4f46e5" stopOpacity="0.18"/><stop offset="100%" stopColor="#4f46e5" stopOpacity="0"/></linearGradient></defs>{[0.2, 0.4, 0.6, 0.8].map((ratio) => <line key={ratio} stroke="#e4e1ee" strokeWidth="1" x1="0" x2={width} y1={height * ratio} y2={height * ratio}/>) }<polygon fill="url(#revenue-fill)" points={`${firstX},${height} ${revenue} ${lastX},${height}`} /><polyline fill="none" points={revenue} stroke="#4f46e5" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" vectorEffect="non-scaling-stroke"/><polyline fill="none" points={profit} stroke="#d97706" strokeDasharray="6 6" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg></div><ul className="sr-only" id="trend-values">{data.map((item) => <li key={item.date}>{item.date}: revenue ₹{item.revenue}, profit ₹{item.profit}, {item.orders} orders</li>)}</ul><p className="mt-2 text-xs text-[var(--muted)]">Exact daily values are available to assistive technology.</p></div>;
}
