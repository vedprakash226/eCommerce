"use client";

import { FormEvent, useState } from "react";
import { sellerProfileSchema } from "@ecommerce/shared";
import { saveProfile } from "../../app/(workspace)/actions";

type Profile = { fullName: string; businessName: string; phoneNumber: string | null };

export function ProfileForm({ initialProfile }: Readonly<{ initialProfile: Profile | null }>) {
  const [fullName, setFullName] = useState(initialProfile?.fullName ?? "");
  const [businessName, setBusinessName] = useState(initialProfile?.businessName ?? "");
  const [phoneNumber, setPhoneNumber] = useState(initialProfile?.phoneNumber ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setMessage(null);
    const parsed = sellerProfileSchema.safeParse({ fullName, businessName, phoneNumber });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Check the profile fields"); return; }
    setBusy(true);
    const result = await saveProfile(parsed.data);
    setBusy(false); setMessage(result.ok ? "Profile saved." : result.error);
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="mb-6 border-b border-[var(--surface-high)] pb-4"><h2 className="section-title">Personal and store information</h2><p className="mt-1 text-xs text-[var(--muted)]">These details identify your seller workspace.</p></div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="label">Full name<input autoComplete="name" className="input mt-2" onChange={(event) => setFullName(event.target.value)} required value={fullName} /></label>
        <label className="label">Business/store name<input autoComplete="organization" className="input mt-2" onChange={(event) => setBusinessName(event.target.value)} required value={businessName} /></label>
        <label className="label">Phone number<input autoComplete="tel" className="input mt-2" inputMode="tel" onChange={(event) => setPhoneNumber(event.target.value)} placeholder="+919876543210" type="tel" value={phoneNumber} /></label>
      </div>
      {message ? <p aria-live="polite" className="notice mt-4">{message}</p> : null}
      <button className="button-primary mt-5" disabled={busy} type="submit">{busy ? "Saving…" : "Save profile"}</button>
    </form>
  );
}
