"use client";

import { useState } from "react";
import { createImportSource, disconnectConnection, startAmazonAuthorization, syncConnection } from "../../app/(workspace)/actions";
import { DateTime } from "../shared/Format";
import { Icon } from "../shared/Icon";
import { StatusBadge } from "../shared/StatusBadge";

type Connection = { id: string; displayName: string; status: string; capabilities: string[]; lastSuccessfulSyncAt: string | null; marketplace: { code: string; displayName: string } };

export function ConnectionManager({ connections }: Readonly<{ connections: Connection[] }>) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function amazon() { setBusy("amazon"); const result = await startAmazonAuthorization(); setBusy(null); if (!result.ok) setMessage(result.error); else window.location.assign(result.data.authorizeUrl); }
  async function importSource(code: "MEESHO" | "CSV") { setBusy(code); const result = await createImportSource(code, code === "MEESHO" ? "Meesho report import" : "Generic CSV import"); setBusy(null); setMessage(result.ok ? "Import source connected." : result.error); if (result.ok) location.reload(); }
  async function run(id: string) { setBusy(id); const result = await syncConnection(id); setBusy(null); setMessage(result.ok ? "Sync queued." : result.error); if (result.ok) location.reload(); }
  async function disconnect(id: string) { setBusy(id); const result = await disconnectConnection(id); setBusy(null); setMessage(result.ok ? "Connection removed." : result.error); if (result.ok) location.reload(); }

  return <div className="space-y-6">
    <section className="grid gap-4 md:grid-cols-3">
      <ConnectCard code="A" title="Amazon India" description="Read-only SP-API order synchronization for the India marketplace." action={<button className="button-primary w-full" disabled={Boolean(busy)} onClick={() => void amazon()}>{busy === "amazon" ? "Opening…" : "Connect Amazon"}</button>} />
      <ConnectCard code="M" title="Meesho" description="Connect a report-import source while official API access is unavailable." action={<button className="button-secondary w-full" disabled={Boolean(busy)} onClick={() => void importSource("MEESHO")}>{busy === "MEESHO" ? "Enabling…" : "Enable imports"}</button>} />
      <ConnectCard code="CSV" title="Generic CSV" description="Use the documented CSV templates for another marketplace." action={<button className="button-secondary w-full" disabled={Boolean(busy)} onClick={() => void importSource("CSV")}>{busy === "CSV" ? "Enabling…" : "Enable CSV imports"}</button>} />
    </section>
    <p className="flex items-center gap-2 text-xs text-[var(--muted)]"><Icon name="shield" size={15} />Two-factor authentication is optional and adds protection to marketplace credential actions when enabled.</p>
    {message ? <p aria-live="polite" className="notice" role="status">{message}</p> : null}
    <section className="card p-0">
      <div className="border-b border-[var(--surface-high)] bg-[var(--surface-low)] px-5 py-4 sm:px-6"><h2 className="section-title">Connection health</h2><p className="mt-1 text-xs text-[var(--muted)]">Manage connected APIs and report sources</p></div>
      <div className="divide-y divide-[var(--surface-high)]">
        {connections.map((item) => <article className="p-5 sm:p-6" key={item.id}><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-[var(--surface-container)] text-xs font-bold text-[var(--primary-dark)]">{item.marketplace.code.slice(0, 3)}</span><div><h3 className="font-semibold">{item.displayName}</h3><p className="text-xs text-[var(--muted)]">{item.marketplace.displayName}</p></div></div><StatusBadge value={item.status} /></div><div className="mt-4 flex flex-wrap gap-2">{item.capabilities.map((capability) => <span className="rounded bg-[var(--surface-container)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]" key={capability}>{capability}</span>)}</div><p className="mt-4 text-xs text-[var(--muted)]">{item.lastSuccessfulSyncAt ? <>Last successful sync <DateTime value={item.lastSuccessfulSyncAt} /></> : "No successful sync yet"}</p><div className="mt-5 flex flex-wrap gap-2"><button className="button-secondary" disabled={busy === item.id || item.marketplace.code !== "AMAZON"} onClick={() => void run(item.id)}>Sync now</button><button className="button-danger" disabled={busy === item.id} onClick={() => void disconnect(item.id)}>Disconnect</button></div></article>)}
        {!connections.length ? <p className="empty px-5">No marketplace sources are connected.</p> : null}
      </div>
    </section>
  </div>;
}

function ConnectCard({ code, title, description, action }: { code: string; title: string; description: string; action: React.ReactNode }) {
  return <article className="card flex min-h-64 flex-col"><div className="flex items-start justify-between"><span className="grid h-10 min-w-10 place-items-center rounded-lg bg-[var(--surface-container)] px-2 text-xs font-bold text-[var(--primary-dark)]">{code}</span><Icon className="text-[var(--muted)]" name="store" size={18} /></div><h2 className="section-title mt-5">{title}</h2><p className="mt-2 flex-1 text-sm leading-6 text-[var(--muted)]">{description}</p><div className="mt-5">{action}</div></article>;
}
