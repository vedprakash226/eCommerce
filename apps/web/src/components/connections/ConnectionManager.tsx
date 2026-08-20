"use client";

import { FormEvent, useState } from "react";
import { connectMeesho, disconnectConnection, startFlipkartAuthorization, syncConnection } from "../../app/(workspace)/actions";
import { DateTime } from "../shared/Format";
import { Icon } from "../shared/Icon";
import { StatusBadge } from "../shared/StatusBadge";

type Connection = { id: string; displayName: string; status: string; capabilities: string[]; lastSuccessfulSyncAt: string | null; marketplace: { code: "FLIPKART" | "MEESHO"; displayName: string } };

export function ConnectionManager({ connections }: Readonly<{ connections: Connection[] }>) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function flipkart() {
    setBusy("FLIPKART");
    const result = await startFlipkartAuthorization();
    setBusy(null);
    if (!result.ok) setMessage(result.error); else window.location.assign(result.data.authorizeUrl);
  }
  async function meesho(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy("MEESHO");
    const result = await connectMeesho({ sellerId: String(data.get("sellerId")), accessToken: String(data.get("accessToken")) });
    setBusy(null);
    setMessage(result.ok ? "Meesho connected." : result.error);
    if (result.ok) location.reload();
  }
  async function run(id: string) { setBusy(id); const result = await syncConnection(id); setBusy(null); setMessage(result.ok ? "Sync queued." : result.error); if (result.ok) location.reload(); }
  async function disconnect(id: string) { setBusy(id); const result = await disconnectConnection(id); setBusy(null); setMessage(result.ok ? "Connection removed." : result.error); if (result.ok) location.reload(); }

  return <div className="space-y-6">
    <section className="grid gap-4 md:grid-cols-2">
      <ConnectCard code="FK" title="Flipkart" description="Authorize the read-only Flipkart Seller API to synchronize orders.">
        <button className="button-primary w-full" disabled={Boolean(busy)} onClick={() => void flipkart()}>{busy === "FLIPKART" ? "Opening…" : "Connect Flipkart"}</button>
      </ConnectCard>
      <ConnectCard code="M" title="Meesho" description="Use the seller ID and API access token issued during Meesho partner onboarding.">
        <form className="grid gap-2" onSubmit={(event) => void meesho(event)}>
          <label className="sr-only" htmlFor="meesho-seller-id">Meesho seller ID</label>
          <input className="input" id="meesho-seller-id" name="sellerId" placeholder="Seller ID" required />
          <label className="sr-only" htmlFor="meesho-access-token">Meesho API access token</label>
          <input autoComplete="off" className="input" id="meesho-access-token" name="accessToken" placeholder="API access token" required type="password" />
          <button className="button-primary w-full" disabled={Boolean(busy)}>{busy === "MEESHO" ? "Connecting…" : "Connect Meesho"}</button>
        </form>
      </ConnectCard>
    </section>
    <p className="flex items-center gap-2 text-xs text-[var(--muted)]"><Icon name="shield" size={15} />Marketplace credentials are encrypted and are never shown again after connection.</p>
    {message ? <p aria-live="polite" className="notice" role="status">{message}</p> : null}
    <section className="card p-0">
      <div className="border-b border-[var(--surface-high)] bg-[var(--surface-low)] px-5 py-4 sm:px-6"><h2 className="section-title">Connection health</h2><p className="mt-1 text-xs text-[var(--muted)]">Manage Flipkart and Meesho seller APIs</p></div>
      <div className="divide-y divide-[var(--surface-high)]">
        {connections.map((item) => <article className="p-5 sm:p-6" key={item.id}><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-[var(--surface-container)] text-xs font-bold text-[var(--primary-dark)]">{item.marketplace.code.slice(0, 3)}</span><div><h3 className="font-semibold">{item.displayName}</h3><p className="text-xs text-[var(--muted)]">{item.marketplace.displayName}</p></div></div><StatusBadge value={item.status} /></div><div className="mt-4 flex flex-wrap gap-2">{item.capabilities.map((capability) => <span className="rounded bg-[var(--surface-container)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]" key={capability}>{capability}</span>)}</div><p className="mt-4 text-xs text-[var(--muted)]">{item.lastSuccessfulSyncAt ? <>Last successful sync <DateTime value={item.lastSuccessfulSyncAt} /></> : "No successful sync yet"}</p><div className="mt-5 flex flex-wrap gap-2"><button className="button-secondary" disabled={busy === item.id} onClick={() => void run(item.id)}>Sync now</button><button className="button-danger" disabled={busy === item.id} onClick={() => void disconnect(item.id)}>Disconnect</button></div></article>)}
        {!connections.length ? <p className="empty px-5">No marketplace APIs are connected.</p> : null}
      </div>
    </section>
  </div>;
}

function ConnectCard({ code, title, description, children }: { code: string; title: string; description: string; children: React.ReactNode }) {
  return <article className="card flex min-h-64 flex-col"><div className="flex items-start justify-between"><span className="grid h-10 min-w-10 place-items-center rounded-lg bg-[var(--surface-container)] px-2 text-xs font-bold text-[var(--primary-dark)]">{code}</span><Icon className="text-[var(--muted)]" name="store" size={18} /></div><h2 className="section-title mt-5">{title}</h2><p className="mt-2 flex-1 text-sm leading-6 text-[var(--muted)]">{description}</p><div className="mt-5">{children}</div></article>;
}
