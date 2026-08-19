"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";
import { passwordSchema } from "@ecommerce/shared";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    const validPassword = passwordSchema.safeParse(password);
    if (!validPassword.success) {
      setMessage(validPassword.error.issues[0]?.message ?? "Choose a stronger password.");
      setIsSubmitting(false);
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) { setMessage("The password could not be updated. Request a new reset link."); return; }
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      router.replace(data?.currentLevel === "aal2" ? "/dashboard" : data?.nextLevel === "aal2" ? "/mfa/verify" : "/settings/security?setup=required");
      router.refresh();
    } catch {
      setMessage("The password could not be updated. Request a new reset link.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <label className="label">
        New password
        <input
          className="input mt-2"
          autoComplete="new-password"
          minLength={12}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
        <span className="mt-2 block text-xs font-normal text-[var(--muted)]">Use at least 12 characters with a letter and a number.</span>
      </label>
      {message ? <p aria-live="polite" className="alert-error" role="alert">{message}</p> : null}
      <button
        className="button-primary w-full"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Saving..." : "Save password"}
      </button>
    </form>
  );
}
