"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { localDateKey } from "@/lib/dates";
import { DONE_STATUSES, dueAtDoor, formatMoney, STATUS_LABELS, statusStyle } from "@/lib/tracking";
import CollectBanner from "@/components/driver/CollectBanner";
import { api, btnSuccess, EmptyState, ICON, Icon, PageLoader, Spinner, StatusBadge } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import { LocationChip, useLocationSharing } from "@/components/driver/useLocationSharing";
import { googleMapsLink, googleRouteLink, wazeLink, whatsappLink } from "@/components/driver/nav-links";
import { trackingUrl } from "@/lib/tracking";
import { WazeIcon, WhatsAppIcon } from "@/components/driver/icons";
import type { MapLine, MapMarker } from "@/components/map/LiveMap";
import { useRoadPath } from "@/components/map/useRoadPath";

const LiveMap = dynamic(() => import("@/components/map/LiveMap"), { ssr: false });

interface Stop {
  id: string;
  trackingNumber: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  notes: string | null;
  deliverySequence: number | null;
  latitude: number | null;
  longitude: number | null;
  attempts: number;
  failureReason: string | null;
  sellingPrice: number | null;
  amountToCollect: number | null;
  amountCollected: number | null;
  paymentMethod: string | null;
  paymentCollectedAt: string | null;
  services: { name: string; price: number }[];
}

interface Route {
  id: string;
  name: string;
  date: string;
  startedAt: string | null;
  completedAt: string | null;
  vehicle: { registration: string; make: string; model: string } | null;
  orders: Stop[];
}

const DONE = DONE_STATUSES;


