"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function ImportProgressRefresh({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => router.refresh(), 2_000);
    return () => window.clearInterval(interval);
  }, [active, router]);

  return active ? <p aria-live="polite" className="notice mt-6" role="status">Import processing is running. This page updates automatically.</p> : null;
}
