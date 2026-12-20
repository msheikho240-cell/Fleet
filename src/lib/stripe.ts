import { createHmac, timingSafeEqual } from "crypto";
import type { PlanId } from "@/lib/plans";

/**
 * Minimal Stripe client (no SDK needed). Billing switches on when STRIPE_SECRET_KEY is set.
 * Env: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_STARTER, STRIPE_PRICE_PRO, STRIPE_PRICE_BUSINESS
 */
export function stripeEnabled(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

export function priceIdFor(plan: PlanId): string | null {
  const map: Partial<Record<PlanId, string | undefined>> = {
    STARTER: process.env.STRIPE_PRICE_STARTER,
    PRO: process.env.STRIPE_PRICE_PRO,
    BUSINESS: process.env.STRIPE_PRICE_BUSINESS,
  };
  return map[plan] || null;
}

export function planForPrice(priceId: string | null | undefined): PlanId | null {
  if (!priceId) return null;
  for (const plan of ["STARTER", "PRO", "BUSINESS"] as PlanId[]) {
    if (priceIdFor(plan) === priceId) return plan;
  }
  return null;
}

type Params = Record<string, string | number | boolean | undefined | null>;

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST", path: string, params: Params = {}): Promise<T> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) body.append(k, String(v));
  }
  const url = `https://api.stripe.com/v1${path}${method === "GET" && body.toString() ? `?${body}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    const msg = (data as { error?: { message?: string } })?.error?.message || `Stripe error ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

/** Check the Stripe-Signature header. Returns the parsed event or null. */
export function verifyStripeEvent(payload: string, header: string | null): StripeEvent | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return null;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  ) as Record<string, string>;
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return null; // 5 minute tolerance
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const signatures = header
    .split(",")
    .filter((p) => p.trim().startsWith("v1="))
    .map((p) => p.trim().slice(3));
  const ok = signatures.some((sig) => {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!ok) return null;
  try {
    return JSON.parse(payload) as StripeEvent;
  } catch {
    return null;
  }
}

export interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

export interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: { data: { price?: { id: string }; current_period_end?: number }[] };
}

type CompanyStatus = "ACTIVE" | "PAST_DUE" | "CANCELED";

/** Map a Stripe subscription onto our plan/status fields. */
export function subscriptionToCompany(sub: StripeSubscription): {
  plan?: PlanId;
  status?: CompanyStatus;
  currentPeriodEnd?: Date;
  stripeSubscriptionId: string;
  stripeCustomerId?: string;
} {
  const item = sub.items?.data?.[0];
  const plan = planForPrice(item?.price?.id);
  const periodEnd = sub.current_period_end ?? item?.current_period_end;
  const status: CompanyStatus | null =
    sub.status === "active" || sub.status === "trialing"
      ? "ACTIVE"
      : sub.status === "past_due" || sub.status === "unpaid"
        ? "PAST_DUE"
        : sub.status === "canceled" || sub.status === "incomplete_expired"
          ? "CANCELED"
          : null; // "incomplete" etc: leave as is until it settles
  return {
    ...(plan ? { plan } : {}),
    ...(status ? { status } : {}),
    ...(periodEnd ? { currentPeriodEnd: new Date(periodEnd * 1000) } : {}),
    stripeSubscriptionId: sub.id,
    ...(typeof sub.customer === "string" ? { stripeCustomerId: sub.customer } : {}),
  };
}