export default function DriverDashboard() {
  const [routes, setRoutes] = useState<Route[] | null>(null);
  const [depot, setDepot] = useState<{ lat: number; lng: number } | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(true);
  const { state: gps, position } = useLocationSharing(true);

  const load = useCallback(() => {
    api<{ routes: Route[]; depot: { lat: number; lng: number } | null }>(`/api/routes?date=${localDateKey()}`)
      .then((d) => {
        setRoutes(d.routes);
        setDepot(d.depot);
      })
      .catch((e) => toast(e.message, "error"));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const stops = useMemo(() => (routes || []).flatMap((r) => r.orders), [routes]);
  const total = stops.length;
  const done = stops.filter((o) => DONE.includes(o.status)).length;
  const progress = total ? Math.round((done / total) * 100) : 0;
  const next = stops.find((o) => o.status === "OUT_FOR_DELIVERY") || stops.find((o) => !DONE.includes(o.status));
  const remaining = stops.filter((o) => !DONE.includes(o.status));
  // Money: what's still to take at the door today, and what's already in the van
  const toCollect = remaining.reduce((sum, o) => sum + dueAtDoor(o), 0);
  const toCollectStops = remaining.filter((o) => dueAtDoor(o) > 0).length;
  const collected = stops.reduce(
    (acc, o) => {
      if (!o.paymentCollectedAt || !o.amountCollected) return acc;
      acc.total += o.amountCollected;
      if (o.paymentMethod === "CASH") acc.cash += o.amountCollected;
      return acc;
    },
    { total: 0, cash: 0 }
  );

  // Remaining drive along the roads: from the van (or depot) through every stop still to do
  const todoPoints = useMemo(() => {
    const pts: [number, number][] = [];
    const start = position || depot;
    if (start) pts.push([start.lat, start.lng]);
    stops.forEach((o) => {
      if (!DONE.includes(o.status) && o.latitude != null && o.longitude != null) pts.push([o.latitude, o.longitude]);
    });
    return pts;
    // position changes often; round it so the road route isn't re-fetched on every GPS tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, depot, position && Math.round(position.lat * 500), position && Math.round(position.lng * 500)]);
  const road = useRoadPath(todoPoints);

  const { markers, lines } = useMemo(() => {
    const markers: MapMarker[] = [];
    const pts: [number, number][] = [];
    if (depot) markers.push({ id: "depot", lat: depot.lat, lng: depot.lng, kind: "depot", title: "Depot" });
    stops.forEach((o, i) => {
      if (o.latitude == null || o.longitude == null) return;
      if (!DONE.includes(o.status)) pts.push([o.latitude, o.longitude]);
      markers.push({
        id: o.id,
        lat: o.latitude,
        lng: o.longitude,
        label: String(i + 1),
        color: DONE.includes(o.status) ? statusStyle(o.status).hex : o.id === next?.id ? "#f5b400" : "#0e1b2a",
        title: `${i + 1}. ${o.customerName}`,
        subtitle: `${o.postcode} · ${STATUS_LABELS[o.status]}`,
      });
    });
    if (position) {
      markers.push({ id: "me", lat: position.lat, lng: position.lng, kind: "van", title: "You" });
      pts.unshift([position.lat, position.lng]);
    }
    return { markers, lines: [road ? { id: "todo", points: road.path, color: "#0b7a5c" } : { id: "todo", points: pts, color: "#0b7a5c", dashed: true }] as MapLine[] };
  }, [stops, depot, position, next, road]);

  const startRoute = async (id: string) => {
    setStarting(id);
    try {
      await api(`/api/routes/${id}/start`, { method: "POST" });
      toast("Route started — customers have been told you're on the way");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not start", "error");
    } finally {
      setStarting(null);
    }
  };

  if (!routes) return <PageLoader />;

  const notStarted = routes.filter((r) => !r.startedAt && r.orders.some((o) => o.status === "ASSIGNED"));
  const routeLink = googleRouteLink(remaining.map((o) => ({ lat: o.latitude, lng: o.longitude, address: o.deliveryAddress, postcode: o.postcode })));

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in max-w-3xl pb-safe">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Today&apos;s deliveries</h1>
          <p className="text-slate-500 text-sm">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <LocationChip state={gps} />
      </div>

      {routes.length === 0 ? (
        <EmptyState icon={ICON.map} title="No route for today yet" text="When the office plans your route it will appear here. Pull down or reopen the app to refresh." />
      ) : (
        <>
          {/* Progress */}
          <div className="bg-ink rounded-xl p-5 text-white mb-4">
            <div className="flex items-end justify-between mb-3">
              <div>
                <p className="text-slate-300 text-sm">Completed</p>
                <p className="text-4xl font-extrabold tabular font-wide">
                  {done}
                  <span className="text-slate-400 text-2xl font-bold">/{total}</span>
                </p>
              </div>
              <p className="text-right text-sm text-slate-300">
                {routes[0].vehicle ? routes[0].vehicle.registration : routes[0].name}
                <br />
                {remaining.length} stop{remaining.length === 1 ? "" : "s"} to go
              </p>
            </div>
            <div className="h-2.5 bg-white/15 rounded-full overflow-hidden">
              <div className="h-full bg-signal-400 rounded-full transition-all duration-700" style={{ width: `${progress}%` }} />
            </div>
            {(toCollect > 0 || collected.total > 0) && (
              <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/10 text-sm">
                <div>
                  <p className="text-slate-300">Still to collect</p>
                  <p className={`text-xl font-extrabold tabular ${toCollect > 0 ? "text-signal-400" : "text-white"}`}>{formatMoney(toCollect)}</p>
                  <p className="text-xs text-slate-400">
                    {toCollectStops} stop{toCollectStops === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-300">Collected today</p>
                  <p className="text-xl font-extrabold tabular">{formatMoney(collected.total)}</p>
                  <p className="text-xs text-slate-400">{formatMoney(collected.cash)} cash to hand in</p>
                </div>
              </div>
            )}
          </div>

          {notStarted.map((r) => (
            <button key={r.id} onClick={() => startRoute(r.id)} disabled={starting === r.id} className={`${btnSuccess} w-full !py-4 !text-base mb-4`}>
              {starting === r.id ? <Spinner className="w-5 h-5 text-white" /> : <Icon d={ICON.truck} className="w-5 h-5" />}
              Van loaded — start {routes.length > 1 ? r.name : "route"}
            </button>
          ))}

          {/* Next stop */}
          {next ? (
            <div className="bg-white rounded-xl border-2 border-signal-400 shadow-card p-5 mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-signal-700">Next stop · #{stops.indexOf(next) + 1}</span>
                <StatusBadge status={next.status} size="sm" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">{next.customerName}</h2>
              <p className="text-slate-600">
                {next.deliveryAddress}, <b>{next.postcode}</b>
              </p>
              <CollectBanner {...next} className="mt-3" />
              {next.description && <p className="text-sm text-slate-500 mt-1">📦 {next.description}</p>}
              {next.services.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {next.services.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-violet-50 text-violet-700 border border-violet-100 rounded-lg text-xs font-semibold">
                      🔧 {s.name}
                    </span>
                  ))}
                </div>
              )}
              {next.notes && <p className="text-sm bg-amber-50 text-amber-900 rounded-lg px-3 py-2 mt-3">📝 {next.notes}</p>}
              {next.attempts > 0 && (
                <p className="text-sm bg-red-50 text-red-700 rounded-lg px-3 py-2 mt-3">
                  Second try. Earlier: {next.failureReason || "couldn't deliver"}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 mt-4">
                <a
                  href={googleMapsLink({ lat: next.latitude, lng: next.longitude, address: next.deliveryAddress, postcode: next.postcode })}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 py-3.5 rounded-lg bg-brand-700 text-white font-semibold active:scale-[0.98] transition"
                >
                  <Icon d={ICON.map} className="w-5 h-5" />
                  Google Maps
                </a>
                <a
                  href={wazeLink({ lat: next.latitude, lng: next.longitude, address: next.deliveryAddress, postcode: next.postcode })}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 py-3.5 rounded-lg bg-[#33ccff] text-ink font-semibold active:scale-[0.98] transition"
                >
                  <WazeIcon />
                  Waze
                </a>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {next.customerPhone ? (
                  <>
                    <a href={`tel:${next.customerPhone}`} className="flex items-center justify-center gap-2 py-3 rounded-lg border border-slate-200 text-ink font-semibold text-sm active:bg-paper">
                      <Icon d={ICON.phone} className="w-5 h-5" />
                      Call
                    </a>
                    <a
                      href={whatsappLink(next.customerPhone, `Hi ${next.customerName.split(" ")[0]}, it's your delivery driver. I'm on my way with your order. You can follow the van here: ${trackingUrl(next.trackingNumber, next.postcode)}`)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-2 py-3 rounded-lg border border-slate-200 text-ink font-semibold text-sm active:bg-paper"
                    >
                      <WhatsAppIcon />
                      WhatsApp
                    </a>
                  </>
                ) : (
                  <span className="col-span-2 flex items-center justify-center py-3 rounded-lg border border-dashed border-slate-200 text-slate-400 text-sm">No phone number on this order</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <Link
                  href={`/driver/route/${next.id}?do=fail`}
                  className="flex items-center justify-center gap-2 py-3.5 rounded-lg border-2 border-red-200 bg-white text-red-600 font-bold text-sm active:scale-[0.98] transition"
                >
                  <Icon d={ICON.close} className="w-5 h-5" strokeWidth={2} />
                  Can&apos;t deliver
                </Link>
                <Link
                  href={`/driver/route/${next.id}?do=deliver`}
                  className="flex items-center justify-center gap-2 py-3.5 rounded-lg bg-ink text-white font-bold text-sm active:scale-[0.98] transition"
                >
                  <Icon d={ICON.check} className="w-5 h-5" strokeWidth={2} />
                  Deliver
                </Link>
              </div>
            </div>
          ) : (
            <div className="bg-brand-50 border border-brand-200 rounded-xl p-6 text-center mb-4">
              <p className="text-3xl mb-1">🎉</p>
              <p className="font-bold text-brand-900">All done for today!</p>
              <p className="text-sm text-brand-800">Every stop is complete. Safe drive back.</p>
            </div>
          )}

          {/* Map */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-card mb-4 overflow-hidden">
            <button onClick={() => setShowMap(!showMap)} className="w-full flex items-center justify-between px-5 py-3 text-sm font-semibold text-slate-700">
              <span className="flex items-center gap-2">
                <Icon d={ICON.map} className="w-4 h-4 text-brand-500" /> Route map
              </span>
              <span className="text-slate-400">{showMap ? "Hide" : "Show"}</span>
            </button>
            {showMap && <LiveMap markers={markers} lines={lines} scrollZoom={false} fitKey={stops.map((s) => s.id).join(",")} className="h-64 border-t border-slate-100" />}
            {routeLink && remaining.length > 1 && (
              <a href={routeLink} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-brand-700 border-t border-slate-100 hover:bg-brand-50">
                Open all {Math.min(remaining.length, 10)} remaining stops in Google Maps →
              </a>
            )}
          </div>

          {/* All stops */}
          {routes.map((route) => (
            <div key={route.id} className="bg-white rounded-xl border border-slate-200 mb-4 overflow-hidden shadow-card">
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
                <p className="font-bold text-slate-900 text-sm">{route.name}</p>
                <span className="text-xs font-semibold text-slate-500">{route.orders.length} stops</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {route.orders.map((o, i) => {
                  const finished = DONE.includes(o.status);
                  return (
                    <li key={o.id}>
                      <Link href={`/driver/route/${o.id}`} className={`flex items-center gap-3 px-5 py-4 active:bg-slate-50 ${finished ? "opacity-60" : ""}`}>
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
                          style={{ background: finished ? statusStyle(o.status).hex : o.id === next?.id ? "#f5b400" : "#0e1b2a", color: o.id === next?.id && !finished ? "#0e1b2a" : "#fff" }}
                        >
                          {o.status === "DELIVERED" ? "✓" : o.status === "FAILED" ? "✕" : o.status === "CANCELLED" ? "–" : i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">{o.customerName}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {o.deliveryAddress}, {o.postcode}
                          </p>
                          {o.services.length > 0 && <p className="text-[11px] text-violet-700 font-semibold mt-0.5">🔧 {o.services.map((s) => s.name).join(", ")}</p>}
                          {dueAtDoor(o) > 0 && !finished && (
                            <p className="inline-block text-[11px] font-bold bg-signal-400 text-ink rounded px-1.5 py-0.5 mt-1">Collect {formatMoney(dueAtDoor(o))}</p>
                          )}
                          {o.paymentCollectedAt && o.amountCollected != null && (
                            <p className="text-[11px] text-brand-700 font-semibold mt-0.5">Collected {formatMoney(o.amountCollected)}</p>
                          )}
                          {o.attempts > 0 && !finished && (
                            <p className="text-[11px] text-red-600 font-semibold mt-0.5">Try again · {o.failureReason || "missed earlier"}</p>
                          )}
                          {finished && o.status !== "DELIVERED" && o.failureReason && (
                            <p className="text-[11px] text-slate-500 mt-0.5">{STATUS_LABELS[o.status]} · {o.failureReason}</p>
                          )}
                        </div>
                        <Icon d={ICON.arrowRight} className="w-4 h-4 text-slate-300" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
