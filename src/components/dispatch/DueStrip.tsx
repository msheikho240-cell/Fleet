"use client";

import Link from "next/link";
import { ICON, Icon } from "@/components/ui/kit";

export type DueCounts = { soon: number; soonUnplanned: number; late: number; noDate: number };
export type DueFilter = "" | "soon" | "soonunplanned" | "late" | "nodate";

export const DUE_FILTERS: DueFilter[] = ["soon", "soonunplanned", "late", "nodate"];

const ITEMS: { key: Exclude<DueFilter, "">; n: (c: DueCounts) => number; label: (n: number) => string; hint: string }[] = [
  { key: "soon", n: (c) => c.soon, label: (n) => `${n} due in 3 days`, hint: "Not delivered, and 3 days or less to the delivery date" },
  { key: "soonunplanned", n: (c) => c.soonUnplanned, label: (n) => `${n} not on a route yet`, hint: "Due in 3 days or less, and not planned on a route" },
  { key: "late", n: (c) => c.late, label: (n) => `${n} date passed`, hint: "The delivery date has passed and it isn't delivered" },
  { key: "nodate", n: (c) => c.noDate, label: (n) => `${n} with no date`, hint: "Waiting to plan, with no delivery date set" },
];

/**
 * Orders with 3 days or less to their delivery date.
 * On Dispatch the chips filter the list; elsewhere they link to Dispatch.
 */
export default function DueStrip({
  counts,
  active = "",
  onPick,
}: {
  counts: DueCounts;
  active?: DueFilter;
  /** Leave out to make the chips links to the Dispatch page. */
  onPick?: (f: DueFilter) => void;
}) {
  const shown = ITEMS.filter((i) => i.n(counts) > 0);
  const any = counts.soon > 0;

  const chip = (key: DueFilter, children: React.ReactNode, hint: string) => {
    const on = active === key;
    const cls = `inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap border transition-colors ${
      on ? "bg-ink border-ink text-white" : "bg-white border-slate-200 text-slate-800 hover:border-slate-400"
    }`;
    return onPick ? (
      <button key={key} type="button" title={hint} aria-pressed={on} onClick={() => onPick(on ? "" : key)} className={cls}>
        {children}
      </button>
    ) : (
      <Link key={key} href={`/admin/dispatch?due=${key}`} title={hint} className={cls}>
        {children}
      </Link>
    );
  };

  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 mb-4 ${
        any ? "bg-signal-100/60 border-signal-300 shadow-[inset_4px_0_0_0_#ffc629]" : "bg-white border-slate-200"
      }`}
      role="region"
      aria-label="Delivery dates"
    >
      <div className="flex items-center gap-2 mr-1">
        <Icon d={any ? ICON.clock : ICON.check} className={`w-5 h-5 ${any ? "text-signal-700" : "text-brand-600"}`} strokeWidth={2} />
        <p className="text-sm font-bold text-ink">{any ? "Coming up in the next 3 days" : "Nothing due in the next 3 days"}</p>
      </div>
      {shown.map((i) => chip(i.key, i.label(i.n(counts)), i.hint))}
      {active && onPick && (
        <button type="button" onClick={() => onPick("")} className="ml-auto text-sm font-semibold text-slate-600 hover:text-ink">
          Show all orders
        </button>
      )}
    </div>
  );
}
