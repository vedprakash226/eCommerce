"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";

type FactorSummary = {
  id: string;
  friendly_name?: string;
  status: string;
};

export function MfaSettings({ setupRequired = false }: Readonly<{ setupRequired?: boolean }>) {
  const router = useRouter();
  const [factors, setFactors] = useState<FactorSummary[]>([]);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  async function loadFactors() {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.mfa.listFactors();

    if (error) {
      setMessage(error.message);
      return;
    }

    setFactors(
      data.totp.map((factor) => ({
        id: factor.id,
        friendly_name: factor.friendly_name ?? undefined,
        status: factor.status
      }))
    );
  }

  async function enroll() {
    setIsWorking(true);
    setMessage(null);

    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Nexus authenticator"
    });

    setIsWorking(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setFactorId(data.id);
    setQrCode(data.totp.qr_code);
    setSecret(data.totp.secret);
  }

  async function verify() {
    if (!factorId) {
      setMessage("Start enrollment before verifying a code.");
      return;
    }

    setIsWorking(true);
    setMessage(null);

    const supabase = createSupabaseBrowserClient();
    const challenge = await supabase.auth.mfa.challenge({ factorId });

    if (challenge.error) {
      setIsWorking(false);
      setMessage(challenge.error.message);
      return;
    }

    const verified = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.data.id,
      code
    });

    setIsWorking(false);

    if (verified.error) {
      setMessage(verified.error.message);
      return;
    }

    setMessage("Two-factor authentication is enabled.");
    setCode("");
    setFactorId(null);
    setQrCode(null);
    setSecret(null);
    if (setupRequired) {
      router.replace("/dashboard");
      router.refresh();
      return;
    }
    await loadFactors();
    router.refresh();
  }

  async function removeFactor(id: string) {
    setIsWorking(true);
    const { error } = await createSupabaseBrowserClient().auth.mfa.unenroll({ factorId: id });
    setIsWorking(false);
    setMessage(error ? "The authenticator could not be removed." : "Authenticator removed.");
    if (!error) await loadFactors();
  }

  useEffect(() => {
    let isMounted = true;
    const supabase = createSupabaseBrowserClient();

    void supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!isMounted) return;
      if (error) {
        setMessage("Authenticator factors could not be loaded.");
        return;
      }

      setFactors(
        data.totp.map((factor) => ({
          id: factor.id,
          friendly_name: factor.friendly_name ?? undefined,
          status: factor.status
        }))
      );
    });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section className="card">
      <h2 className="section-title">Two-factor authentication</h2>
      <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
        Use an authenticator app to add a second step to seller account login.
      </p>
      <div className="mt-5 space-y-3">
        {factors.length > 0 ? (
          factors.map((factor) => (
            <div className="rounded-lg border border-[var(--surface-high)] bg-[var(--surface-low)] px-4 py-3 text-sm" key={factor.id}>
              <span className="font-medium">{factor.friendly_name ?? "Authenticator app"}</span>
              <span className="ml-2 text-[var(--muted)]">{factor.status}</span>
              <button className="ml-3 text-red-700 underline" disabled={isWorking} onClick={() => void removeFactor(factor.id)} type="button">Remove</button>
            </div>
          ))
        ) : (
          <p className="text-sm text-[var(--muted)]">No verified authenticator factors yet.</p>
        )}
      </div>
      {qrCode ? (
        <div className="mt-5 space-y-4">
          <Image alt="Authenticator QR code" className="h-48 w-48 rounded-lg border border-[var(--surface-high)] bg-white p-2" height={192} src={qrCode} unoptimized width={192} />
          {secret ? <p className="max-w-md break-all text-sm text-[var(--muted)]">Manual setup key: <code className="font-mono text-xs text-[var(--foreground)]">{secret}</code></p> : null}
          <label className="label">
            Verification code
            <input
              className="input mt-2 w-full max-w-xs text-center text-xl tracking-[0.35em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              onChange={(event) => setCode(event.target.value)}
              value={code}
            />
          </label>
          <button
            className="button-primary"
            disabled={isWorking || code.length < 6}
            onClick={() => void verify()}
            type="button"
          >
            Verify code
          </button>
        </div>
      ) : (
        <button
          className="button-primary mt-5"
          disabled={isWorking}
          onClick={() => void enroll()}
          type="button"
        >
          {isWorking ? "Starting..." : "Set up authenticator"}
        </button>
      )}
      {message ? <p aria-live="polite" className="notice mt-4">{message}</p> : null}
    </section>
  );
}
