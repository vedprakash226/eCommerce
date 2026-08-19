import { AuthShell } from "../../../components/auth/AuthShell";
import { SignupForm } from "../../../components/auth/SignupForm";

export default function SignupPage() {
  return (
    <AuthShell centered title="Create your account" subtitle="Start your 7-day trial. No commitment.">
      <SignupForm />
    </AuthShell>
  );
}
