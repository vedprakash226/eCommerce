import Link from "next/link";
import { AuthShell } from "../../../components/auth/AuthShell";

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Check your email" subtitle="Open the verification link sent by Supabase to activate your account.">
      <Link className="button-primary mt-7 w-full" href="/login">
        Back to login
      </Link>
    </AuthShell>
  );
}
