"use client";

import RouteEditor from "@/components/dispatch/RouteEditor";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { formatDuration, kmToMiles } from "@/lib/route-math";
import { localDateKey } from "@/lib/dates";
import { DONE_STATUSES, formatMoney, STATUS_LABELS, statusStyle } from "@/lib/tracking";
import { api, btnDanger, btnSecondary, EmptyState, ICON, Icon, PageHeader, PageLoader } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import type { MapLine, MapMarker } from "@/components/map/LiveMap";
import { useRoadPath } from "@/components/map/useRoadPath";

const LiveMap = dynamic(() => import("@/components/map/LiveMap"), { ssr: false });

interface RouteRow {
  id: string;
  name: string;
  date: string;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  startedAt: string | null;
  completedAt: string | null;
  driver: { id: string; name: string };
  vehicle: { registration: string; make: string; model: string } | null;
  orders: {
    id: string;
    trackingNumber: string;
    status: string;
    customerName: string;
    postcode: string;
    deliverySequence: number | null;
    sellingPrice: number | null;
    latitude: number | null;
    longitude: number | null;
    amountToCollect: number | null;
    amountCollected: number | null;
    paymentMethod: string | null;
    paymentCollectedAt: string | null;
    services: { name: string; price: number }[];
  }[];
}

function RouteMap({ route, depot }: { route: RouteRow; depot: { lat: number; lng: number } | null }) {
  const straight = useMemo(() => {
    const pts: [number, number][] = depot ? [[depot.lat, depot.lng]] : [];
    route.orders.forEach((o) => {
      if (o.latitude != null && o.longitude != null) pts.push([o.latitude, o.longitude]);
    });
    return pts;
  }, [route, depot]);
  const road = useRoadPath(straight);
  const { markers, lines } = useMemo(() => {
    const markers: MapMarker[] = [];
    const pts: [number, number][] = [];
    if (depot) {
      markers.push({ id: "depot", lat: depot.lat, lng: depot.lng, kind: "depot", title: "Depot" });
      pts.push([depot.lat, depot.lng]);
    }
    route.orders.forEach((o, i) => {
      if (o.latitude == null || o.longitude == null) return;
      pts.push([o.latitude, o.longitude]);
      markers.push({
        id: o.id,
        lat: o.latitude,
        lng: o.longitude,
        label: String(o.deliverySequence ?? i + 1),
        color: [...DONE_STATUSES, "OUT_FOR_DELIVERY"].includes(o.status) ? statusStyle(o.status).hex : "#0e1b2a",
        title: `${o.deliverySequence ?? i + 1}. ${o.customerName}`,
        subtitle: `${o.postcode} · ${STATUS_LABELS[o.status]}`,
      });
    });
    return { markers, lines: [road ? { id: route.id, points: road.path, color: "#0b7a5c" } : { id: route.id, points: pts, color: "#0b7a5c", dashed: true }] as MapLine[] };
  }, [route, depot, road]);
  return <LiveMap markers={markers} lines={lines} scrollZoom={false} className="h-72 rounded-lg border border-slate-200 mt-4" />;
}

