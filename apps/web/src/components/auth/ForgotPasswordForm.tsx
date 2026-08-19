"use client";

import { FormEvent, useState } from "react";
import { getPublicEnv } from "../../lib/env";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    try {
      const env = getPublicEnv();
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.appUrl}/auth/callback?next=/reset-password` });
      setMessage("If an account exists for that email, a reset link has been sent.");
    } catch {
      setMessage("If an account exists for that email, a reset link has been sent.");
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
      {message ? <p aria-live="polite" className="notice">{message}</p> : null}
      <button
        className="button-primary w-full"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Sending..." : "Send reset link"}
      </button>
    </form>
  );
}
