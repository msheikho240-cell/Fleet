/**
 * Generate a tracking number with the company's prefix.
 * Format: DXP-XXXXXXXX (2–5 letter prefix, 8 random digits)
 */
export function generateTrackingNumber(prefix = "DXP"): string {
  const digits = Math.floor(10000000 + Math.random() * 90000000).toString();
  return `${prefix}-${digits}`;
}

/**
 * Validate tracking number format.
 */
export function isValidTrackingNumber(tn: string): boolean {
  return /^[A-Z]{2,5}-\d{8}$/.test(tn);
}

export function isValidPrefix(p: string): boolean {
  return /^[A-Z]{2,5}$/.test(p);
}

/** "DXP, fh" -> ["DXP","FH"] */
export function parsePrefixes(s: string | null | undefined): string[] {
  const list = (s || "")
    .split(/[,\s]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(isValidPrefix);
  return list.length ? Array.from(new Set(list)) : ["DXP"];
}

export const ORDER_STATUSES = [
  "PENDING",
  "ASSIGNED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
  "CANCELLED",
] as const;

/** Stops that are finished for the day: nothing more for the driver to do. */
export const DONE_STATUSES = ["DELIVERED", "FAILED", "CANCELLED"];
export const isDone = (status: string) => DONE_STATUSES.includes(status);

/**
 * Status labels for display.
 */
export const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  ASSIGNED: "Assigned",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

export const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string; hex: string }> = {
  PENDING: { bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400", hex: "#94a3b8" },
  ASSIGNED: { bg: "bg-blue-50", text: "text-blue-700", dot: "bg-blue-500", hex: "#2563eb" },
  IN_TRANSIT: { bg: "bg-sky-50", text: "text-sky-800", dot: "bg-sky-500", hex: "#0284c7" },
  OUT_FOR_DELIVERY: { bg: "bg-signal-100", text: "text-signal-700", dot: "bg-signal-500", hex: "#f5b400" },
  DELIVERED: { bg: "bg-brand-50", text: "text-brand-800", dot: "bg-brand-600", hex: "#0b7a5c" },
  FAILED: { bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500", hex: "#dc2626" },
  CANCELLED: { bg: "bg-slate-100", text: "text-slate-500", dot: "bg-slate-500", hex: "#64748b" },
};

export function statusStyle(status: string) {
  return STATUS_STYLES[status] || STATUS_STYLES.PENDING;
}

export const AVAILABLE_SERVICES = [
  "Assembly / Fitting",
  "Removal of Old Item",
  "Unpacking",
  "Room of Choice Delivery",
];

/** "Fitting", "assembly", "Fitting & Assembly"… are one job: "Assembly / Fitting". */
export function normaliseServiceName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (/^(assembly|fitting|assembly ?[/&+]? ?(and )?fitting|fitting ?[/&+]? ?(and )?assembly)$/i.test(n)) return "Assembly / Fitting";
  return n;
}

/**
 * What the driver collects at the door: the item's selling price plus every service fee.
 * 0 or nothing = already paid.
 */
export function collectAmount(sellingPrice: number | null | undefined, services: { price: number | null | undefined }[] = []): number | null {
  const total = (sellingPrice || 0) + services.reduce((s, x) => s + (x.price || 0), 0);
  return total > 0.004 ? Math.round(total * 100) / 100 : null;
}

/** The lines that make up the amount to collect, for drivers and the manifest. */
export function collectBreakdown(o: { sellingPrice?: number | null; services?: { name: string; price: number }[] }): { label: string; amount: number }[] {
  const lines: { label: string; amount: number }[] = [];
  if (o.sellingPrice && o.sellingPrice > 0) lines.push({ label: "Item", amount: o.sellingPrice });
  for (const s of o.services || []) if (s.price > 0) lines.push({ label: s.name, amount: s.price });
  return lines;
}

/** How the driver took payment at the door. */
export const PAYMENT_METHODS = [
  { id: "CASH", label: "Cash" },
  { id: "CARD", label: "Card" },
  { id: "BANK_TRANSFER", label: "Bank transfer" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["id"];
export const paymentMethodLabel = (m: string | null | undefined) =>
  PAYMENT_METHODS.find((p) => p.id === m)?.label || m || "";

/** Money still to take at the door (0 when nothing is due or it has been collected). */
export function dueAtDoor(o: { amountToCollect?: number | null; paymentCollectedAt?: string | Date | null }): number {
  return o.amountToCollect && o.amountToCollect > 0 && !o.paymentCollectedAt ? o.amountToCollect : 0;
}

/** What happens to a stop the driver couldn't deliver. */
export type AttemptOutcome = "RETRY_TODAY" | "RESCHEDULE" | "RETURN" | "CANCEL";

export const ATTEMPT_OUTCOMES: { id: AttemptOutcome; label: string; hint: string }[] = [
  { id: "RETRY_TODAY", label: "Try again later today", hint: "Moves to the end of your route" },
  { id: "RESCHEDULE", label: "Rebook for another day", hint: "Goes back to the office with the new date" },
  { id: "RETURN", label: "Bring back to depot", hint: "Goes back to Pending for the office to plan again" },
  { id: "CANCEL", label: "Cancel the order", hint: "Customer doesn't want it any more" },
];

/**
 * The driver's "Can't deliver" dropdown. `reason` is what the office and the customer see
 * (except "Other", whose text the driver writes and only the office sees).
 */
export const CANT_DELIVER_OPTIONS: {
  reason: string;
  label: string;
  outcomes: AttemptOutcome[];
  defaultOutcome: AttemptOutcome;
}[] = [
  { reason: "Customer not available", label: "Customer not available", outcomes: ["RETRY_TODAY", "RESCHEDULE", "RETURN"], defaultOutcome: "RETRY_TODAY" },
  { reason: "Wrong address", label: "Wrong address", outcomes: ["RETRY_TODAY", "RESCHEDULE", "RETURN"], defaultOutcome: "RETURN" },
  { reason: "Customer asked to rebook", label: "Reschedule (customer wants another day)", outcomes: ["RESCHEDULE"], defaultOutcome: "RESCHEDULE" },
  { reason: "Customer cancelled", label: "Cancel order (customer doesn't want it)", outcomes: ["CANCEL"], defaultOutcome: "CANCEL" },
  { reason: "Other", label: "Other (write your own reason)", outcomes: ["RETRY_TODAY", "RESCHEDULE", "RETURN", "CANCEL"], defaultOutcome: "RETURN" },
];

/** The failure reason a customer or partner may see: a driver's own words ("Other: …") stay internal. */
export function publicFailureReason(reason: string | null): string | null {
  if (!reason || reason.startsWith("Other")) return null;
  return reason;
}

/** "Wed 24 Dec" for a YYYY-MM-DD key or a Date. */
export function formatDay(d: string | Date): string {
  const date = typeof d === "string" ? new Date(`${d.slice(0, 10)}T12:00:00`) : d;
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** The line the customer sees in their tracking timeline for a missed delivery. */
export function attemptCustomerNote(outcome: AttemptOutcome, reason: string, day?: string): string {
  const why = reason && reason !== "Other" ? ` (${reason.toLowerCase()})` : "";
  switch (outcome) {
    case "RETRY_TODAY":
      return `We tried to deliver${why}. We'll try again later today`;
    case "RESCHEDULE":
      return `Delivery rebooked for ${day ? formatDay(day) : "another day"}${why}`;
    case "RETURN":
      return `We couldn't deliver${why}. Your order is going back to our depot and we'll be in touch`;
    case "CANCEL":
      return reason === "Customer cancelled" ? "Order cancelled at your request" : `Order cancelled${why}`;
  }
}

/** Ready-to-send WhatsApp/SMS text for the driver after a missed delivery. */
export function attemptCustomerMessage(outcome: AttemptOutcome, firstName: string, company: string, day?: string): string {
  const hi = `Hi ${firstName}, it's your ${company} driver.`;
  switch (outcome) {
    case "RETRY_TODAY":
      return `${hi} I came by with your order but couldn't deliver it. I'll try again later today. Reply here if there's a better time or a safe place to leave it.`;
    case "RESCHEDULE":
      return `${hi} Sorry I couldn't deliver your order today. It's now booked for ${day ? formatDay(day) : "another day"}. Reply here if that day doesn't suit you.`;
    case "RETURN":
      return `${hi} I came by with your order but couldn't deliver it, so it's going back to our depot. The office will be in touch to arrange a new time.`;
    case "CANCEL":
      return `${hi} As requested, your order has been cancelled and is going back to our depot.`;
  }
}

export function formatMoney(n: number | null | undefined): string {
  if (n == null) return "—";
  return `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function trackingUrl(trackingNumber: string, postcode: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
  return `${base}/track?tracking=${encodeURIComponent(trackingNumber)}&postcode=${encodeURIComponent(postcode)}`;
}

/** Turn "Assembly / Fitting:30;Removal of Old Item:20" (CSV services column) into service rows. */
export function parseServicesCell(cell: string | undefined | null): { name: string; price: number }[] {
  if (!cell) return [];
  return cell
    .split(/[;|]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, price] = part.split(":").map((x) => x.trim());
      return { name: normaliseServiceName(name || ""), price: parseFloat((price || "0").replace(/[£,]/g, "")) || 0 };
    })
    .filter((s) => s.name);
}
