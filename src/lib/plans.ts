/**
 * Subscription plans. Change prices and limits here — the pricing page, settings page,
 * limit checks and Stripe checkout all read from this one place.
 * Stripe: create a monthly Price for each paid plan and put its id in STRIPE_PRICE_<PLAN>.
 */
export type PlanId = "TRIAL" | "STARTER" | "PRO" | "BUSINESS";

export interface PlanInfo {
  id: PlanId;
  name: string;
  /** £ per month */
  price: number;
  /** null = unlimited */
  drivers: number | null;
  ordersPerMonth: number | null;
  api: boolean;
  tagline: string;
  features: string[];
}

export const TRIAL_DAYS = 14;

export const PLANS: Record<PlanId, PlanInfo> = {
  TRIAL: {
    id: "TRIAL",
    name: "Free trial",
    price: 0,
    drivers: 5,
    ordersPerMonth: 300,
    api: true,
    tagline: `${TRIAL_DAYS} days of everything`,
    features: ["Up to 5 drivers", "300 orders", "Route optimisation", "Live tracking", "API access"],
  },
  STARTER: {
    id: "STARTER",
    name: "Starter",
    price: 29,
    drivers: 3,
    ordersPerMonth: 500,
    api: false,
    tagline: "For a single van operation",
    features: ["Up to 3 drivers", "500 orders / month", "Route optimisation", "Live customer tracking", "Photo + signature proof"],
  },
  PRO: {
    id: "PRO",
    name: "Pro",
    price: 79,
    drivers: 15,
    ordersPerMonth: 3000,
    api: true,
    tagline: "For growing delivery teams",
    features: ["Up to 15 drivers", "3,000 orders / month", "Everything in Starter", "API + shop integrations", "Analytics dashboard"],
  },
  BUSINESS: {
    id: "BUSINESS",
    name: "Business",
    price: 199,
    drivers: null,
    ordersPerMonth: null,
    api: true,
    tagline: "For fleets and multi-depot",
    features: ["Unlimited drivers", "Unlimited orders", "Everything in Pro", "Priority support", "Custom branding"],
  },
};

export const PAID_PLANS: PlanId[] = ["STARTER", "PRO", "BUSINESS"];

export function planInfo(plan: string): PlanInfo {
  return PLANS[(plan as PlanId) in PLANS ? (plan as PlanId) : "TRIAL"];
}

export interface CompanySubscription {
  plan: string;
  status: string;
  trialEndsAt: Date | string | null;
  currentPeriodEnd: Date | string | null;
  /** Billed through Stripe (renews itself) — otherwise "paid until" is set by the platform owner */
  stripeSubscriptionId?: string | null;
  closedAt?: Date | string | null;
}

export interface CompanyLimits {
  plan: string;
  maxDrivers?: number | null;
  maxOrdersPerMonth?: number | null;
  apiAccess?: boolean | null;
  csvImport?: boolean | null;
}

/** What this company may use: the plan's limits, unless the platform owner set something else. */
export function effectiveLimits(c: CompanyLimits): { drivers: number | null; ordersPerMonth: number | null; api: boolean; csvImport: boolean } {
  const plan = planInfo(c.plan);
  return {
    drivers: c.maxDrivers != null ? c.maxDrivers : plan.drivers,
    ordersPerMonth: c.maxOrdersPerMonth != null ? c.maxOrdersPerMonth : plan.ordersPerMonth,
    api: c.apiAccess != null ? c.apiAccess : plan.api,
    csvImport: c.csvImport !== false,
  };
}

/** Paused by the platform owner or closed: nobody from the company can use the app. */
export function isLockedOut(c: { status: string; closedAt?: Date | string | null }): boolean {
  return c.status === "SUSPENDED" || !!c.closedAt;
}

export interface SubscriptionState {
  active: boolean;
  /** Short message for banners, e.g. "Trial ends in 3 days" */
  message: string | null;
  tone: "ok" | "warn" | "danger";
  trialDaysLeft: number | null;
}

const GRACE_DAYS = 7;

/** Can this company create new orders / routes / drivers right now? */
export function subscriptionState(c: CompanySubscription, now = new Date()): SubscriptionState {
  const day = 86400000;
  if (c.closedAt) return { active: false, message: "This account is closed.", tone: "danger", trialDaysLeft: null };
  switch (c.status) {
    case "ACTIVE": {
      // Paid by invoice/bank transfer: "paid until" date set by the platform owner, then 7 days' grace
      if (!c.stripeSubscriptionId && c.currentPeriodEnd) {
        const end = new Date(c.currentPeriodEnd).getTime();
        if (now.getTime() > end) {
          const graceLeft = Math.ceil((end + GRACE_DAYS * day - now.getTime()) / day);
          if (graceLeft > 0) {
            return { active: true, message: `Payment due — ${graceLeft} day${graceLeft === 1 ? "" : "s"} before the account pauses.`, tone: "warn", trialDaysLeft: null };
          }
          return { active: false, message: "Payment overdue — the account is paused until it's paid.", tone: "danger", trialDaysLeft: null };
        }
      }
      return { active: true, message: null, tone: "ok", trialDaysLeft: null };
    }
    case "TRIALING": {
      const end = c.trialEndsAt ? new Date(c.trialEndsAt) : null;
      if (!end) return { active: true, message: null, tone: "ok", trialDaysLeft: null };
      const left = Math.ceil((end.getTime() - now.getTime()) / day);
      if (left <= 0) return { active: false, message: "Your free trial has ended — choose a plan to keep dispatching.", tone: "danger", trialDaysLeft: 0 };
      return {
        active: true,
        message: `Free trial — ${left} day${left === 1 ? "" : "s"} left`,
        tone: left <= 3 ? "warn" : "ok",
        trialDaysLeft: left,
      };
    }
    case "PAST_DUE": {
      const end = c.currentPeriodEnd ? new Date(c.currentPeriodEnd).getTime() : now.getTime();
      const graceLeft = Math.ceil((end + GRACE_DAYS * day - now.getTime()) / day);
      if (graceLeft > 0) {
        return { active: true, message: `Payment failed — please update your card (${graceLeft} days before the account pauses).`, tone: "warn", trialDaysLeft: null };
      }
      return { active: false, message: "Payment overdue — update your card in Settings to continue.", tone: "danger", trialDaysLeft: null };
    }
    case "CANCELED":
      return { active: false, message: "Your subscription is cancelled — choose a plan to continue.", tone: "danger", trialDaysLeft: null };
    case "SUSPENDED":
    default:
      return { active: false, message: "This account is paused. Please contact support.", tone: "danger", trialDaysLeft: null };
  }
}

export function formatLimit(n: number | null): string {
  return n == null ? "Unlimited" : n.toLocaleString("en-GB");
}
