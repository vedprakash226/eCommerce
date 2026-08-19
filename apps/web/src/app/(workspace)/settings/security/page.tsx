import { MfaSettings } from "../../../../components/security/MfaSettings";
import { PageHeader } from "../../../../components/shared/PageHeader";
export default function SecuritySettingsPage() { return <><PageHeader title="Account security" description="Add or remove authenticator apps. Verified factors are challenged during every new login." /><MfaSettings /></>; }
