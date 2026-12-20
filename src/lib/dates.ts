/** Date helpers that are safe in the browser and on the server. */

/** "2026-12-20" is read as that day in local time (not UTC midnight). Other strings go through Date. */
export function parseLocalDate(s: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return new Date(s);
}

/** A date as YYYY-MM-DD in local time — use this in the browser when calling the API. */
export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Start and end of a calendar day in local time. */
export function dayRange(date: Date | string = new Date()) {
  const d = typeof date === "string" ? parseLocalDate(date) : new Date(date.getTime());
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

/** A driver's location is "live" if it was updated in the last 15 minutes. */
export const LIVE_LOCATION_MS = 15 * 60 * 1000;

export function isLive(at: Date | string | null | undefined): boolean {
  if (!at) return false;
  return Date.now() - new Date(at).getTime() < LIVE_LOCATION_MS;
}

export function timeAgo(at: Date | string | null | undefined): string {
  if (!at) return "never";
  const s = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function formatTime(d: Date | string): string {
  return new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
