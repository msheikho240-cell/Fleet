"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { formatMoney } from "@/lib/tracking";
import { formatDuration, kmToMiles } from "@/lib/route-math";
import { isLive, timeAgo } from "@/lib/dates";
import { api, btnPrimary, ICON, Icon, PageHeader, PageLoader, Stars } from "@/components/ui/kit";
import type { DailyPoint } from "@/components/charts/DailyBars";
import DueStrip, { type DueCounts } from "@/components/dispatch/DueStrip";

const DailyBars = dynamic(() => import("@/components/charts/DailyBars"), { ssr: false });
const RevenueArea = dynamic(() => import("@/components/charts/RevenueArea"), { ssr: false });

interface Stats {
  days: number;
  today: { delivered: number; failed: number; revenue: number; stops: number; routes: number; onTheRoad: number; pending: number };
  period: {
    delivered: number;
    failed: number;
    successRate: number | null;
    revenue: number;
    goodsRevenue: number;
    servicesRevenue: number;
    avgOrderValue: number | null;
    rating: number | null;
    ratingCount: number;
  };
  series: DailyPoint[];
  drivers: { id: string; name: string; delivered: number; failed: number; successRate: number | null; rating: number | null; ratingCount: number; revenue: number }[];
  services: { name: string; count: number; revenue: number }[];
  failureReasons: { reason: string; count: number }[];
  todayRoutes: {
    id: string;
    name: string;
    driver: string;
    driverLastSeen: string | null;
    vehicle: string | null;
    total: number;
    delivered: number;
    failed: number;
    startedAt: string | null;
    completedAt: string | null;
    distanceKm: number | null;
    estimatedMinutes: number | null;
  }[];
  recentFeedback: { trackingNumber: string; customerName: string; rating: number; feedback: string | null; feedbackAt: string | null; driver: { name: string } | null }[];
}

const RANGES = [7, 30, 90];

