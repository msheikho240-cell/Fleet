"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatLimit } from "@/lib/plans";
import { timeAgo } from "@/lib/dates";
import { api, btnPrimary, EmptyState, ICON, Icon, PageHeader, PageLoader } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import CompanyPanel, { type CompanyRow } from "@/components/platform/CompanyPanel";
import AddCompanyModal from "@/components/platform/AddCompanyModal";

type Row = CompanyRow;

interface Data {
  companies: Row[];
  totals: { companies: number; paying: number; trialing: number; inactive: number; mrr: number; arr: number; ordersThisMonth: number; totalOrders: number; drivers: number };
}

const STATUS_PILL: Record<string, string> = {
  ACTIVE: "bg-brand-50 text-brand-800",
  TRIALING: "bg-brand-50 text-brand-700",
  PAST_DUE: "bg-amber-50 text-amber-800",
  CANCELED: "bg-slate-100 text-slate-600",
  SUSPENDED: "bg-red-50 text-red-700",
};

const FILTERS = ["All", "Paying", "Trial", "Needs attention", "Paused or closed"];

export default function PlatformPage() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Row | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    api<Data>("/api/platform/companies")
      .then(setData)
      .catch((e) => toast(e.message, "error"));
  }, []);
  useEffect(load, [load]);
  // Keep the open panel in step with the latest data (and close it if the company was deleted)
  useEffect(() => {
    if (!data) return;
    setEdit((e) => (e ? data.companies.find((c) => c.id === e.id) || null : e));
  }, [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.companies.filter((c) => {
      if (q && !`${c.name} ${c.email} ${c.contact?.email} ${c.contact?.name}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (filter === "Paying") return c.paying;
      if (filter === "Trial") return c.status === "TRIALING";
      if (filter === "Needs attention") return !c.locked && (!c.active || c.status === "PAST_DUE" || !!c.message || (c.trialDaysLeft != null && c.trialDaysLeft <= 3));
      if (filter === "Paused or closed") return c.locked;
      return true;
    });
  }, [data, filter, q]);

  if (!data) return <PageLoader />;
  const t = data.totals;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Platform"
        subtitle="Only you see this page. Each company sees only its own data."
        actions={
          <button onClick={() => setAdding(true)} className={btnPrimary}>
            <Icon d={ICON.plus} className="w-4 h-4" /> Add company
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {[
          { label: "Monthly revenue (MRR)", value: `£${t.mrr.toLocaleString("en-GB")}`, sub: `£${t.arr.toLocaleString("en-GB")} a year`, icon: ICON.cash, tone: "bg-brand-50 text-brand-700" },
          { label: "Paying companies", value: t.paying, sub: `${t.companies} total`, icon: ICON.building, tone: "bg-brand-50 text-brand-600" },
          { label: "On free trial", value: t.trialing, sub: `${t.inactive} inactive`, icon: ICON.clock, tone: "bg-amber-50 text-amber-600" },
          { label: "Orders this month", value: t.ordersThisMonth.toLocaleString("en-GB"), sub: `${t.drivers} active drivers`, icon: ICON.truck, tone: "bg-violet-50 text-violet-600" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl p-5 border border-slate-100 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-slate-500">{s.label}</p>
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${s.tone}`}>
                <Icon d={s.icon} className="w-5 h-5" strokeWidth={2} />
              </div>
            </div>
            <p className="text-3xl font-bold text-slate-900 tabular-nums">{s.value}</p>
            <p className="text-xs text-slate-500 mt-1">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative sm:w-72">
          <Icon d={ICON.search} className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search company or contact"
            className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm shadow-card focus:ring-2 focus:ring-brand-500 outline-none"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${filter === f ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={ICON.building} title="No companies here" text="Add a company yourself, or they can start a trial at /signup." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  {["Company", "Plan", "Drivers", "Orders (month)", "Last order", "Joined", ""].map((h) => (
                    <th key={h} className="p-4 text-left font-semibold text-slate-500 text-xs">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const orderPct = c.usage.orderLimit ? c.usage.ordersThisMonth / c.usage.orderLimit : 0;
                  return (
                    <tr key={c.id} onClick={() => setEdit(c)} className={`border-b border-slate-100 last:border-0 hover:bg-slate-50/60 cursor-pointer ${c.locked ? "opacity-60" : ""}`}>
                      <td className="p-4">
                        <p className="font-semibold text-slate-900">
                          {c.name} {c.isOwnCompany && <span className="text-[10px] font-bold text-brand-600 ml-1">YOU</span>}
                        </p>
                        <p className="text-xs text-slate-500">
                          {c.contact ? `${c.contact.name} · ${c.contact.email}` : c.email}
                          {c.contact?.phone ? ` · ${c.contact.phone}` : ""}
                        </p>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-800">{c.planName}</span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${c.closedAt ? STATUS_PILL.CANCELED : STATUS_PILL[c.status] || ""}`}>
                            {c.closedAt
                              ? "closed"
                              : c.status === "SUSPENDED"
                                ? "paused"
                                : c.status === "TRIALING" && c.trialDaysLeft != null
                                  ? c.trialDaysLeft > 0
                                    ? `${c.trialDaysLeft}d left`
                                    : "trial over"
                                  : c.active
                                    ? c.status.replace("_", " ").toLowerCase()
                                    : "not active"}
                          </span>
                        </div>
                        {c.paying && <p className="text-xs text-brand-800 font-semibold">£{c.price}/mo{c.hasStripe ? " · Stripe" : ""}</p>}
                        {c.message && !c.locked && <p className="text-[11px] text-amber-700 max-w-[220px]">{c.message}</p>}
                      </td>
                      <td className="p-4 tabular-nums text-slate-700">
                        {c.usage.drivers} <span className="text-slate-400">/ {formatLimit(c.usage.driverLimit)}</span>
                      </td>
                      <td className="p-4">
                        <p className={`tabular-nums font-medium ${orderPct > 0.9 ? "text-red-600" : "text-slate-700"}`}>
                          {c.usage.ordersThisMonth.toLocaleString("en-GB")} <span className="text-slate-400 font-normal">/ {formatLimit(c.usage.orderLimit)}</span>
                        </p>
                        <p className="text-xs text-slate-400">{c.usage.ordersThisWeek} this week</p>
                      </td>
                      <td className="p-4 text-xs text-slate-500">{c.lastOrderAt ? timeAgo(c.lastOrderAt) : "—"}</td>
                      <td className="p-4 text-xs text-slate-500">{new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" })}</td>
                      <td className="p-4 text-right">
                        <button onClick={() => setEdit(c)} className="text-xs font-semibold text-brand-600 hover:text-brand-800">
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {edit && (
        <CompanyPanel
          row={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            load();
          }}
        />
      )}
      {adding && <AddCompanyModal onClose={() => setAdding(false)} onCreated={load} />}
    </div>
  );
}
