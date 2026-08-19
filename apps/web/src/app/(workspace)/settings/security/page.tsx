import { MfaSettings } from "../../../../components/security/MfaSettings";
import { PageHeader } from "../../../../components/shared/PageHeader";
export default function SecuritySettingsPage() { return <><PageHeader eyebrow="Settings" title="Account security" description="Two-factor authentication is optional. If you enable it, your authenticator will be required during future logins." /><MfaSettings /></>; }
