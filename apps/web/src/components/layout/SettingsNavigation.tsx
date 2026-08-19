"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "../shared/Icon";

const links = [
  ["Profile", "/settings/profile", "user"],
  ["Connections", "/settings/connections", "store"],
  ["Subscription", "/settings/subscription", "payments"],
  ["Notifications", "/settings/notifications", "alert"],
  ["Security", "/settings/security", "lock"]
] as const;

export function SettingsNavigation() {
  const pathname = usePathname();
  return <aside className="settings-sidebar"><p className="eyebrow">Workspace</p><nav aria-label="Settings" className="settings-nav">{links.map(([label, href, icon]) => <Link aria-current={pathname === href ? "page" : undefined} className="nav-link whitespace-nowrap" href={href} key={href}><Icon name={icon} size={17} />{label}</Link>)}</nav></aside>;
}
