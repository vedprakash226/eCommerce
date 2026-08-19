"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage("Email or password is incorrect.");
        return;
      }
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const destination = data?.currentLevel === "aal2"
        ? "/dashboard"
        : data?.nextLevel === "aal2"
          ? "/mfa/verify"
          : "/settings/security?setup=required";
      router.replace(destination);
      router.refresh();
    } catch {
      setMessage("Login is temporarily unavailable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <label className="label">
        Email address
        <input
          className="input mt-2"
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
          type="email"
          value={email}
        />
      </label>
      <label className="label">
        Password
        <input
          className="input mt-2"
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
          type="password"
          value={password}
        />
      </label>
      {message ? <p aria-live="polite" className="alert-error" role="alert">{message}</p> : null}
      <button
        className="button-primary w-full"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Logging in..." : "Log in"}
      </button>
      <div className="flex justify-between text-xs text-[var(--muted)]">
        <Link className="font-semibold text-[var(--primary-dark)] hover:underline" href="/forgot-password">
          Forgot password?
        </Link>
        <Link className="font-semibold text-[var(--primary-dark)] hover:underline" href="/signup">
          Create account
        </Link>
      </div>
    </form>
  );
}
