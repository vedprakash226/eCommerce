import { SettingsNavigation } from "../../../components/layout/SettingsNavigation";

export default function SettingsLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <div className="settings-layout"><SettingsNavigation /><div className="min-w-0">{children}</div></div>; }