export default function RoutesPage() {
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [depot, setDepot] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    api<{ routes: RouteRow[]; depot: { lat: number; lng: number } | null }>(`/api/routes${date ? `?date=${date}` : ""}`)
      .then((d) => {
        setRoutes(d.routes);
        setDepot(d.depot);
      })
      .catch((e) => toast(e.message, "error"))
      .finally(() => setLoading(false));
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const [editing, setEditing] = useState<string | null>(null);

  const remove = async (id: string) => {
    if (confirm !== id) return setConfirm(id);
    try {
      const res = await api<{ returnedToPending: number }>(`/api/routes/${id}`, { method: "DELETE" });
      toast(`Route cancelled · ${res.returnedToPending} orders back to Pending`);
      setConfirm(null);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Routes"
        subtitle="Every planned van run, its progress and the driver's manifest"
        actions={
          <div className="flex gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm shadow-card focus:ring-2 focus:ring-brand-500 outline-none"
            />
            {date ? (
              <button onClick={() => setDate("")} className={btnSecondary}>
                All dates
              </button>
            ) : (
              <button onClick={() => setDate(localDateKey())} className={btnSecondary}>
                Today
              </button>
            )}
          </div>
        }
      />

      {loading && routes.length === 0 ? (
        <PageLoader />
      ) : routes.length === 0 ? (
        <EmptyState
          icon={ICON.map}
          title={date ? "No routes on this day" : "No routes yet"}
          text="In Dispatch, tick the orders for a van, press Plan route, and optimise."
          action={
            <Link href="/admin/dispatch" className="text-brand-600 font-semibold text-sm hover:underline">
              Go to Dispatch →
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {routes.map((route) => {
            const delivered = route.orders.filter((o) => o.status === "DELIVERED").length;
            const failed = route.orders.filter((o) => o.status === "FAILED").length;
            const total = route.orders.length;
            const progress = total ? Math.round(((delivered + failed) / total) * 100) : 0;
            const value = route.orders.reduce((s, o) => s + (o.sellingPrice || 0) + o.services.reduce((a, x) => a + x.price, 0), 0);
            const state = route.completedAt ? "Completed" : route.startedAt ? "On the road" : "Planned";
            // Money at the door for this route
            const codOrders = route.orders.filter((o) => o.amountToCollect && o.amountToCollect > 0);
            const codDue = codOrders.reduce((s, o) => s + (o.amountToCollect || 0), 0);
            const codIn = codOrders.reduce((s, o) => s + (o.paymentCollectedAt ? o.amountCollected || 0 : 0), 0);
            const codCash = codOrders.reduce((s, o) => s + (o.paymentCollectedAt && o.paymentMethod === "CASH" ? o.amountCollected || 0 : 0), 0);
            const codOpen = codOrders.filter((o) => !o.paymentCollectedAt && o.status !== "DELIVERED" && o.status !== "CANCELLED" && o.status !== "FAILED").length;
            return (
              <div key={route.id} className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-900">{route.name}</h3>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                          state === "Completed" ? "bg-brand-50 text-brand-800" : state === "On the road" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {state}
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5">
                      {new Date(route.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · {route.driver.name}
                      {route.vehicle && ` · ${route.vehicle.registration}`}
                      {route.distanceKm != null && ` · ${kmToMiles(route.distanceKm).toFixed(0)} mi`}
                      {route.estimatedMinutes != null && ` · ~${formatDuration(route.estimatedMinutes)}`}
                      {value > 0 && ` · ${formatMoney(value)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-700 tabular-nums">
                      {delivered + failed}/{total}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${progress === 100 ? "bg-brand-50 text-brand-800 border-brand-100" : "bg-brand-50 text-brand-700 border-brand-100"}`}>
                      {progress}%
                    </span>
                  </div>
                </div>

                {codOrders.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm mb-3 px-3 py-2 rounded-lg bg-paper border border-slate-200">
                    <span>
                      Payment on delivery: <b className="tabular">{formatMoney(codIn)}</b> of {formatMoney(codDue)} collected
                    </span>
                    {codCash > 0 && <span className="text-slate-600">Cash to hand in: <b className="tabular">{formatMoney(codCash)}</b></span>}
                    {codOpen > 0 && <span className="text-signal-700 font-semibold">{codOpen} still to collect</span>}
                  </div>
                )}

                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden mb-4 flex gap-[2px]">
                  <div className="h-full bg-brand-600" style={{ width: `${(delivered / Math.max(1, total)) * 100}%` }} />
                  {failed > 0 && <div className="h-full bg-red-500" style={{ width: `${(failed / Math.max(1, total)) * 100}%` }} />}
                </div>

                <div className="flex flex-wrap gap-2">
                  {route.orders.map((o, i) => {
                    const s = statusStyle(o.status);
                    return (
                      <span key={o.id} className={`text-xs px-2.5 py-1 rounded-lg font-medium border ${s.bg} ${s.text} border-transparent`} title={STATUS_LABELS[o.status]}>
                        <b>{o.deliverySequence ?? i + 1}.</b> {o.customerName} ({o.postcode})
                      </span>
                    );
                  })}
                </div>

                {open === route.id && <RouteMap route={route} depot={depot} />}

                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
                  <button onClick={() => setOpen(open === route.id ? null : route.id)} className={btnSecondary}>
                    <Icon d={ICON.map} className="w-4 h-4" /> {open === route.id ? "Hide map" : "Show map"}
                  </button>
                  <button onClick={() => setEditing(route.id)} className={btnSecondary}>
                    <Icon d={ICON.pencil} className="w-4 h-4" /> Edit route
                  </button>
                  <Link href={`/admin/routes/${route.id}/print`} target="_blank" className={btnSecondary}>
                    <Icon d={ICON.printer} className="w-4 h-4" /> Print manifest
                  </Link>
                  {!route.completedAt && (
                    <button onClick={() => remove(route.id)} className={btnDanger}>
                      <Icon d={ICON.trash} className="w-4 h-4" />
                      {confirm === route.id ? "Tap again to cancel route" : "Cancel route"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {editing && <RouteEditor routeId={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
}
