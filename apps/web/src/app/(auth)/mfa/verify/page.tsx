import { AuthShell } from "../../../../components/auth/AuthShell";
import { MfaChallengeForm } from "../../../../components/auth/MfaChallengeForm";

export default function MfaVerifyPage() {
  return <AuthShell title="Two-factor verification" subtitle="Enter the current six-digit code from your authenticator app."><MfaChallengeForm /></AuthShell>;
}
