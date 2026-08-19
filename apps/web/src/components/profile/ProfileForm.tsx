"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { sellerProfileSchema } from "@ecommerce/shared";
import { saveProfile } from "../../app/(workspace)/actions";

type Profile = { fullName: string; businessName: string; phoneNumber: string | null };

export function ProfileForm({ initialProfile }: Readonly<{ initialProfile: Profile | null }>) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialProfile?.fullName ?? "");
  const [businessName, setBusinessName] = useState(initialProfile?.businessName ?? "");
  const [phoneNumber, setPhoneNumber] = useState(initialProfile?.phoneNumber ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [messageKind, setMessageKind] = useState<"error" | "success">("success");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setMessage(null);
    const parsed = sellerProfileSchema.safeParse({ fullName, businessName, phoneNumber });
    if (!parsed.success) { setMessageKind("error"); setMessage(parsed.error.issues[0]?.message ?? "Check the profile fields"); return; }
    setBusy(true);
    const result = await saveProfile(parsed.data);
    setBusy(false);
    if (!result.ok) { setMessageKind("error"); setMessage(result.error); return; }
    if (!initialProfile) {
      router.replace("/settings/security?setup=required");
      router.refresh();
      return;
    }
    setMessageKind("success"); setMessage("Profile saved.");
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="mb-6 border-b border-[var(--surface-high)] pb-4"><h2 className="section-title">Personal and store information</h2><p className="mt-1 text-xs text-[var(--muted)]">These details identify your seller workspace.</p></div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="label">Full name<input autoComplete="name" className="input mt-2" onChange={(event) => setFullName(event.target.value)} required value={fullName} /></label>
        <label className="label">Business/store name<input autoComplete="organization" className="input mt-2" onChange={(event) => setBusinessName(event.target.value)} required value={businessName} /></label>
        <label className="label">Phone number<input autoComplete="tel" className="input mt-2" inputMode="tel" onChange={(event) => setPhoneNumber(event.target.value)} placeholder="+919876543210" type="tel" value={phoneNumber} /></label>
      </div>
      {message ? <p aria-live="polite" className={`${messageKind === "error" ? "alert-error" : "notice"} mt-4`} role={messageKind === "error" ? "alert" : "status"}>{message}</p> : null}
      <button className="button-primary mt-5" disabled={busy} type="submit">{busy ? "Saving…" : "Save profile"}</button>
    </form>
  );
}
