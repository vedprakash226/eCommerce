"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) { useEffect(() => { Sentry.captureException(error); }, [error]); return <html lang="en"><body><main className="flex min-h-screen items-center justify-center p-6"><section className="card max-w-md"><p className="eyebrow">Nexus</p><h1 className="text-2xl font-semibold">The workspace could not load</h1><p className="mt-2 text-[var(--muted)]">Try again in a moment.</p><button className="button-primary mt-5" onClick={retry}>Try again</button></section></main></body></html>; }
