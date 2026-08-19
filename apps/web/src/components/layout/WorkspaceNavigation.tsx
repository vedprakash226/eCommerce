"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoutButton } from "../auth/LogoutButton";
import { Brand } from "../shared/Brand";
import { Icon, type IconName } from "../shared/Icon";
import { canAccessWorkspacePath, workspaceUnlockReason, type WorkspaceAccessStage } from "../../lib/workspace-access";
import { useWorkspaceAccess } from "./WorkspaceAccessProvider";

const primary = [
  ["Overview", "/dashboard", "dashboard"], ["Orders", "/orders", "orders"],
  ["Settlements", "/settlements", "payments"], ["Returns", "/returns", "returns"],
  ["Products", "/products", "products"], ["Imports", "/imports", "import"]
] as const;
const secondary = [
  ["Marketplaces", "/settings/connections", "store"],
  ["Subscription", "/settings/subscription", "shield"],
  ["Settings", "/settings/profile", "settings"]
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  if (href === "/settings/profile") return pathname.startsWith("/settings/") && !pathname.startsWith("/settings/connections") && !pathname.startsWith("/settings/subscription");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavigationItem({ label, href, icon, active, stage, onNavigate }: Readonly<{ label: string; href: string; icon: IconName; active: boolean; stage: WorkspaceAccessStage; onNavigate?: () => void }>) {
  if (!canAccessWorkspacePath(stage, href)) {
    const reason = workspaceUnlockReason(stage);
    return <span aria-disabled="true" className="nav-link nav-link-disabled" role="link" title={reason}><Icon name={icon} size={19} /><span>{label}</span><span className="sr-only"> — {reason}</span></span>;
  }
  return <Link aria-current={active ? "page" : undefined} className="nav-link" href={href} onClick={onNavigate}><Icon name={icon} size={19} /><span>{label}</span></Link>;
}

function NavigationLinks({ pathname, stage, onNavigate }: Readonly<{ pathname: string; stage: WorkspaceAccessStage; onNavigate?: () => void }>) {
  return <nav aria-label="Primary navigation" className="workspace-nav">{[primary, secondary].map((group, index) => <div className={index ? "workspace-nav-group" : undefined} key={index}>{group.map(([label, href, icon]) => <NavigationItem active={isActive(pathname, href)} href={href} icon={icon} key={href} label={label} onNavigate={onNavigate} stage={stage} />)}</div>)}</nav>;
}

function UserSummary({ email }: Readonly<{ email: string }>) {
  const initial = email.trim().charAt(0).toUpperCase() || "S";
  return <div className="workspace-user"><span aria-hidden="true" className="workspace-avatar">{initial}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-[var(--foreground)]">Seller account</p><p className="truncate text-[11px] text-[var(--muted)]" title={email}>{email}</p></div><LogoutButton compact /></div>;
}

export function WorkspaceNavigation({ email }: Readonly<{ email: string }>) {
  const pathname = usePathname();
  const stage = useWorkspaceAccess();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? []);
    focusable()[0]?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); return; }
      if (event.key !== "Tab") return;
      const items = focusable(); const first = items[0]; const last = items.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", handleKey);
    return () => { window.removeEventListener("keydown", handleKey); document.body.style.overflow = previousOverflow; trigger?.focus(); };
  }, [open]);
  return <><aside className="workspace-sidebar"><div className="workspace-brand"><Brand /></div><NavigationLinks pathname={pathname} stage={stage} /><UserSummary email={email} /></aside><header className="workspace-mobile-header"><button aria-expanded={open} aria-label="Open navigation" className="icon-button" onClick={() => setOpen(true)} ref={triggerRef} type="button"><Icon name="menu" /></button><Brand /><LogoutButton compact /></header>{open ? <div aria-label="Mobile navigation" aria-modal="true" className="mobile-nav-layer" role="dialog"><button aria-label="Close navigation" className="mobile-nav-backdrop" onClick={() => setOpen(false)} type="button" /><aside className="mobile-nav-panel" ref={panelRef}><div className="workspace-brand"><Brand /><button aria-label="Close navigation" className="icon-button" onClick={() => setOpen(false)} type="button"><Icon name="x" /></button></div><NavigationLinks onNavigate={() => setOpen(false)} pathname={pathname} stage={stage} /><UserSummary email={email} /></aside></div> : null}</>;
}
