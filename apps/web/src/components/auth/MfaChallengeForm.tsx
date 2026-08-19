"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";

export function MfaChallengeForm() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void createSupabaseBrowserClient().auth.mfa.listFactors().then(({ data, error }) => {
      const factor = data?.totp.find((item) => item.status === "verified");
      if (error || !factor) setMessage("No verified authenticator is available for this account.");
      else setFactorId(factor.id);
    });
  }, []);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!factorId) return;
    setBusy(true); setMessage(null);
    const { error } = await createSupabaseBrowserClient().auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (error) { setMessage("The verification code is invalid or expired."); return; }
    router.replace("/dashboard"); router.refresh();
  }

  return (
    <form className="space-y-4" onSubmit={verify}>
      <label className="label">Authenticator code<input autoComplete="one-time-code" className="input mt-2 text-center text-xl tracking-[0.35em]" inputMode="numeric" maxLength={6} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} pattern="[0-9]{6}" required value={code} /></label>
      {message ? <p className="alert-error" role="alert">{message}</p> : null}
      <button className="button-primary w-full" disabled={busy || code.length !== 6 || !factorId} type="submit">{busy ? "Verifying…" : "Verify and continue"}</button>
    </form>
  );
}
