"use client";

import { usePathname } from "next/navigation";
import { Icon } from "../shared/Icon";

const routeNames: Array<[string, string]> = [["/settings/connections", "Marketplaces"], ["/settings/subscription", "Subscription"], ["/settings", "Settings"], ["/settlements", "Settlements"], ["/products", "Products"], ["/imports", "Imports"], ["/returns", "Returns"], ["/orders", "Orders"], ["/dashboard", "Overview"]];

export function WorkspaceTopbar() {
  const pathname = usePathname();
  const section = routeNames.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "Workspace";
  return <header className="workspace-topbar"><div className="workspace-crumbs"><span>Dashboard</span><Icon name="chevron" size={14} /><strong>{section}</strong></div></header>;
}