/** Faint road lines behind the "today" panel — the product's visual signature. */
function RouteMotif() {
  return (
    <svg className="absolute inset-0 w-full h-full opacity-[0.12] pointer-events-none" preserveAspectRatio="none" viewBox="0 0 800 120" aria-hidden="true">
      <path d="M0 90 C 120 90, 160 30, 300 40 S 520 100, 640 60 S 760 20, 800 30" fill="none" stroke="#ffc629" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
      <path d="M0 110 C 200 100, 260 70, 420 80 S 700 110, 800 90" fill="none" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

function Tile({ label, value, sub, icon, tone }: { label: string; value: string; sub?: React.ReactNode; icon: string; tone: string }) {
  return (
    <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-card">
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tone}`}>
          <Icon d={icon} className="w-5 h-5" strokeWidth={2} />
        </div>
      </div>
      <p className="text-3xl font-bold text-slate-900 tabular-nums">{value}</p>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </div>
  );
}

function RankedBars({ rows, value, format }: { rows: { key: string; label: string; n: number; extra?: string }[]; value?: string; format: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="space-y-3" aria-label={value}>
      {rows.map((r) => (
        <li key={r.key} className="group">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-slate-700 truncate pr-2">{r.label}</span>
            <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {format(r.n)}
              {r.extra && <span className="text-slate-400 font-normal"> · {r.extra}</span>}
            </span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-brand-500 group-hover:bg-brand-600 transition-colors" style={{ width: `${(r.n / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function OverviewPage() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [dueCounts, setDueCounts] = useState<DueCounts | null>(null);

  useEffect(() => {
    api<{ dueCounts?: DueCounts }>("/api/orders?limit=1")
      .then((d) => d.dueCounts && setDueCounts(d.dueCounts))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setError("");
    api<Stats>(`/api/stats?days=${days}`)
      .then(setStats)
      .catch((e) => setError(e.message));
  }, [days]);

  if (error) return <div className="p-8 text-red-600">{error}</div>;
  if (!stats) return <PageLoader />;

  const t = stats.today;
  const p = stats.period;
  const empty = p.delivered + p.failed === 0 && t.stops === 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Overview"
        subtitle={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={
          <div className="flex bg-white border border-slate-200 rounded-lg p-1 shadow-card">
            {RANGES.map((r) => (
              <button
                key={r}
                onClick={() => setDays(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${days === r ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                {r} days
              </button>
            ))}
          </div>
        }
      />

      {/* Today strip */}
      <div className="bg-ink rounded-xl p-5 sm:p-6 mb-6 text-white relative overflow-hidden">
        <RouteMotif />
        <div className="relative grid grid-cols-2 sm:grid-cols-5 gap-4">
          {[
            { label: "Stops today", value: t.stops },
            { label: "Delivered", value: t.delivered },
            { label: "On the road", value: t.onTheRoad },
            { label: "Failed", value: t.failed },
            { label: "Waiting to plan", value: t.pending },
          ].map((s) => (
            <div key={s.label}>
              <p className={`text-3xl sm:text-4xl font-extrabold tabular font-wide ${s.label === "On the road" ? "text-signal-400" : ""}`}>{s.value}</p>
              <p className="text-sm text-slate-300">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {dueCounts && <DueStrip counts={dueCounts} />}

      {empty && (
        <div className="bg-white border border-dashed border-brand-200 rounded-xl p-6 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-slate-900">Welcome! Let&apos;s get your first deliveries out.</p>
            <p className="text-sm text-slate-500">Add a driver, create or import orders, then plan a route — charts fill in as you deliver.</p>
          </div>
          <Link href="/admin/dispatch" className={btnPrimary}>
            Go to Dispatch <Icon d={ICON.arrowRight} className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* KPI tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <Tile label={`Delivered · ${days}d`} value={p.delivered.toLocaleString("en-GB")} sub={`${p.failed} failed`} icon={ICON.check} tone="bg-brand-50 text-brand-700" />
        <Tile
          label="Success rate"
          value={p.successRate == null ? "—" : `${(p.successRate * 100).toFixed(1)}%`}
          sub="first-time delivery"
          icon={ICON.bolt}
          tone="bg-brand-50 text-brand-600"
        />
        <Tile
          label={`Revenue · ${days}d`}
          value={formatMoney(p.revenue).replace(/\.00$/, "")}
          sub={<>Services {formatMoney(p.servicesRevenue)} · avg {formatMoney(p.avgOrderValue)}</>}
          icon={ICON.cash}
          tone="bg-violet-50 text-violet-600"
        />
        <Tile
          label="Customer rating"
          value={p.rating == null ? "—" : p.rating.toFixed(1)}
          sub={p.rating == null ? "no ratings yet" : <span className="flex items-center gap-1.5"><Stars value={p.rating} size="w-3.5 h-3.5" /> {p.ratingCount} reviews</span>}
          icon={ICON.star}
          tone="bg-amber-50 text-amber-600"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
          <h2 className="font-bold text-slate-900 mb-4">Deliveries per day</h2>
          <DailyBars data={stats.series} />
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-900">Today&apos;s routes</h2>
            <Link href="/admin/live" className="text-xs font-semibold text-brand-600 hover:underline">
              Live map →
            </Link>
          </div>
          {stats.todayRoutes.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No routes planned for today.</p>
          ) : (
            <ul className="space-y-4">
              {stats.todayRoutes.map((r) => {
                const done = r.delivered + r.failed;
                const pct = r.total ? Math.round((done / r.total) * 100) : 0;
                const live = isLive(r.driverLastSeen);
                return (
                  <li key={r.id}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{r.driver}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {r.name}
                          {r.vehicle ? ` · ${r.vehicle}` : ""}
                          {r.distanceKm ? ` · ${kmToMiles(r.distanceKm).toFixed(0)} mi` : ""}
                          {r.estimatedMinutes ? ` · ${formatDuration(r.estimatedMinutes)}` : ""}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0 pl-2">
                        <p className="font-bold text-slate-900 tabular-nums">
                          {done}/{r.total}
                        </p>
                        <p className={`text-[11px] font-medium ${r.completedAt ? "text-brand-700" : live ? "text-brand-700" : "text-slate-400"}`}>
                          {r.completedAt ? "Finished" : live ? "● Live" : r.startedAt ? `seen ${timeAgo(r.driverLastSeen)}` : "Not started"}
                        </p>
                      </div>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden flex gap-[2px]">
                      <div className="h-full bg-brand-600 rounded-l-full" style={{ width: `${(r.delivered / Math.max(1, r.total)) * 100}%` }} />
                      {r.failed > 0 && <div className="h-full bg-red-500" style={{ width: `${(r.failed / Math.max(1, r.total)) * 100}%` }} />}
                    </div>
                    <span className="sr-only">{pct}% complete</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-slate-900">Revenue per day</h2>
          <p className="text-sm text-slate-500">
            Goods {formatMoney(p.goodsRevenue)} · Services {formatMoney(p.servicesRevenue)}
          </p>
        </div>
        <RevenueArea data={stats.series} />
      </section>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
          <h2 className="font-bold text-slate-900 p-5 sm:p-6 pb-3">Driver leaderboard</h2>
          {stats.drivers.length === 0 ? (
            <p className="text-sm text-slate-400 px-6 pb-8">No drivers yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead>
                  <tr className="text-xs text-slate-500 border-y border-slate-100 bg-slate-50/60">
                    <th className="text-left font-semibold px-5 py-2.5">Driver</th>
                    <th className="text-left font-semibold px-3 py-2.5 w-1/3">Delivered</th>
                    <th className="text-right font-semibold px-3 py-2.5">Success</th>
                    <th className="text-right font-semibold px-3 py-2.5">Rating</th>
                    <th className="text-right font-semibold px-5 py-2.5">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.drivers.map((d, i) => {
                    const max = Math.max(1, ...stats.drivers.map((x) => x.delivered));
                    return (
                      <tr key={d.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${i === 0 && d.delivered ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
                              {i + 1}
                            </span>
                            <span className="font-medium text-slate-800">{d.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-brand-500 rounded-full" style={{ width: `${(d.delivered / max) * 100}%` }} />
                            </div>
                            <span className="tabular-nums font-semibold text-slate-800 w-8 text-right">{d.delivered}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-slate-700">{d.successRate == null ? "—" : `${Math.round(d.successRate * 100)}%`}</td>
                        <td className="px-3 py-3 text-right text-slate-700">{d.rating == null ? "—" : `★ ${d.rating.toFixed(1)}`}</td>
                        <td className="px-5 py-3 text-right tabular-nums font-medium text-slate-800">{formatMoney(d.revenue)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
            <h2 className="font-bold text-slate-900 mb-4">Services sold</h2>
            {stats.services.length === 0 ? (
              <p className="text-sm text-slate-400">No services on delivered orders yet.</p>
            ) : (
              <RankedBars
                value="Service revenue"
                rows={stats.services.map((s) => ({ key: s.name, label: s.name, n: s.revenue, extra: `${s.count}×` }))}
                format={(n) => formatMoney(n)}
              />
            )}
          </section>

          {stats.failureReasons.length > 0 && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
              <h2 className="font-bold text-slate-900 mb-4">Why deliveries failed</h2>
              <RankedBars value="Failure reasons" rows={stats.failureReasons.map((r) => ({ key: r.reason, label: r.reason, n: r.count }))} format={(n) => String(n)} />
            </section>
          )}

          {stats.recentFeedback.length > 0 && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
              <h2 className="font-bold text-slate-900 mb-4">Latest reviews</h2>
              <ul className="space-y-4">
                {stats.recentFeedback.map((f) => (
                  <li key={f.trackingNumber} className="text-sm">
                    <div className="flex items-center justify-between">
                      <Stars value={f.rating} size="w-3.5 h-3.5" />
                      <span className="text-[11px] text-slate-400">{f.feedbackAt ? timeAgo(f.feedbackAt) : ""}</span>
                    </div>
                    {f.feedback && <p className="text-slate-700 mt-1">&ldquo;{f.feedback}&rdquo;</p>}
                    <p className="text-xs text-slate-400 mt-0.5">
                      {f.customerName}
                      {f.driver ? ` · driver ${f.driver.name.split(" ")[0]}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
