// Delivery dates: when the customer expects the order, and how close or late it is.
// Shared by the office screens and the API, so the colours and the counts always agree.
// The date lives in Order.scheduledFor (a calendar day, stored at midday).

import { localDateKey } from "@/lib/dates";
import { formatDay } from "@/lib/tracking";

/** Delivered or cancelled: nothing left to plan. */
export const CLOSED_STATUSES = ["DELIVERED", "CANCELLED"] as const;
/** Waiting for the office to put it on a route. */
export const UNPLANNED_STATUSES = ["PENDING", "FAILED"] as const;
/** On a route and with a driver. */
export const ON_ROUTE_STATUSES = ["ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY"] as const;

export type DueLevel =
  | "late" // the day has passed and it isn't delivered
  | "plannedLate" // on a route that runs after the delivery date
  | "today" // due today, not on a route yet
  | "tomorrow" // due tomorrow, not on a route yet
  | "soon" // due in 2–3 days, not on a route yet
  | "later" // due later, not on a route yet
  | "planned" // on a route on or before the delivery date
  | "none" // no delivery date
  | "onTime" // delivered on or before the date
  | "deliveredLate" // delivered after the date
  | "closed"; // cancelled, or delivered without a date

export interface DueInfo {
  level: DueLevel;
  /** The delivery date as YYYY-MM-DD, or null. */
  dueKey: string | null;
  /** Short words for a chip, e.g. "2 days late", "Due today". Empty when there's nothing to say. */
  label: string;
  /** Days late, days to go, or days the route is after the date (depends on level). */
  days: number | null;
  /** Not delivered yet and 3 days or less to the delivery date (or already past it): highlight it. */
  soon: boolean;
}

/** How many days ahead an order counts as "coming up" and gets the yellow highlight. */
export const SOON_DAYS = 3;

/** "In 3 days" style plural. */
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/** A calendar-day field (delivery date, route date) as YYYY-MM-DD. */
export function dayKeyOf(d: string | Date | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
  const t = typeof d === "string" ? new Date(d) : d;
  return isNaN(t.getTime()) ? null : t.toISOString().slice(0, 10);
}

/** Whole days from a to b (both YYYY-MM-DD). Positive when b is later. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

/** YYYY-MM-DD for today plus n days, in local time. */
export function dayKeyFromToday(n: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + n);
  return localDateKey(d);
}

export function deliveryDue(
  o: {
    status: string;
    scheduledFor?: string | Date | null;
    deliveredAt?: string | Date | null;
    route?: { date?: string | Date | null } | null;
  },
  today: string = localDateKey()
): DueInfo {
  const info = dueInfo(o, today);
  const open = o.status !== "DELIVERED" && o.status !== "CANCELLED";
  const left = info.dueKey ? daysBetween(today, info.dueKey) : null;
  return { ...info, soon: open && left !== null && left <= SOON_DAYS };
}

function dueInfo(
  o: {
    status: string;
    scheduledFor?: string | Date | null;
    deliveredAt?: string | Date | null;
    route?: { date?: string | Date | null } | null;
  },
  today: string
): Omit<DueInfo, "soon"> {
  const due = dayKeyOf(o.scheduledFor);

  if (o.status === "DELIVERED") {
    if (!due || !o.deliveredAt) return { level: "closed", dueKey: due, label: "", days: null };
    const deliveredDay = localDateKey(new Date(o.deliveredAt));
    const late = daysBetween(due, deliveredDay);
    return late > 0
      ? { level: "deliveredLate", dueKey: due, label: `${days(late)} late`, days: late }
      : { level: "onTime", dueKey: due, label: "On time", days: 0 };
  }
  if (o.status === "CANCELLED") return { level: "closed", dueKey: due, label: "", days: null };
  if (!due) return { level: "none", dueKey: null, label: "No date", days: null };

  const toGo = daysBetween(today, due);
  if (toGo < 0) return { level: "late", dueKey: due, label: `${days(-toGo)} late`, days: -toGo };

  const routeDay = (ON_ROUTE_STATUSES as readonly string[]).includes(o.status) ? dayKeyOf(o.route?.date) : null;
  if (routeDay) {
    const after = daysBetween(due, routeDay);
    if (after > 0) return { level: "plannedLate", dueKey: due, label: `Planned ${days(after)} late`, days: after };
    return { level: "planned", dueKey: due, label: routeDay === today ? "On today's route" : `On route ${formatDay(routeDay)}`, days: toGo };
  }

  if (toGo === 0) return { level: "today", dueKey: due, label: "Due today", days: 0 };
  if (toGo === 1) return { level: "tomorrow", dueKey: due, label: "Due tomorrow", days: 1 };
  if (toGo <= 3) return { level: "soon", dueKey: due, label: `In ${days(toGo)}`, days: toGo };
  return { level: "later", dueKey: due, label: `In ${days(toGo)}`, days: toGo };
}

