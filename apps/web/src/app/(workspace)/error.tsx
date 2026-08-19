"use client";

export default function WorkspaceError({ retry }: Readonly<{ error: Error & { digest?: string }; retry: () => void }>) {
  return <section className="card" role="alert"><h2 className="text-lg font-semibold">This page could not be loaded</h2><p className="mt-2 text-sm text-[var(--muted)]">Try again. If the problem continues, contact support and include the time this happened.</p><button className="button-primary mt-4" onClick={retry} type="button">Try again</button></section>;
}
