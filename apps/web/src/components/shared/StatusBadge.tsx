const tone: Record<string, string> = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700", CONNECTED: "border-emerald-200 bg-emerald-50 text-emerald-700", MATCHED: "border-emerald-200 bg-emerald-50 text-emerald-700", DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  TRIALING: "border-indigo-200 bg-indigo-50 text-indigo-700", SHIPPED: "border-blue-200 bg-blue-50 text-blue-700", CONFIRMED: "border-indigo-200 bg-indigo-50 text-indigo-700",
  PENDING: "border-amber-200 bg-amber-50 text-amber-800", WARNING: "border-amber-200 bg-amber-50 text-amber-800", MISMATCH: "border-red-200 bg-red-50 text-red-700",
  FAILED: "border-red-200 bg-red-50 text-red-700", SYNC_FAILED: "border-red-200 bg-red-50 text-red-700", REAUTH_REQUIRED: "border-red-200 bg-red-50 text-red-700",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-700", DISCONNECTED: "border-slate-200 bg-slate-100 text-slate-700", EXPIRED: "border-slate-200 bg-slate-100 text-slate-700"
};

export function StatusBadge({ value }: Readonly<{ value: string }>) {
  return <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.035em] ${tone[value] ?? "border-slate-200 bg-slate-100 text-slate-700"}`}>{value.replaceAll("_", " ").toLowerCase()}</span>;
}
