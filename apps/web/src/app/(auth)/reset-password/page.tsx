import { AuthShell } from "../../../components/auth/AuthShell";
import { ResetPasswordForm } from "../../../components/auth/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 12 characters with letters and numbers.">
      <ResetPasswordForm />
    </AuthShell>
  );
}
