"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";

type FactorSummary = {
  id: string;
  friendly_name?: string;
  factor_type: string;
  status: string;
};

const AUTHENTICATOR_NAME = "Nexus authenticator";

function verifiedTotpFactors(allFactors: readonly FactorSummary[]) {
  return allFactors.filter(
    (factor) => factor.factor_type === "totp" && factor.status === "verified"
  );
}

function enrollmentPlan(allFactors: readonly FactorSummary[]) {
  const totpFactors = allFactors.filter((factor) => factor.factor_type === "totp");
  const verifiedNames = new Set(
    totpFactors
      .filter((factor) => factor.status === "verified")
      .map((factor) => factor.friendly_name?.trim())
      .filter((name): name is string => Boolean(name))
  );

  let friendlyName = AUTHENTICATOR_NAME;
  let suffix = 2;
  while (verifiedNames.has(friendlyName)) {
    friendlyName = `${AUTHENTICATOR_NAME} ${suffix}`;
    suffix += 1;
  }

  const staleFactor = totpFactors.find(
    (factor) =>
      factor.status === "unverified" && factor.friendly_name?.trim() === friendlyName
  );

  return { friendlyName, staleFactorId: staleFactor?.id ?? null };
}

export function MfaSettings() {
  const router = useRouter();
  const [factors, setFactors] = useState<FactorSummary[]>([]);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [hasIncompleteSetup, setHasIncompleteSetup] = useState(false);

  function updateFactorState(allFactors: readonly FactorSummary[]) {
    setFactors(verifiedTotpFactors(allFactors));
    setHasIncompleteSetup(Boolean(enrollmentPlan(allFactors).staleFactorId));
  }

  async function loadFactors() {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.auth.mfa.listFactors();

    if (error || !data) {
      setMessage("Authenticator factors could not be loaded.");
      return;
    }

    updateFactorState(data.all);
  }

  async function enroll() {
    setIsWorking(true);
    setMessage(null);
    setFactorId(null);
    setQrCode(null);
    setSecret(null);
    setCode("");

    try {
      const supabase = createSupabaseBrowserClient();
      const listed = await supabase.auth.mfa.listFactors();

      if (listed.error || !listed.data) {
        setMessage("Authenticator factors could not be checked. Please try again.");
        return;
      }

      updateFactorState(listed.data.all);
      const plan = enrollmentPlan(listed.data.all);

      if (plan.staleFactorId) {
        const removed = await supabase.auth.mfa.unenroll({ factorId: plan.staleFactorId });
        if (removed.error) {
          setMessage(
            "The previous authenticator setup could not be cleared. Try removing it and starting again."
          );
          return;
        }
        setHasIncompleteSetup(false);
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: plan.friendlyName
      });

      if (error || !data) {
        setMessage("Authenticator setup could not be started. Please try again.");
        return;
      }

      setFactorId(data.id);
      setQrCode(
        data.totp.qr_code.startsWith("data:image/svg+xml;")
          ? data.totp.qr_code
          : null
      );
      setSecret(data.totp.secret);
      setHasIncompleteSetup(true);
      if (!data.totp.qr_code.startsWith("data:image/svg+xml;")) {
        setMessage("The QR code could not be displayed. Use the manual setup key instead.");
      }
    } catch {
      setMessage("Authenticator setup could not be started. Please try again.");
    } finally {
      setIsWorking(false);
    }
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

      updateFactorState(data.all);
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
      {factorId ? (
        <div className="mt-5 space-y-4">
          {qrCode ? (
            // Supabase returns an ephemeral SVG data URI; Next Image cannot optimize it.
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="Authenticator QR code" className="h-48 w-48 rounded-lg border border-[var(--surface-high)] bg-white p-2" height={192} src={qrCode} width={192} />
          ) : null}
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
          {isWorking
            ? "Starting..."
            : hasIncompleteSetup
              ? "Restart authenticator setup"
              : factors.length > 0
                ? "Add another authenticator"
                : "Set up authenticator"}
        </button>
      )}
      {message ? <p aria-live="polite" className="notice mt-4">{message}</p> : null}
    </section>
  );
}
