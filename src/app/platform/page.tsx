"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatLimit } from "@/lib/plans";
import { timeAgo } from "@/lib/dates";
import { api, btnSecondary, EmptyState, ICON, Icon, Modal, PageHeader, PageLoader } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

interface Row {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  plan: string;
  planName: string;
  price: number;
  status: string;
  active: boolean;
  trialDaysLeft: number | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  hasStripe: boolean;
  isOwnCompany: boolean;
  paying: boolean;
  contact: { name: string; email: string; phone: string | null } | null;
  usage: { drivers: number; driverLimit: number | null; ordersThisMonth: number; orderLimit: number | null; ordersThisWeek: number };
  lastOrderAt: string | null;
  createdAt: string;
}

interface Data {
  companies: Row[];
  totals: { companies: number; paying: number; trialing: number; inactive: number; mrr: number; arr: number; ordersThisMonth: number; totalOrders: number; drivers: number };
}

const STATUS_PILL: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  TRIALING: "bg-brand-50 text-brand-700",
  PAST_DUE: "bg-amber-50 text-amber-800",
  CANCELED: "bg-slate-100 text-slate-600",
  SUSPENDED: "bg-red-50 text-red-700",
};

const FILTERS = ["All", "Paying", "Trial", "Needs attention"];

export default function PlatformPage() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Row | null>(null);

  const load = useCallback(() => {
    api<Data>("/api/platform/companies")
      .then(setData)
      .catch((e) => toast(e.message, "error"));
  }, []);
  useEffect(load, [load]);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.companies.filter((c) => {
      if (q && !`${c.name} ${c.email} ${c.contact?.email} ${c.contact?.name}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (filter === "Paying") return c.paying;
      if (filter === "Trial") return c.status === "TRIALING";
      if (filter === "Needs attention") return !c.active || c.status === "PAST_DUE" || (c.trialDaysLeft != null && c.trialDaysLeft <= 3);
      return true;
    });
  }, [data, filter, q]);

  if (!data) return <PageLoader />;
  const t = data.totals;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader title="Platform" subtitle="Every company using the app, their plan and usage" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {[
          { label: "Monthly revenue (MRR)", value: `£${t.mrr.toLocaleString("en-GB")}`, sub: `£${t.arr.toLocaleString("en-GB")} a year`, icon: ICON.cash, tone: "bg-emerald-50 text-emerald-600" },
          { label: "Paying companies", value: t.paying, sub: `${t.companies} total`, icon: ICON.building, tone: "bg-brand-50 text-brand-600" },
          { label: "On free trial", value: t.trialing, sub: `${t.inactive} inactive`, icon: ICON.clock, tone: "bg-amber-50 text-amber-600" },
          { label: "Orders this month", value: t.ordersThisMonth.toLocaleString("en-GB"), sub: `${t.drivers} active drivers`, icon: ICON.truck, tone: "bg-violet-50 text-violet-600" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-slate-500">{s.label}</p>
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${s.tone}`}>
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
            className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm shadow-card focus:ring-2 focus:ring-brand-500 outline-none"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${filter === f ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={ICON.building} title="No companies here" text="Companies appear when they sign up at /signup." />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  {["Company", "Plan", "Drivers", "Orders (month)", "Last order", "Joined", ""].map((h) => (
                    <th key={h} className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const orderPct = c.usage.orderLimit ? c.usage.ordersThisMonth / c.usage.orderLimit : 0;
                  return (
                    <tr key={c.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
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
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${STATUS_PILL[c.status] || ""}`}>
                            {c.status === "TRIALING" && c.trialDaysLeft != null ? (c.trialDaysLeft > 0 ? `${c.trialDaysLeft}d left` : "Trial over") : c.status.replace("_", " ").toLowerCase()}
                          </span>
                        </div>
                        {c.paying && <p className="text-xs text-emerald-700 font-semibold">£{c.price}/mo{c.hasStripe ? " · Stripe" : ""}</p>}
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

      {edit && <ManageModal row={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}

function ManageModal({ row, onClose, onSaved }: { row: Row; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);

  const patch = async (json: Record<string, unknown>, msg: string) => {
    setBusy(true);
    try {
      await api(`/api/platform/companies/${row.id}`, { method: "PATCH", json });
      toast(msg);
      onSaved();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={row.name} subtitle={`${row.planName} · ${row.status.toLowerCase()}`} icon={ICON.building} onClose={onClose}>
      <div className="space-y-5">
        {row.hasStripe && (
          <p className="text-xs bg-amber-50 border border-amber-100 text-amber-900 rounded-lg px-3 py-2">
            This company pays through Stripe. Changes here are overwritten the next time Stripe reports a payment — change their subscription in Stripe instead.
          </p>
        )}
        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Set plan (marks it active)</p>
          <div className="grid grid-cols-3 gap-2">
            {["STARTER", "PRO", "BUSINESS"].map((p) => (
              <button key={p} disabled={busy} onClick={() => patch({ plan: p, status: "ACTIVE" }, `${row.name} is now on ${p.toLowerCase()}`)} className={`${btnSecondary} ${row.plan === p && row.status === "ACTIVE" ? "!border-brand-400 !text-brand-700" : ""}`}>
                {p.charAt(0) + p.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Free trial</p>
          <div className="grid grid-cols-3 gap-2">
            {[7, 14, 30].map((d) => (
              <button key={d} disabled={busy} onClick={() => patch({ extendTrialDays: d }, `Trial extended by ${d} days`)} className={btnSecondary}>
                +{d} days
              </button>
            ))}
          </div>
        </div>
        {!row.isOwnCompany && (
          <div className="pt-4 border-t border-slate-100">
            {row.status === "SUSPENDED" ? (
              <button disabled={busy} onClick={() => patch({ status: "ACTIVE" }, "Account restored")} className={`${btnSecondary} w-full`}>
                Restore access
              </button>
            ) : (
              <button disabled={busy} onClick={() => patch({ status: "SUSPENDED" }, "Account paused — they can't sign in")} className="w-full px-4 py-2.5 rounded-xl text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50">
                Pause account (block sign-in)
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
