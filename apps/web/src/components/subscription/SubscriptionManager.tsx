"use client";

import { useState } from "react";
import { cancelSubscription, startSubscription } from "../../app/(workspace)/actions";
import { DateTime, Money } from "../shared/Format";
import { Icon } from "../shared/Icon";
import { StatusBadge } from "../shared/StatusBadge";

type PlanPrice = { amount: string; currency: string };
type Subscription = { plan: string; status: string; trialEndsAt: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; planCatalog: { monthly: PlanPrice; annual: PlanPrice } | null };

export function SubscriptionManager({ subscription }: Readonly<{ subscription: Subscription }>) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function choose(plan: "MONTHLY" | "ANNUAL") { setBusy(true); const result = await startSubscription(plan); setBusy(false); if (!result.ok) setMessage(result.error); else if (result.data.shortUrl) window.location.assign(result.data.shortUrl); else setMessage("Checkout was created. Refresh to view the provider link."); }
  async function cancel() { setBusy(true); const result = await cancelSubscription(); setBusy(false); setMessage(result.ok ? "Cancellation is scheduled for the end of the billing period." : result.error); if (result.ok) location.reload(); }
  const accessDate = subscription.status === "TRIALING" && subscription.trialEndsAt ? <>Trial ends <DateTime value={subscription.trialEndsAt} /></> : subscription.currentPeriodEnd ? <>Current period ends <DateTime value={subscription.currentPeriodEnd} /></> : "No renewal date is available.";
  return <div className="space-y-6">
    <section className="card overflow-hidden border-indigo-100 bg-gradient-to-r from-white to-indigo-50/70"><div className="flex flex-wrap items-center justify-between gap-5"><div className="flex items-center gap-4"><span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--primary-soft)] text-[var(--primary-dark)]"><Icon name="shield" /></span><div><p className="metric-label">Current access</p><h2 className="mt-1 text-lg font-semibold capitalize">{subscription.plan.toLowerCase()} plan</h2><p className="mt-1 text-xs text-[var(--muted)]">{accessDate}</p></div></div><StatusBadge value={subscription.status} /></div>{subscription.cancelAtPeriodEnd ? <p className="mt-4 text-sm text-amber-700">Cancellation is scheduled.</p> : null}</section>
    <section className="grid gap-5 md:grid-cols-2"><Plan name="Monthly" price={subscription.planCatalog?.monthly ?? null} description="Flexible monthly billing for your seller workspace." onChoose={() => void choose("MONTHLY")} busy={busy} /><Plan name="Annual" price={subscription.planCatalog?.annual ?? null} description="Keep billing simple with one annual renewal." onChoose={() => void choose("ANNUAL")} busy={busy} /></section>
    {message ? <p aria-live="polite" className="notice">{message}</p> : null}
    {subscription.status === "ACTIVE" && !subscription.cancelAtPeriodEnd ? <button className="button-danger" disabled={busy} onClick={() => void cancel()}>Cancel at period end</button> : null}
    <p className="flex items-start gap-2 text-xs leading-5 text-[var(--muted)]"><Icon className="mt-0.5 shrink-0" name="lock" size={14} />Razorpay is used only for the Nexus SaaS subscription. Marketplace settlement analytics never enter this billing flow. Enabled two-factor authentication also protects billing actions.</p>
  </div>;
}

function Plan({ name, price, description, onChoose, busy }: { name: string; price: PlanPrice | null; description: string; onChoose: () => void; busy: boolean }) {
  return <article className="card flex min-h-64 flex-col"><p className="metric-label">Nexus plan</p><h2 className="mt-3 text-xl font-semibold">{name}</h2><p className="mt-1 text-sm font-medium text-[var(--foreground)]">{price ? <Money amount={price.amount} currency={price.currency} /> : "Price is temporarily unavailable"}</p><p className="mt-4 flex-1 text-sm leading-6 text-[var(--muted)]">{description}</p><button className="button-primary mt-5 w-full" disabled={busy || !price} onClick={onChoose}>{price ? `Choose ${name.toLowerCase()}` : "Checkout unavailable"}</button></article>;
}
