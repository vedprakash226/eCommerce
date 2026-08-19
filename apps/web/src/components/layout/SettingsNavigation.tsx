"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "../shared/Icon";
import { canAccessWorkspacePath, workspaceUnlockReason } from "../../lib/workspace-access";
import { useWorkspaceAccess } from "./WorkspaceAccessProvider";

const links = [
  ["Profile", "/settings/profile", "user"],
  ["Connections", "/settings/connections", "store"],
  ["Subscription", "/settings/subscription", "payments"],
  ["Notifications", "/settings/notifications", "alert"],
  ["Security", "/settings/security", "lock"]
] as const;

export function SettingsNavigation() {
  const pathname = usePathname();
  const stage = useWorkspaceAccess();
  return <aside className="settings-sidebar"><p className="eyebrow">Workspace</p><nav aria-label="Settings" className="settings-nav">{links.map(([label, href, icon]) => {
    if (!canAccessWorkspacePath(stage, href)) {
      const reason = workspaceUnlockReason(stage);
      return <span aria-disabled="true" className="nav-link nav-link-disabled whitespace-nowrap" key={href} role="link" title={reason}><Icon name={icon} size={17} />{label}<span className="sr-only"> — {reason}</span></span>;
    }
    return <Link aria-current={pathname === href ? "page" : undefined} className="nav-link whitespace-nowrap" href={href} key={href}><Icon name={icon} size={17} />{label}</Link>;
  })}</nav></aside>;
}
