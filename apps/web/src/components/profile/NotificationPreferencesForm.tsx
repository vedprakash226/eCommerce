"use client";

import { FormEvent, useState } from "react";
import { saveNotificationPreferences } from "../../app/(workspace)/actions";

type Preferences = { notifySyncFailures: boolean; notifySettlementMismatch: boolean; notifyImportFailures: boolean };

export function NotificationPreferencesForm({ initial }: Readonly<{ initial: Preferences }>) {
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); const result = await saveNotificationPreferences(values); setBusy(false); setMessage(result.ok ? "Notification preferences saved." : result.error); }
  return <form className="card" onSubmit={submit}><fieldset><legend className="section-title">Needs Attention preferences</legend><p className="mt-1 text-xs text-[var(--muted)]">Choose which operational failures appear in your dashboard.</p><div className="mt-6 divide-y divide-[var(--surface-high)]"><Check description="Show an alert when a connected marketplace cannot sync." label="Marketplace sync failures" checked={values.notifySyncFailures} onChange={(checked) => setValues({ ...values, notifySyncFailures: checked })} /><Check description="Flag settlements where expected and received amounts differ." label="Settlement mismatches" checked={values.notifySettlementMismatch} onChange={(checked) => setValues({ ...values, notifySettlementMismatch: checked })} /><Check description="Surface CSV jobs that include invalid or failed rows." label="CSV import failures" checked={values.notifyImportFailures} onChange={(checked) => setValues({ ...values, notifyImportFailures: checked })} /></div></fieldset>{message ? <p aria-live="polite" className="notice mt-5">{message}</p> : null}<button className="button-primary mt-5" disabled={busy}>Save preferences</button></form>;
}

function Check({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="flex cursor-pointer items-start justify-between gap-5 py-4 first:pt-0 last:pb-0"><span><span className="block text-sm font-semibold">{label}</span><span className="mt-1 block text-xs leading-5 text-[var(--muted)]">{description}</span></span><input checked={checked} className="mt-1 h-5 w-5 shrink-0 accent-indigo-600" onChange={(event) => onChange(event.target.checked)} type="checkbox" /></label>;
}
