"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { STATUS_LABELS, statusStyle } from "@/lib/tracking";
import { isLive, localDateKey, timeAgo } from "@/lib/dates";
import { api, EmptyState, ICON, Icon, PageHeader, PageLoader } from "@/components/ui/kit";
import type { MapLine, MapMarker } from "@/components/map/LiveMap";
import { useRoadPaths } from "@/components/map/useRoadPath";

const LiveMap = dynamic(() => import("@/components/map/LiveMap"), { ssr: false });

// Each route keeps its own colour (fixed order, never re-assigned by rank)
const ROUTE_COLOURS = ["#0b7a5c", "#2563eb", "#c2410c", "#7c3aed", "#0891b2", "#be185d", "#4d7c0f", "#475569"];

interface LiveData {
  drivers: { id: string; name: string; phone: string | null; lastLat: number | null; lastLng: number | null; lastLocationAt: string | null }[];
  routes: {
    id: string;
    name: string;
    driverId: string;
    startedAt: string | null;
    completedAt: string | null;
    vehicle: { registration: string } | null;
    orders: {
      id: string;
      trackingNumber: string;
      customerName: string;
      postcode: string;
      deliveryAddress: string;
      status: string;
      deliverySequence: number | null;
      latitude: number | null;
      longitude: number | null;
    }[];
  }[];
  depot: { lat: number; lng: number } | null;
  depotPostcode: string;
}

