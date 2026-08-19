"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { getPublicEnv } from "../../lib/env";
import { signupErrorMessage } from "../../lib/auth/signup-error";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";
import { passwordSchema } from "@ecommerce/shared";

type Feedback = {
  kind: "error" | "success";
  text: string;
};

export function SignupForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);

    const validPassword = passwordSchema.safeParse(password);
    if (!validPassword.success) {
      setFeedback({ kind: "error", text: validPassword.error.issues[0]?.message ?? "Choose a stronger password." });
      setIsSubmitting(false);
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const env = getPublicEnv();
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: validPassword.data,
        options: { emailRedirectTo: `${env.appUrl}/auth/callback?next=${encodeURIComponent("/settings/profile")}` }
      });
      if (error) {
        setFeedback({ kind: "error", text: signupErrorMessage(error) });
      } else if (data.session) {
        router.replace("/settings/profile");
        router.refresh();
      } else {
        router.replace("/verify-email");
      }
    } catch (error) {
      setFeedback({ kind: "error", text: signupErrorMessage(error) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <label className="label">
        Work email
        <input
          className="input mt-2"
          onChange={(event) => setEmail(event.target.value)}
          onBlur={(event) => setEmail(event.currentTarget.value.trim().toLowerCase())}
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
          autoComplete="new-password"
          minLength={12}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
        <span className="mt-2 block text-xs font-normal text-[var(--muted)]">Use at least 12 characters with a letter and a number.</span>
      </label>
      {feedback ? (
        <p
          aria-live="polite"
          className={feedback.kind === "error" ? "alert-error" : "notice"}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </p>
      ) : null}
      <button
        className="button-primary w-full"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Creating account..." : "Create account"}
      </button>
      <p className="text-center text-xs text-[var(--muted)]">
        Already have an account?{" "}
        <Link className="font-semibold text-[var(--primary-dark)] hover:underline" href="/login">
          Log in
        </Link>
      </p>
    </form>
  );
}
