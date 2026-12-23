"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BASE_STOP_MINUTES, formatDuration, kmToMiles, routeStats, serviceMinutes, type GeoStop, type LatLng } from "@/lib/route-math";
import { localDateKey } from "@/lib/dates";
import { formatDay, formatMoney } from "@/lib/tracking";
import { dayKeyOf } from "@/lib/due";
import { api, btnSecondary, btnSuccess, Field, ICON, Icon, inputCls, Modal, Spinner } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import type { Driver, Order, Vehicle } from "./types";
import type { MapLine, MapMarker } from "@/components/map/LiveMap";
import { useRoadPath } from "@/components/map/useRoadPath";

const LiveMap = dynamic(() => import("@/components/map/LiveMap"), { ssr: false });

interface OptimiseResult {
  depot: LatLng | null;
  depotPostcode: string;
  stops: GeoStop[];
  order: string[];
  missing: string[];
  before: { distanceKm: number; totalMinutes: number };
  after: { distanceKm: number; totalMinutes: number };
  road: { distanceKm: number; minutes: number } | null;
  usedRoads?: boolean;
}

function clock(start: string, plusMinutes: number) {
  const [h, m] = start.split(":").map(Number);
  const t = new Date();
  t.setHours(h || 8, m || 0, 0, 0);
  t.setMinutes(t.getMinutes() + Math.round(plusMinutes));
  return t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export default function RoutePlanner({
  orders,
  drivers,
  vehicles,
  onClose,
  onCreated,
}: {
  orders: Order[];
  drivers: Driver[];
  vehicles: Vehicle[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState(`Route ${new Date().toLocaleDateString("en-GB")}`);
  const [date, setDate] = useState(localDateKey());
  const [startTime, setStartTime] = useState("08:00");
  const [driverId, setDriverId] = useState("");
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || "");
  const [list, setList] = useState<Order[]>(orders);
  const [depot, setDepot] = useState<LatLng | null>(null);
  const [depotPostcode, setDepotPostcode] = useState("");
  const [stops, setStops] = useState<Map<string, GeoStop>>(new Map());
  const [locating, setLocating] = useState(true);
  const [optimising, setOptimising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);
  const dragItem = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const applyGeo = (res: OptimiseResult) => {
    setDepot(res.depot);
    setDepotPostcode(res.depotPostcode);
    setStops(new Map(res.stops.map((s) => [s.id, s])));
  };

  // Locate every stop when the planner opens (keeps the order the admin picked)
  useEffect(() => {
    api<OptimiseResult>("/api/routes/optimise", { method: "POST", json: { orderIds: orders.map((o) => o.id), optimise: false } })
      .then(applyGeo)
      .catch(() => toast("Couldn't look up postcodes — the map may be incomplete", "error"))
      .finally(() => setLocating(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const optimise = async () => {
    setOptimising(true);
    try {
      const res = await api<OptimiseResult>("/api/routes/optimise", { method: "POST", json: { orderIds: list.map((o) => o.id) } });
      applyGeo(res);
      const byId = new Map(list.map((o) => [o.id, o]));
      setList(res.order.map((id) => byId.get(id)!).filter(Boolean));
      const saved = kmToMiles(res.before.distanceKm - (res.road?.distanceKm ?? res.after.distanceKm));
      toast(saved > 0.5 ? `Optimised — saves about ${saved.toFixed(1)} miles` : "Route is already in the best order");
      if (res.missing.length) toast(`${res.missing.length} postcode(s) couldn't be found — they're at the end`, "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not optimise", "error");
    } finally {
      setOptimising(false);
    }
  };

  const stats = useMemo(
    () =>
      routeStats(
        depot,
        list.map((o) => {
          const s = stops.get(o.id);
          return s ? { ...s, extraMinutes: serviceMinutes(o.services) } : null;
        })
      ),
    [depot, list, stops]
  );
  const routePoints = useMemo(() => {
    const pts: [number, number][] = [];
    if (depot) pts.push([depot.lat, depot.lng]);
    list.forEach((o) => {
      const s = stops.get(o.id);
      if (s) pts.push([s.lat, s.lng]);
    });
    return pts;
  }, [depot, list, stops]);
  const road = useRoadPath(routePoints, !!depot);

  // Arrival times: real road legs when available, straight-line estimate otherwise
  const legById = useMemo(() => {
    const m = new Map(stats.legs.map((l) => [l.id, l]));
    if (road && road.legs.length === stats.legs.length) {
      let clockMin = 0;
      stats.legs.forEach((l, i) => {
        clockMin += road.legs[i].minutes;
        m.set(l.id, { ...l, km: road.legs[i].km, driveMinutes: road.legs[i].minutes, arriveAfterMinutes: clockMin });
        const order = list.find((o) => o.id === l.id);
        clockMin += BASE_STOP_MINUTES + serviceMinutes(order?.services);
      });
    }
    return m;
  }, [stats, road, list]);
  const totals = road
    ? { distanceKm: road.distanceKm, driveMinutes: road.minutes, totalMinutes: road.minutes + stats.stopMinutes }
    : { distanceKm: stats.distanceKm, driveMinutes: stats.driveMinutes, totalMinutes: stats.totalMinutes };

  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = [];
    if (depot) m.push({ id: "depot", lat: depot.lat, lng: depot.lng, kind: "depot", title: "Depot", subtitle: depotPostcode });
    list.forEach((o, i) => {
      const s = stops.get(o.id);
      if (s)
        m.push({
          id: o.id,
          lat: s.lat,
          lng: s.lng,
          label: String(i + 1),
          color: highlight === o.id ? "#f5b400" : "#0b7a5c",
          title: `${i + 1}. ${o.customerName}`,
          subtitle: `${o.postcode}${o.description ? " · " + o.description : ""}`,
        });
    });
    return m;
  }, [depot, depotPostcode, list, stops, highlight]);

  const lines: MapLine[] = useMemo(
    () => [road ? { id: "route", points: road.path, color: "#0b7a5c" } : { id: "route", points: routePoints, color: "#0b7a5c", dashed: true }],
    [road, routePoints]
  );

  const fitKey = useMemo(() => Array.from(stops.keys()).sort().join(",") + (depot ? "d" : ""), [stops, depot]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length || from === to) return;
    const items = [...list];
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    setList(items);
  };

  const remove = (id: string) => setList((prev) => prev.filter((o) => o.id !== id));

  const totalValue = list.reduce((sum, o) => sum + (o.sellingPrice || 0) + o.services.reduce((a, s) => a + (s.price || 0), 0), 0);
  const totalServices = list.reduce((sum, o) => sum + o.services.length, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverId || list.length === 0) return;
    setSaving(true);
    setError("");
    try {
      await api("/api/routes", {
        method: "POST",
        json: {
          name,
          date,
          driverId,
          vehicleId: vehicleId || undefined,
          orderSequence: list.map((o, idx) => ({ id: o.id, deliverySequence: idx + 1 })),
        },
      });
      toast(`Route created with ${list.length} stops`);
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the route");
    } finally {
      setSaving(false);
    }
  };

  const activeDrivers = drivers.filter((d) => d.active);

  return (
    <Modal title="Route Planner" subtitle={`${list.length} stops · starts at depot ${depotPostcode || "…"}`} icon={ICON.map} onClose={onClose} xl>
      <form onSubmit={handleCreate} className="grid lg:grid-cols-5 gap-6">
        {/* Map */}
        <div className="lg:col-span-2 lg:order-2">
          <div className="lg:sticky lg:top-4 space-y-3">
            <LiveMap
              markers={markers}
              lines={lines}
              fitKey={fitKey}
              onMarkerClick={(id) => {
                if (id === "depot") return;
                setHighlight(id);
                rowRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              className="h-64 lg:h-[440px] rounded-xl border border-slate-200"
            />
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: road ? "Road distance" : "Distance (est.)", value: stats.located ? `${kmToMiles(totals.distanceKm).toFixed(1)} mi` : "—" },
                { label: "Driving", value: stats.located ? formatDuration(totals.driveMinutes) : "—" },
                { label: "Last drop ~", value: stats.located ? clock(startTime, totals.totalMinutes) : "—" },
              ].map((s) => (
                <div key={s.label} className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2.5 text-center">
                  <p className="text-base font-bold text-slate-900">{s.value}</p>
                  <p className="text-[11px] text-slate-500 font-medium">{s.label}</p>
                </div>
              ))}
            </div>
            <button type="button" onClick={optimise} disabled={optimising || locating || list.length < 2} className={`${btnSecondary} w-full !border-brand-200 !text-brand-700`}>
              {optimising ? <Spinner className="w-4 h-4 text-brand-600" /> : <Icon d={ICON.bolt} className="w-4 h-4" />}
              {optimising ? "Finding the best order…" : "Optimise route automatically"}
            </button>
            <p className="text-[11px] text-slate-400 text-center">
              {road ? "Distances and times follow the road network and include time on site." : "Finding the road route… showing a straight-line estimate."}
              {locating && " Locating postcodes…"}
            </p>
          </div>
        </div>

        {/* Details + sequence */}
        <div className="lg:col-span-3 lg:order-1">
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="col-span-2">
              <Field label="Route name">
                <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} required />
              </Field>
            </div>
            <Field label="Driver *">
              <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className={inputCls} required>
                <option value="">Select driver…</option>
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Van">
              <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className={inputCls}>
                <option value="">No van</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration} — {v.make} {v.model}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Route date">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} required />
            </Field>
            <Field label="Leaves depot at">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} />
            </Field>
          </div>

          <LateWarning orders={list} routeDay={date} />

          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-500">Delivery order · drag to change</p>
            <div className="flex gap-2 text-xs">
              <span className="bg-brand-50 text-brand-800 border border-brand-100 rounded-lg px-2 py-1 font-semibold">{formatMoney(totalValue)}</span>
              {totalServices > 0 && (
                <span className="bg-violet-50 text-violet-700 border border-violet-100 rounded-lg px-2 py-1 font-semibold">{totalServices} services</span>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden mb-5 max-h-[420px] overflow-y-auto">
            {list.map((order, index) => {
              const leg = legById.get(order.id);
              const located = stops.has(order.id);
              return (
                <div
                  key={order.id}
                  ref={(el) => {
                    rowRefs.current[order.id] = el;
                  }}
                  draggable
                  onDragStart={() => (dragItem.current = index)}
                  onDragEnter={() => (dragOver.current = index)}
                  onDragEnd={() => {
                    if (dragItem.current !== null && dragOver.current !== null) move(dragItem.current, dragOver.current);
                    dragItem.current = dragOver.current = null;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlight(order.id)}
                  onMouseLeave={() => setHighlight(null)}
                  className={`flex items-center gap-3 px-3 sm:px-4 py-3 border-b border-slate-100 last:border-0 cursor-grab active:cursor-grabbing transition-colors ${
                    highlight === order.id ? "bg-signal-100/60" : "hover:bg-slate-50"
                  }`}
                >
                  <span className="inline-flex items-center justify-center w-7 h-7 flex-shrink-0 bg-brand-700 text-white rounded-full text-xs font-bold tabular">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-900">{order.customerName}</span>
                      <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{order.postcode}</span>
                      {!located && !locating && <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">not on map</span>}
                      <DueTag scheduledFor={order.scheduledFor} routeDay={date} />
                    </div>
                    <p className="text-xs text-slate-500 truncate">{order.deliveryAddress}</p>
                    {order.services.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {order.services.map((s, i) => (
                          <span key={i} className="px-1.5 py-0.5 bg-violet-50 text-violet-700 border border-violet-100 rounded-md text-[10px] font-semibold">
                            {s.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0 hidden sm:block">
                    <p className="text-sm font-bold text-slate-800">{leg ? clock(startTime, leg.arriveAfterMinutes) : "—"}</p>
                    <p className="text-[10px] text-slate-400">{leg ? `${kmToMiles(leg.km).toFixed(1)} mi` : ""}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row flex-shrink-0">
                    <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-20 text-slate-400" aria-label="Move up">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                      </svg>
                    </button>
                    <button type="button" onClick={() => move(index, index + 1)} disabled={index === list.length - 1} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-20 text-slate-400" aria-label="Move down">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    <button type="button" onClick={() => remove(order.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-slate-300 hover:text-red-500" aria-label="Remove from route">
                      <Icon d={ICON.close} className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg text-sm">{error}</div>}

          <div className="flex gap-3 justify-end">
            <button type="button" onClick={onClose} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving || !driverId || list.length === 0} className={btnSuccess}>
              {saving ? "Creating…" : `Create route (${list.length} stops)`}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/** "Due Tue 22 Dec" next to a stop; red when the route runs after that day. */
export function DueTag({ scheduledFor, routeDay }: { scheduledFor: string | null | undefined; routeDay: string }) {
  const due = dayKeyOf(scheduledFor);
  if (!due) return null;
  const late = due < routeDay;
  return (
    <span
      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${late ? "bg-red-600 text-white" : due === routeDay ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-600"}`}
      title={late ? "The route runs after the customer's delivery date" : "Customer's delivery date"}
    >
      Due {formatDay(due)}
    </span>
  );
}

/** Warns when some orders on the route were due before the route's day. */
export function LateWarning({ orders, routeDay }: { orders: { id: string; customerName: string; scheduledFor?: string | null }[]; routeDay: string }) {
  const late = orders.filter((o) => {
    const k = dayKeyOf(o.scheduledFor);
    return k && k < routeDay;
  });
  if (!late.length || !routeDay) return null;
  return (
    <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm" role="alert">
      <p className="font-bold">
        {late.length === 1 ? "1 order is" : `${late.length} orders are`} due before {formatDay(routeDay)}
      </p>
      <p className="text-xs mt-0.5">
        {late
          .slice(0, 4)
          .map((o) => `${o.customerName} (${formatDay(dayKeyOf(o.scheduledFor)!)})`)
          .join(", ")}
        {late.length > 4 ? ` and ${late.length - 4} more` : ""}. Pick an earlier route date, or agree new dates with these customers.
      </p>
    </div>
  );
}
