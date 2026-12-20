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
] as const;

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
};

export const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string; hex: string }> = {
  PENDING: { bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400", hex: "#94a3b8" },
  ASSIGNED: { bg: "bg-blue-50", text: "text-blue-700", dot: "bg-blue-500", hex: "#3b82f6" },
  IN_TRANSIT: { bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500", hex: "#f59e0b" },
  OUT_FOR_DELIVERY: { bg: "bg-orange-50", text: "text-orange-700", dot: "bg-orange-500", hex: "#f97316" },
  DELIVERED: { bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500", hex: "#10b981" },
  FAILED: { bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500", hex: "#ef4444" },
};

export function statusStyle(status: string) {
  return STATUS_STYLES[status] || STATUS_STYLES.PENDING;
}

export const AVAILABLE_SERVICES = [
  "Fitting",
  "Assembly",
  "Removal of Old Item",
  "Unpacking",
  "Room of Choice Delivery",
];

export const FAILURE_REASONS = [
  "No answer",
  "Wrong address",
  "Refused by customer",
  "Access issue",
  "Item damaged",
  "Customer asked to rebook",
];

export function formatMoney(n: number | null | undefined): string {
  if (n == null) return "—";
  return `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function trackingUrl(trackingNumber: string, postcode: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
  return `${base}/track?tracking=${encodeURIComponent(trackingNumber)}&postcode=${encodeURIComponent(postcode)}`;
}

/** Turn "Fitting:30;Assembly:20" (CSV services column) into service rows. */
export function parseServicesCell(cell: string | undefined | null): { name: string; price: number }[] {
  if (!cell) return [];
  return cell
    .split(/[;|]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, price] = part.split(":").map((x) => x.trim());
      return { name, price: parseFloat((price || "0").replace(/[£,]/g, "")) || 0 };
    })
    .filter((s) => s.name);
}
