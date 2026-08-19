import Link from "next/link";

export function Brand({ compact = false, href = "/dashboard" }: Readonly<{ compact?: boolean; href?: string }>) {
  return <Link aria-label="Nexus home" className="brand" href={href}><span aria-hidden="true" className="brand-mark"><span /><span /><span /></span>{!compact ? <span className="brand-word">Nexus</span> : null}</Link>;
}
