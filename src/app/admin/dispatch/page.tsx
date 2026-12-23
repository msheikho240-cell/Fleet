"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { formatDay, formatMoney, parsePrefixes, STATUS_LABELS, statusStyle } from "@/lib/tracking";
import { downloadCsv } from "@/lib/csv";
import { api, btnPrimary, btnSecondary, EmptyState, ICON, Icon, PageHeader, Spinner, StatusBadge } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import ImportModal from "@/components/dispatch/ImportModal";
import OrderFormModal from "@/components/dispatch/OrderFormModal";
import RoutePlanner from "@/components/dispatch/RoutePlanner";
import AddToRouteModal from "@/components/dispatch/AddToRouteModal";
import OrderDrawer from "@/components/dispatch/OrderDrawer";
import DueStrip, { DUE_FILTERS, type DueCounts, type DueFilter } from "@/components/dispatch/DueStrip";
import { deliveryDue, dueChip, SOON_EDGE, SOON_ROW, weekGroup } from "@/lib/due";
import { localDateKey } from "@/lib/dates";
import type { Driver, EditableOrder, Order, Vehicle } from "@/components/dispatch/types";

// "MISSED" = back in Pending after a failed delivery attempt
const FILTER_LABEL = (s: string) => (s === "OPEN" ? "To deliver" : s === "MISSED" ? "Missed" : s ? STATUS_LABELS[s] : "All");
// History views keep newest first; every other view is arranged by delivery date, week by week
const byWeek = (status: string) => !["DELIVERED", "CANCELLED"].includes(status);
// "OPEN" = still to deliver (everything except delivered and cancelled); the default view
const FILTERS = ["OPEN", "", "PENDING", "MISSED", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED", "CANCELLED"];
const PLANNABLE = ["PENDING", "FAILED"];

export default function DispatchPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [prefixes, setPrefixes] = useState<string[]>(["DXP"]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("OPEN");
  // Delivery-date filter (from the "Plan these first" strip) and sort
  const [dueFilter, setDueFilter] = useState<DueFilter>("");
  const [dueCounts, setDueCounts] = useState<DueCounts | null>(null);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [modal, setModal] = useState<null | "import" | "create" | "route" | "addToRoute">(null);
  const [editing, setEditing] = useState<EditableOrder | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // Links from the Overview page: /admin/dispatch?due=late
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("due") as DueFilter | null;
    if (d && DUE_FILTERS.includes(d)) setDueFilter(d);
    setReady(true);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const fetchOrders = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    const params = new URLSearchParams({ limit: "200" });
    if (statusFilter) params.set("status", statusFilter);
    if (debounced) params.set("q", debounced);
    if (dueFilter) params.set("due", dueFilter);
    if (byWeek(statusFilter)) params.set("sort", "due");
    try {
      const data = await api<{ orders: Order[]; total: number; counts: Record<string, number>; dueCounts?: DueCounts }>(`/api/orders?${params}`);
      setOrders(data.orders);
      setTotal(data.total);
      setCounts(data.counts || {});
      if (data.dueCounts) setDueCounts(data.dueCounts);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not load orders", "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debounced, dueFilter, ready]);

  const pickDue = (f: DueFilter) => {
    setDueFilter(f);
    setSelected([]);
    // Keep the address bar in step so a refresh keeps the filter
    const url = new URL(window.location.href);
    if (f) url.searchParams.set("due", f);
    else url.searchParams.delete("due");
    window.history.replaceState(null, "", url);
  };

  const today = localDateKey();

  // Week headings: This week, Next week, Week of …, No delivery date
  const weeks = useMemo(() => {
    const map = new Map<string, { key: string; title: string; range: string; count: number; unplanned: string[] }>();
    if (!byWeek(statusFilter)) return map;
    const byKey = new Map<string, { key: string; title: string; range: string; count: number; unplanned: string[] }>();
    for (const o of orders) {
      const g = weekGroup(o.scheduledFor ? o.scheduledFor.slice(0, 10) : null, today);
      const entry = byKey.get(g.key) || { ...g, count: 0, unplanned: [] };
      entry.count++;
      if (PLANNABLE.includes(o.status)) entry.unplanned.push(o.id);
      byKey.set(g.key, entry);
      map.set(o.id, entry);
    }
    return map;
  }, [orders, statusFilter, today]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    api<{ drivers: Driver[] }>("/api/drivers").then((d) => setDrivers(d.drivers)).catch(() => {});
    api<{ vehicles: Vehicle[] }>("/api/vehicles").then((d) => setVehicles(d.vehicles)).catch(() => {});
    api<{ company: { trackingPrefixes: string } | null }>("/api/auth/me")
      .then((d) => d.company && setPrefixes(parsePrefixes(d.company.trackingPrefixes)))
      .catch(() => {});
  }, []);

  const selectable = useMemo(() => orders.filter((o) => PLANNABLE.includes(o.status)), [orders]);
  const selectedOrders = orders.filter((o) => selected.includes(o.id));
  const allSelected = selectable.length > 0 && selectable.every((o) => selected.includes(o.id));

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const exportCsv = () => {
    downloadCsv(
      `orders-${new Date().toISOString().slice(0, 10)}.csv`,
      orders.map((o) => ({
        trackingNumber: o.trackingNumber,
        reference: o.externalRef || "",
        status: STATUS_LABELS[o.status] || o.status,
        deliveryDate: o.scheduledFor ? o.scheduledFor.slice(0, 10) : "",
        customerName: o.customerName,
        customerPhone: o.customerPhone || "",
        customerEmail: o.customerEmail || "",
        deliveryAddress: o.deliveryAddress,
        postcode: o.postcode,
        description: o.description || "",
        sellingPrice: o.sellingPrice ?? "",
        amountToCollect: o.amountToCollect ?? "",
        amountCollected: o.amountCollected ?? "",
        paymentMethod: o.paymentMethod || "",
        services: o.services.map((s) => `${s.name}:${s.price}`).join(";"),
        driver: o.driver?.name || "",
        route: o.route?.name || "",
        deliveredAt: o.deliveredAt ? new Date(o.deliveredAt).toLocaleString("en-GB") : "",
        failureReason: o.failureReason || "",
        rating: o.rating ?? "",
      }))
    );
    toast(`Exported ${orders.length} orders`);
  };

  const stat = (keys: string[]) => keys.reduce((s, k) => s + (counts[k] || 0), 0);

  return (
    <div className={`p-4 sm:p-6 lg:p-8 animate-fade-in ${selected.length ? "pb-28" : ""}`}>
      <PageHeader
        title="Dispatch Centre"
        subtitle={`${total} order${total === 1 ? "" : "s"}${statusFilter ? ` · ${FILTER_LABEL(statusFilter)}` : ""} · ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`}
        actions={
          <>
            <button onClick={() => setModal("import")} className={btnSecondary}>
              <Icon d={ICON.upload} className="w-4 h-4 text-slate-400" /> Import
            </button>
            <button onClick={exportCsv} disabled={!orders.length} className={btnSecondary}>
              <Icon d={ICON.download} className="w-4 h-4 text-slate-400" /> Export
            </button>
            <button onClick={() => setModal("create")} className={btnPrimary}>
              <Icon d={ICON.plus} className="w-4 h-4" strokeWidth={2} /> New Order
            </button>
          </>
        }
      />

      {/* Stat cards (click to filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {[
          { label: "Waiting to plan", filter: "PENDING", count: stat(["PENDING"]), icon: ICON.clock, bar: "bg-slate-400", ink: "text-slate-500" },
          { label: "On a route", filter: "ASSIGNED", count: stat(["ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY"]), icon: ICON.truck, bar: "bg-signal-500", ink: "text-signal-700" },
          { label: "Delivered", filter: "DELIVERED", count: stat(["DELIVERED"]), icon: ICON.check, bar: "bg-brand-600", ink: "text-brand-700" },
          { label: "Failed", filter: "FAILED", count: stat(["FAILED"]), icon: ICON.close, bar: "bg-red-500", ink: "text-red-600" },
        ].map((s) => {
          const active = statusFilter === s.filter;
          return (
            <button
              key={s.label}
              onClick={() => setStatusFilter(active ? "OPEN" : s.filter)}
              aria-pressed={active}
              className={`relative overflow-hidden bg-white text-left rounded-xl p-4 sm:p-5 border transition-colors ${active ? "border-ink" : "border-slate-200 hover:border-slate-300"}`}
            >
              <span className={`absolute inset-x-0 top-0 h-[3px] ${s.bar}`} />
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-slate-600">{s.label}</p>
                <Icon d={s.icon} className={`w-5 h-5 ${s.ink}`} strokeWidth={2} />
              </div>
              <p className="text-3xl sm:text-4xl font-extrabold text-ink tabular mt-2 font-wide">{s.count}</p>
            </button>
          );
        })}
      </div>

      {/* Search + filters */}
      <div className="flex flex-col lg:flex-row gap-3 mb-4">
        <div className="relative lg:w-80">
          <Icon d={ICON.search} className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order no., tracking, name, postcode, phone…"
            className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none shadow-card"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {FILTERS.map((s) => {
            const style = s === "MISSED" ? statusStyle("FAILED") : s && s !== "OPEN" ? statusStyle(s) : null;
            const active = statusFilter === s;
            return (
              <button
                key={s || "all"}
                aria-pressed={active}
                onClick={() => setStatusFilter(s)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  active ? "bg-brand-600 text-white shadow-glow" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {style && !active && <span className={`w-2 h-2 rounded-full ${style.dot}`} />}
                {FILTER_LABEL(s)}
                {s && counts[s] ? <span className={active ? "text-brand-100" : "text-slate-400"}>{counts[s]}</span> : null}
              </button>
            );
          })}
        </div>
      </div>

      {dueCounts && <DueStrip counts={dueCounts} active={dueFilter} onPick={pickDue} />}

      {/* Selection bar */}
      {selected.length > 0 && (
        <div className="fixed z-40 bottom-4 left-4 right-4 lg:left-[19rem] lg:right-8 flex flex-wrap items-center justify-between gap-3 bg-ink text-white rounded-xl px-4 py-3 shadow-2xl animate-slide-up pb-safe">
          <span className="text-sm font-medium">
            {selected.length} selected ·{" "}
            {formatMoney(selectedOrders.reduce((s, o) => s + (o.sellingPrice || 0) + o.services.reduce((a, x) => a + x.price, 0), 0))}
          </span>
          <div className="flex gap-2">
            <button onClick={() => setSelected([])} className="px-3 py-2 text-sm text-slate-300 hover:text-white">
              Clear
            </button>
            <button onClick={() => setModal("addToRoute")} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/25 hover:bg-white/10 text-white text-sm font-semibold">
              <Icon d={ICON.plus} className="w-4 h-4" /> Add to a route
            </button>
            <button onClick={() => setModal("route")} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-signal-400 hover:bg-signal-300 text-ink text-sm font-bold">
              <Icon d={ICON.map} className="w-4 h-4" /> Plan new route
            </button>
          </div>
        </div>
      )}

      {/* Orders table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200">
                <th className="p-4 text-left w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    disabled={selectable.length === 0}
                    title="Select all pending / failed"
                    onChange={(e) => setSelected(e.target.checked ? selectable.map((o) => o.id) : [])}
                    className="rounded-md border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                </th>
                {["Tracking", "Order no.", "Customer", "Item & services", "Address", "Value", "Delivery", "Status", "Driver", ""].map((h) => (
                  <th key={h} className="px-2.5 py-3.5 text-left font-semibold text-slate-500 text-xs" aria-sort={h === "Delivery" && byWeek(statusFilter) ? "ascending" : undefined}>
                    {h === "Delivery" && byWeek(statusFilter) ? (
                      <span className="inline-flex items-center gap-1 text-ink" title="Arranged by delivery date, soonest first">
                        Delivery
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m0 0l-5-5m5 5l5-5" />
                        </svg>
                      </span>
                    ) : (
                      h
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && orders.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-16 text-center">
                    <Spinner className="w-8 h-8 text-brand-500 mx-auto" />
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-0">
                    <div className="py-4">
                      <EmptyState
                        icon={ICON.search}
                        title={debounced || dueFilter || (statusFilter && statusFilter !== "OPEN") ? "No orders match" : statusFilter === "OPEN" ? "Nothing left to deliver" : "No orders yet"}
                        text={debounced || statusFilter || dueFilter ? "Try a different search or filter." : "Create an order, import a CSV, or connect your shop with the API (Settings → API)."}
                      />
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order, idx) => {
                  const canPlan = PLANNABLE.includes(order.status);
                  const group = weeks.get(order.id);
                  const newGroup = group && (idx === 0 || weeks.get(orders[idx - 1].id)?.key !== group.key);
                  const value = (order.sellingPrice || 0) + order.services.reduce((a, s) => a + s.price, 0);
                  const due = deliveryDue(order, today);
                  return (
                    <Fragment key={order.id}>
                    {newGroup && group && (
                      <tr className="bg-white">
                        <td colSpan={11} className="px-4 pt-6 pb-2.5 border-b-2 border-ink/80">
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <h3 className="text-lg font-extrabold text-ink">{group.title}</h3>
                            {group.range && <span className="text-sm font-medium text-slate-500">{group.range}</span>}
                            <span className="text-sm text-slate-500">
                              {group.count} order{group.count === 1 ? "" : "s"}
                              {group.unplanned.length ? `, ${group.unplanned.length} not on a route` : ""}
                            </span>
                            {group.unplanned.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelected((prev) => Array.from(new Set([...prev, ...group.unplanned])))}
                                className="ml-auto text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline"
                              >
                                Select the {group.unplanned.length} not on a route
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr
                      key={order.id}
                      onClick={() => setOpenId(order.id)}
                      className={`border-b border-slate-100 last:border-0 cursor-pointer transition-colors ${
                        selected.includes(order.id) ? "bg-brand-50/50" : due.soon ? SOON_ROW : "hover:bg-slate-50/70"
                      } ${loading ? "opacity-60" : ""}`}
                    >
                      <td className={`px-2.5 py-3.5 ${due.soon ? SOON_EDGE : ""}`} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected.includes(order.id)}
                          disabled={!canPlan}
                          title={canPlan ? "Select for a route" : "Already on a route"}
                          onChange={() => toggle(order.id)}
                          className="rounded-md border-slate-300 text-brand-600 focus:ring-brand-500 disabled:opacity-30"
                        />
                      </td>
                      <td className="px-2.5 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-lg">{order.trackingNumber}</span>
                        {order.source === "api" && <p className="text-[10px] font-bold text-brand-600 mt-1">via API</p>}
                      </td>
                      <td className="px-2.5 py-3.5 whitespace-nowrap text-sm text-slate-700">
                        {order.externalRef || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-2.5 py-3.5">
                        <p className="font-medium text-slate-900 whitespace-nowrap">{order.customerName}</p>
                        {order.customerPhone && <p className="text-xs text-slate-500 whitespace-nowrap">{order.customerPhone}</p>}
                      </td>
                      <td className="px-2.5 py-3.5">
                        {order.description ? (
                          <p className="text-sm text-slate-700 min-w-[130px] max-w-[200px] line-clamp-2" title={order.description}>
                            {order.description}
                          </p>
                        ) : (
                          !order.services.length && <span className="text-slate-300">—</span>
                        )}
                        {order.services.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1 max-w-[200px]">
                            {order.services.map((sv, i) => (
                              <span key={i} className="px-1.5 py-0.5 bg-violet-50 text-violet-700 border border-violet-100 rounded text-[10px] font-semibold whitespace-nowrap">
                                {sv.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-3.5">
                        <div className="text-xs text-slate-500 max-w-[125px] 2xl:max-w-[200px] truncate" title={order.deliveryAddress}>{order.deliveryAddress}</div>
                        <span className="font-mono text-[11px] text-slate-500">{order.postcode}</span>
                        {order.latitude == null && <span className="ml-1 text-[10px] text-amber-600" title="Postcode not found on the map">⚠</span>}
                      </td>
                      <td className="px-2.5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                        {value ? formatMoney(value) : <span className="text-slate-300">—</span>}
                        {order.amountToCollect ? (
                          order.paymentCollectedAt ? (
                            <p className="text-[11px] font-semibold text-brand-700 mt-1">Collected {formatMoney(order.amountCollected)}</p>
                          ) : (
                            <p className="w-fit text-[11px] font-bold bg-signal-100 text-signal-700 rounded px-1.5 py-0.5 mt-1">Collect {formatMoney(order.amountToCollect)}</p>
                          )
                        ) : null}
                      </td>
                      <td className="px-2.5 py-3.5 whitespace-nowrap">
                        {due.dueKey ? (
                          <p className="text-sm font-semibold text-slate-800">{formatDay(due.dueKey)}</p>
                        ) : (
                          <p className="text-xs text-slate-400">No date</p>
                        )}
                        {due.dueKey && due.label && (
                          <p className={`w-fit mt-1 text-[11px] font-bold rounded px-1.5 py-0.5 ${dueChip(due)} ${!due.soon && ["later", "onTime", "deliveredLate"].includes(due.level) ? "!px-0 !py-0 font-semibold" : ""}`}>
                            {due.label}
                          </p>
                        )}
                      </td>
                      <td className="px-2.5 py-3.5">
                        <StatusBadge status={order.status} />
                        {["FAILED", "CANCELLED"].includes(order.status) && order.failureReason && (
                          <p className="text-[11px] text-slate-500 mt-1 max-w-[150px] truncate" title={order.failureReason}>
                            {order.failureReason}
                          </p>
                        )}
                        {order.status === "PENDING" && order.attempts > 0 && (
                          <div className="mt-1 text-[11px] leading-snug max-w-[150px]">
                            <p className="font-semibold text-red-700">
                              Missed {order.attempts}×{order.failureReason ? ` · ${order.failureReason}` : ""}
                            </p>
                            {order.lastAttemptAt && (
                              <p className="text-slate-500">
                                {new Date(order.lastAttemptAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                {order.lastAttemptBy ? ` · ${order.lastAttemptBy}` : ""}
                              </p>
                            )}
                          </div>
                        )}
                        {order.attempts > 0 && !["FAILED", "CANCELLED"].includes(order.status) && order.status !== "PENDING" && (
                          <p className="text-[11px] font-semibold text-red-600 mt-1 whitespace-nowrap">Attempt {order.attempts + 1}</p>
                        )}
                      </td>
                      <td className="px-2.5 py-3.5 text-sm whitespace-nowrap">
                        {order.driver ? (
                          <span className="font-medium text-slate-700">
                            {order.driver.name}
                            {order.deliverySequence ? <span className="text-slate-400 text-xs"> · #{order.deliverySequence}</span> : null}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-2 pl-0 pr-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing(order);
                          }}
                          className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-ink"
                          aria-label={`Edit order ${order.trackingNumber}`}
                          title="Edit order"
                        >
                          <Icon d={ICON.pencil} className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {modal === "import" && <ImportModal onClose={() => setModal(null)} onDone={fetchOrders} />}
      {modal === "create" && <OrderFormModal prefixes={prefixes} onClose={() => setModal(null)} onSaved={fetchOrders} />}
      {editing && <OrderFormModal order={editing} prefixes={prefixes} onClose={() => setEditing(null)} onSaved={fetchOrders} />}
      {modal === "addToRoute" && (
        <AddToRouteModal
          orders={selectedOrders}
          onClose={() => setModal(null)}
          onDone={() => {
            setSelected([]);
            fetchOrders();
          }}
        />
      )}
      {modal === "route" && (
        <RoutePlanner
          orders={selectedOrders}
          drivers={drivers}
          vehicles={vehicles}
          onClose={() => setModal(null)}
          onCreated={() => {
            setSelected([]);
            fetchOrders();
          }}
        />
      )}
      {openId && (
        <OrderDrawer
          orderId={openId}
          onClose={() => setOpenId(null)}
          onChanged={fetchOrders}
          onEdit={(o) => {
            setOpenId(null);
            setEditing(o);
          }}
        />
      )}
    </div>
  );
}
