import { AuthShell } from "../../../components/auth/AuthShell";
import { LoginForm } from "../../../components/auth/LoginForm";

export default function LoginPage() {
  return (
    <AuthShell title="Log in" subtitle="Access your seller workspace.">
      <LoginForm />
    </AuthShell>
  );
}