/** Chip under the date. One colour for "coming up": yellow. */
export function dueChip(d: DueInfo): string {
  if (d.soon) return "bg-signal-300 text-ink";
  switch (d.level) {
    case "plannedLate":
      return "bg-red-50 text-red-700";
    case "planned":
      return "bg-brand-50 text-brand-800";
    case "onTime":
      return "text-brand-700";
    case "deliveredLate":
      return "text-red-700";
    case "none":
      return "text-slate-400";
    default:
      return "text-slate-500";
  }
}

/** Yellow row and edge for orders with 3 days or less to go. */
export const SOON_ROW = "bg-signal-100/60 hover:bg-signal-100";
export const SOON_EDGE = "shadow-[inset_4px_0_0_0_#ffc629]";

/** Monday of the week a day falls in (YYYY-MM-DD). Weeks run Monday to Sunday. */
export function weekStartOf(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const back = (t.getUTCDay() + 6) % 7; // Mon = 0 … Sun = 6
  t.setUTCDate(t.getUTCDate() - back);
  return t.toISOString().slice(0, 10);
}

/** Add days to a YYYY-MM-DD. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

const short = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
};

/**
 * Which week group an order sits in on the Dispatch list.
 * "This week" is the running week (Monday to Sunday), then "Next week", then "Week of …".
 */
export function weekGroup(dueKey: string | null, today: string = localDateKey()): { key: string; title: string; range: string } {
  if (!dueKey) return { key: "none", title: "No delivery date", range: "" };
  const thisWeek = weekStartOf(today);
  const start = weekStartOf(dueKey);
  const range = `${short(start)} – ${short(addDays(start, 6))}`;
  if (start < thisWeek) return { key: "before", title: "Before this week", range: "Date already passed" };
  if (start === thisWeek) return { key: start, title: "This week", range };
  if (start === addDays(thisWeek, 7)) return { key: start, title: "Next week", range };
  return { key: start, title: `Week of ${short(start)}`, range };
}

/**
 * Read a delivery date from a spreadsheet cell. UK order for numbers (day/month/year).
 * Accepts 2026-12-23, 23/12/2026, 23-12-26, 23.12.2026, 23 Dec 2026, Excel day numbers.
 * Returns YYYY-MM-DD, or null if it can't be read.
 */
export function parseDateCell(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const ok = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    if (y < 2000 || y > 2100) return null;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(s);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T].*)?$/.exec(s);
  if (m) return ok(+m[3], +m[2], +m[1]);
  // Excel stores dates as days since 30 Dec 1899
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Math.floor(parseFloat(s));
    if (n > 36000 && n < 73000) {
      const t = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
      return ok(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
    }
  }
  // "23 Dec 2026", "December 23, 2026", "Wed 23 December 2026"
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const words = s.toLowerCase().replace(/,/g, " ").replace(/(\d)(st|nd|rd|th)\b/g, "$1").split(/\s+/);
  const month = words.findIndex((w) => months.includes(w.slice(0, 3)) && /^[a-z]+$/.test(w));
  const nums = words.filter((w) => /^\d+$/.test(w)).map(Number);
  if (month >= 0 && nums.length === 2) {
    const mo = months.indexOf(words[month].slice(0, 3)) + 1;
    const [a, b] = nums;
    return a > 31 ? ok(a, mo, b) : ok(b, mo, a);
  }
  return null;
}