export default function LiveMapPage() {
  const [date, setDate] = useState(localDateKey());
  const [data, setData] = useState<LiveData | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = useCallback(() => {
    api<LiveData>(`/api/live?date=${date}`)
      .then((d) => {
        setData(d);
        setUpdated(new Date());
      })
      .catch(() => {});
  }, [date]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const colourFor = useMemo(() => {
    const m = new Map<string, string>();
    data?.routes.forEach((r, i) => m.set(r.id, ROUTE_COLOURS[i % ROUTE_COLOURS.length]));
    return m;
  }, [data]);

  const routeLines = useMemo(() => {
    if (!data) return [];
    return data.routes.map((r) => {
      const pts: [number, number][] = data.depot ? [[data.depot.lat, data.depot.lng]] : [];
      r.orders.forEach((o) => {
        if (o.latitude != null && o.longitude != null) pts.push([o.latitude, o.longitude]);
      });
      return { id: r.id, points: pts };
    });
  }, [data]);
  const roadPaths = useRoadPaths(routeLines);

  const { markers, lines } = useMemo(() => {
    const markers: MapMarker[] = [];
    const lines: MapLine[] = [];
    if (!data) return { markers, lines };
    if (data.depot) markers.push({ id: "depot", lat: data.depot.lat, lng: data.depot.lng, kind: "depot", title: "Depot", subtitle: data.depotPostcode });

    for (const r of data.routes) {
      if (focus && r.driverId !== focus) continue;
      const colour = colourFor.get(r.id)!;
      const pts: [number, number][] = data.depot ? [[data.depot.lat, data.depot.lng]] : [];
      r.orders.forEach((o, i) => {
        if (o.latitude == null || o.longitude == null) return;
        pts.push([o.latitude, o.longitude]);
        const done = o.status === "DELIVERED" || o.status === "FAILED";
        markers.push({
          id: o.id,
          lat: o.latitude,
          lng: o.longitude,
          label: String(o.deliverySequence ?? i + 1),
          color: done || o.status === "OUT_FOR_DELIVERY" ? statusStyle(o.status).hex : colour,
          kind: "stop",
          title: `${o.deliverySequence ?? i + 1}. ${o.customerName} — ${STATUS_LABELS[o.status]}`,
          subtitle: `${o.postcode} · ${o.trackingNumber}`,
        });
      });
      const road = roadPaths[r.id];
      lines.push({ id: r.id, points: road || pts, color: colour, dashed: !road || !r.startedAt });
    }

    for (const d of data.drivers) {
      if (focus && d.id !== focus) continue;
      if (d.lastLat != null && d.lastLng != null && isLive(d.lastLocationAt)) {
        markers.push({ id: `van-${d.id}`, lat: d.lastLat, lng: d.lastLng, kind: "van", title: d.name, subtitle: `updated ${timeAgo(d.lastLocationAt)}` });
      }
    }
    return { markers, lines };
  }, [data, focus, colourFor, roadPaths]);

  if (!data) return <PageLoader />;

  const driverRows = data.drivers
    .map((d) => {
      const routes = data.routes.filter((r) => r.driverId === d.id);
      const stops = routes.flatMap((r) => r.orders);
      const done = stops.filter((o) => o.status === "DELIVERED" || o.status === "FAILED").length;
      const next = stops.find((o) => o.status === "OUT_FOR_DELIVERY") || stops.find((o) => !["DELIVERED", "FAILED"].includes(o.status));
      return { d, routes, stops, done, next, live: isLive(d.lastLocationAt) };
    })
    .filter((x) => x.routes.length > 0 || x.live)
    .sort((a, b) => Number(b.live) - Number(a.live) || b.stops.length - a.stops.length);

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Live Map"
        subtitle={updated ? `Updated ${updated.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · refreshes every 20s` : undefined}
        actions={
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm shadow-card focus:ring-2 focus:ring-brand-500 outline-none"
          />
        }
      />

      <div className="grid lg:grid-cols-[340px_1fr] gap-4 lg:gap-6">
        <div className="space-y-3 order-2 lg:order-1 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto lg:pr-1">
          {focus && (
            <button onClick={() => setFocus(null)} className="w-full text-sm font-semibold text-brand-700 bg-brand-50 border border-brand-100 rounded-lg py-2">
              ← Show all drivers
            </button>
          )}
          {driverRows.length === 0 ? (
            <EmptyState icon={ICON.truck} title="Nothing on the road" text="Routes for this day and drivers sharing their location will appear here." />
          ) : (
            driverRows.map(({ d, routes, stops, done, next, live }) => {
              const colour = routes[0] ? colourFor.get(routes[0].id) : "#94a3b8";
              return (
                <button
                  key={d.id}
                  onClick={() => setFocus(focus === d.id ? null : d.id)}
                  className={`w-full text-left bg-white rounded-xl border p-4 shadow-card hover:shadow-card-hover transition-all ${
                    focus === d.id ? "border-brand-300 ring-2 ring-brand-100" : "border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-10 rounded-full flex-shrink-0" style={{ background: colour }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 truncate">{d.name}</p>
                        <span className={`text-[11px] font-semibold flex items-center gap-1 ${live ? "text-brand-700" : "text-slate-400"}`}>
                          <span className={`w-2 h-2 rounded-full ${live ? "bg-brand-600 animate-pulse" : "bg-slate-300"}`} />
                          {live ? "Live" : d.lastLocationAt ? timeAgo(d.lastLocationAt) : "Offline"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {routes.map((r) => r.name).join(", ") || "No route"}
                        {routes[0]?.vehicle ? ` · ${routes[0].vehicle.registration}` : ""}
                      </p>
                    </div>
                  </div>
                  {stops.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 mt-3">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-brand-600 rounded-full" style={{ width: `${(done / stops.length) * 100}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-slate-700 tabular-nums">
                          {done}/{stops.length}
                        </span>
                      </div>
                      {next && (
                        <p className="text-xs text-slate-600 mt-2 flex items-center gap-1.5">
                          <Icon d={ICON.pin} className="w-3.5 h-3.5 text-signal-600 flex-shrink-0" />
                          <span className="truncate">
                            Next: <b>{next.customerName}</b>, {next.postcode}
                          </span>
                        </p>
                      )}
                    </>
                  )}
                </button>
              );
            })
          )}
          <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs text-slate-500 space-y-1.5">
            <p className="font-semibold text-slate-700">Key</p>
            <div className="grid grid-cols-3 gap-2">
              <p className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-brand-600" /> Delivered</p>
              <p className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500" /> Failed</p>
              <p className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-signal-500" /> Next stop</p>
            </div>
            <p>A dotted line means the van hasn&apos;t set off yet. Vans appear while the driver has the app open.</p>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <LiveMap markers={markers} lines={lines} fitKey={`${date}-${focus}-${data.routes.length}`} className="h-[55vh] lg:h-[calc(100vh-180px)] rounded-xl border border-slate-200 shadow-card" />
        </div>
      </div>
    </div>
  );
}
