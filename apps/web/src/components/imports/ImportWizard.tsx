"use client";

import { ChangeEvent, useState } from "react";
import type { ImportConfirmInput } from "@ecommerce/shared";
import { useRouter } from "next/navigation";
import { confirmImport, previewImport } from "../../app/(workspace)/actions";

type Preview = { fileHash: string; headers: string[]; totalRows: number; missingHeaders: string[]; preview: Array<Record<string, string>>; valid: boolean; warnings: string[] };

export function ImportWizard() {
  const router = useRouter();
  const [input, setInput] = useState<ImportConfirmInput | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [marketplaceCode, setMarketplaceCode] = useState<"MEESHO" | "CSV">("MEESHO");
  const [importType, setImportType] = useState<"ORDERS" | "RETURNS" | "SETTLEMENTS">("ORDERS");

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    setInput(null); setPreview(null);
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > 5_000_000) { setMessage("Choose a CSV file no larger than 5 MB."); return; }
    setBusy(true); setMessage(null); const content = await file.text();
    const nextInput = { fileName: file.name, marketplaceCode, importType, content };
    const result = await previewImport(nextInput);
    setBusy(false);
    if (!result.ok) { setMessage(result.error); return; }
    const nextPreview = result.data as unknown as Preview;
    setInput({ ...nextInput, expectedHash: nextPreview.fileHash }); setPreview(nextPreview);
  }

  async function confirm() {
    if (!input || !preview?.valid) return;
    setBusy(true); setMessage(null); const result = await confirmImport(input); setBusy(false);
    if (!result.ok) { setMessage(result.error); return; }
    const job = result.data as { id?: string };
    if (job.id) { router.push(`/imports/${encodeURIComponent(job.id)}`); return; }
    setMessage("Import queued. Open import history to review its progress."); setInput(null); setPreview(null);
  }

  function changeMarketplace(value: "MEESHO" | "CSV") { setMarketplaceCode(value); setInput(null); setPreview(null); setMessage(null); }
  function changeImportType(value: "ORDERS" | "RETURNS" | "SETTLEMENTS") { setImportType(value); setInput(null); setPreview(null); setMessage(null); }

  return <div className="space-y-6">
    <section className="card">
      <ol aria-label="Import steps" className="grid gap-3 sm:grid-cols-4">{["Upload", "Validate & preview", "Confirm", "Result"].map((step, index) => { const active = index === 0 || (index === 1 && Boolean(preview)); return <li className={`flex items-center gap-2 text-xs font-semibold ${active ? "text-[var(--primary-dark)]" : "text-[var(--muted)]"}`} key={step}><span className={`grid h-6 w-6 place-items-center rounded-full text-[10px] ${active ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-container)]"}`}>{index + 1}</span>{step}</li>; })}</ol>
      <div className="mt-7 grid gap-4 sm:grid-cols-3"><label className="label">Marketplace<select className="input mt-2" disabled={busy} onChange={(event) => changeMarketplace(event.target.value as "MEESHO" | "CSV")} value={marketplaceCode}><option value="MEESHO">Meesho</option><option value="CSV">Generic CSV</option></select></label><label className="label">Data type<select className="input mt-2" disabled={busy} onChange={(event) => changeImportType(event.target.value as typeof importType)} value={importType}><option value="ORDERS">Orders</option><option value="RETURNS">Returns</option><option value="SETTLEMENTS">Settlements</option></select></label><label className="label">CSV file<input accept=".csv,text/csv" className="input mt-2 file:mr-3 file:rounded file:border-0 file:bg-[var(--surface-container)] file:px-3 file:py-1 file:text-xs file:font-semibold" disabled={busy} onChange={(event) => void chooseFile(event)} type="file" /></label></div>
      <p className="mt-4 text-xs text-[var(--muted)]">Files are encrypted while queued and removed after processing finishes.</p>
      {importType === "SETTLEMENTS" ? <p className="mt-2 text-xs text-[var(--muted)]">For settlements with multiple rows, include a signed <code>line_amount</code> column for each payout, fee, or adjustment line.</p> : null}
    </section>
    {message ? <p aria-live="polite" className="notice" role="status">{message}</p> : null}
    {preview ? <section className="card overflow-hidden p-0"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--surface-high)] bg-[var(--surface-low)] px-5 py-4 sm:px-6"><div><h2 className="section-title">Preview</h2><p className="mt-1 text-xs text-[var(--muted)]">{preview.totalRows.toLocaleString("en-IN")} rows · {preview.headers.length} columns</p></div><span className={preview.valid ? "rounded bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700" : "rounded bg-red-50 px-2 py-1 text-xs font-semibold text-red-700"}>{preview.valid ? "Ready to import" : "Validation failed"}</span></div><div className="p-5 sm:p-6">{preview.missingHeaders.length ? <div className="alert-error" role="alert">Missing headers: {preview.missingHeaders.join(", ")}</div> : null}<div className="table-wrap mt-4"><table><caption className="sr-only">First five parsed CSV rows</caption><thead><tr>{preview.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead><tbody>{preview.preview.map((row, index) => <tr key={index}>{preview.headers.map((header) => <td key={header}>{row[header]}</td>)}</tr>)}</tbody></table></div><button className="button-primary mt-5" disabled={busy || !preview.valid} onClick={() => void confirm()} type="button">{busy ? "Importing…" : "Confirm import"}</button></div></section> : null}
  </div>;
}
