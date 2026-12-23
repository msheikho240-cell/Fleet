"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration, kmToMiles } from "@/lib/route-math";
import { localDateKey } from "@/lib/dates";
import { formatMoney, isDone, STATUS_LABELS } from "@/lib/tracking";
import { api, btnPrimary, btnSecondary, Field, ICON, Icon, inputCls, Modal, Spinner, StatusBadge } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import type { Driver, Vehicle } from "./types";

interface Stop {
  id: string;
  trackingNumber: string;
  externalRef?: string | null;
  status: string;
  customerName: string;
  postcode: string;
  deliveryAddress: string;
  description: string | null;
  deliverySequence: number | null;
  amountToCollect?: number | null;
  services: { name: string; price: number }[];
}

interface RouteData {
  id: string;
  name: string;
  date: string;
  startedAt: string | null;
  driver: { id: string; name: string };
  vehicleId?: string | null;
  vehicle: { registration: string } | null;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  orders: Stop[];
}

/**
 * Change a planned route: add Pending orders, take stops off (back to Pending),
 * drag to reorder, or move it to another driver, van or day.
 */
export default function RouteEditor({ routeId, onClose, onSaved }: { routeId: string; onClose: () => void; onSaved: () => void }) {
  const [route, setRoute] = useState<RouteData | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [pending, setPending] = useState<Stop[]>([]);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [driverId, setDriverId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [stops, setStops] = useState<Stop[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [optimising, setOptimising] = useState(false);
  const dragItem = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);

  useEffect(() => {
    Promise.all([
      api<{ route: RouteData & { vehicle: { registration: string } | null } }>(`/api/routes/${routeId}`),
      api<{ drivers: Driver[] }>("/api/drivers"),
      api<{ vehicles: Vehicle[] }>("/api/vehicles"),
      api<{ orders: Stop[] }>("/api/orders?status=PENDING&limit=300"),
    ])
      .then(([r, d, v, p]) => {
        setRoute(r.route);
        setName(r.route.name);
        setDate(localDateKey(new Date(r.route.date)));
        setDriverId(r.route.driver.id);
        setVehicles(v.vehicles);
        setVehicleId(r.route.vehicleId || "");
        setDrivers(d.drivers.filter((x) => x.active || x.id === r.route.driver.id));
        setStops(r.route.orders.filter((o) => !isDone(o.status)));
        setPending(p.orders);
      })
      .catch((e) => toast(e instanceof Error ? e.message : "Could not load the route", "error"));
  }, [routeId]);

  const done = useMemo(() => (route ? route.orders.filter((o) => isDone(o.status)) : []), [route]);
  const originalOpen = useMemo(() => (route ? route.orders.filter((o) => !isDone(o.status)).map((o) => o.id) : []), [route]);
  const removedCount = originalOpen.filter((id) => !stops.some((s) => s.id === id)).length;
  const addedCount = stops.filter((s) => !originalOpen.includes(s.id)).length;

  const available = useMemo(() => {
    const onList = new Set(stops.map((s) => s.id));
    const q = search.trim().toLowerCase();
    return pending
      .filter((o) => !onList.has(o.id))
      .filter(
        (o) =>
          !q ||
          o.customerName.toLowerCase().includes(q) ||
          o.postcode.toLowerCase().replace(/\s/g, "").includes(q.replace(/\s/g, "")) ||
          o.trackingNumber.toLowerCase().includes(q) ||
          (o.externalRef || "").toLowerCase().includes(q) ||
          (o.description || "").toLowerCase().includes(q)
      );
  }, [pending, stops, search]);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= stops.length) return;
    setStops((list) => {
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const removeStop = (id: string) => {
    const s = stops.find((x) => x.id === id);
    setStops((list) => list.filter((x) => x.id !== id));
    // A stop that was on the route goes back to the Pending list here too, so it can be re-added
    if (s && originalOpen.includes(id)) setPending((p) => [{ ...s, status: "PENDING" }, ...p.filter((x) => x.id !== id)]);
  };

  const addPicked = () => {
    const add = pending.filter((o) => picked.includes(o.id));
    setStops((list) => [...list, ...add]);
    setPicked([]);
  };

  const optimise = async () => {
    if (stops.length < 2) return;
    setOptimising(true);
    try {
      const r = await api<{ order: string[] }>("/api/routes/optimise", { method: "POST", json: { orderIds: stops.map((s) => s.id), optimise: true } });
      const byId = new Map(stops.map((s) => [s.id, s]));
      setStops(r.order.map((id) => byId.get(id)!).filter(Boolean));
      toast("Stops put in the best order");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not work out the best order", "error");
    } finally {
      setOptimising(false);
    }
  };

  const save = async () => {
    if (!route) return;
    setBusy(true);
    try {
      const res = await api<{ deleted?: boolean; added?: number; removed?: number; distanceKm?: number | null; estimatedMinutes?: number | null }>(
        `/api/routes/${route.id}`,
        {
          method: "PATCH",
          json: { name: name.trim() || route.name, date, driverId, vehicleId: vehicleId || null, stops: stops.map((s) => s.id) },
        }
      );
      if (res.deleted) toast("Route removed. Its orders are back in Pending");
      else {
        const parts = [res.added ? `${res.added} added` : "", res.removed ? `${res.removed} back to Pending` : ""].filter(Boolean);
        toast(`Route saved${parts.length ? ` · ${parts.join(" · ")}` : ""}`);
      }
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save the route", "error");
      setBusy(false);
    }
  };

  const toCollect = stops.reduce((s, o) => s + (o.amountToCollect || 0), 0);

  return (
    <Modal title="Edit route" icon={ICON.pencil} onClose={onClose} wide>
      {!route ? (
        <div className="py-16 flex justify-center">
          <Spinner className="w-6 h-6 text-brand-600" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Field label="Route name">
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Day">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Driver">
              <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className={inputCls}>
                {drivers.map((d) => (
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
                    {v.registration} {v.make} {v.model}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {driverId !== route.driver.id && (
            <p className="text-sm bg-signal-100 border border-signal-300 rounded-lg px-3 py-2">
              The open stops move to {drivers.find((d) => d.id === driverId)?.name}. Finished stops stay with {route.driver.name}.
            </p>
          )}

          {/* Stops */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <p className="text-sm font-bold text-slate-800">
                Stops <span className="font-normal text-slate-500">· drag to change the order</span>
              </p>
              <button type="button" onClick={optimise} disabled={optimising || stops.length < 2} className={`${btnSecondary} !py-1.5 !text-xs`}>
                {optimising ? <Spinner className="w-3.5 h-3.5" /> : <Icon d={ICON.bolt} className="w-3.5 h-3.5" />} Best order
              </button>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
              {done.map((o, i) => (
                <div key={o.id} className="flex items-center gap-3 px-3 py-2.5 border-b border-slate-100 bg-slate-50/70 text-slate-500">
                  <span className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-200 text-xs font-bold">{i + 1}</span>
                  <span className="flex-1 min-w-0 text-sm truncate">
                    {o.customerName} · {o.postcode}
                  </span>
                  <span className="text-[11px] font-semibold">{STATUS_LABELS[o.status]}</span>
                </div>
              ))}
              {stops.length === 0 && (
                <p className="px-4 py-6 text-sm text-slate-500 text-center">
                  No stops left to do. {done.length ? "Add orders below, or save to close the route." : "Saving will remove this route."}
                </p>
              )}
              {stops.map((o, index) => {
                const isNew = !originalOpen.includes(o.id);
                return (
                  <div
                    key={o.id}
                    draggable
                    onDragStart={() => (dragItem.current = index)}
                    onDragEnter={() => (dragOver.current = index)}
                    onDragEnd={() => {
                      if (dragItem.current !== null && dragOver.current !== null) move(dragItem.current, dragOver.current);
                      dragItem.current = dragOver.current = null;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    className={`flex items-center gap-3 px-3 py-2.5 border-b border-slate-100 last:border-0 cursor-grab active:cursor-grabbing ${isNew ? "bg-brand-50/60" : "hover:bg-slate-50"}`}
                  >
                    <span className="w-7 h-7 flex-shrink-0 flex items-center justify-center rounded-full bg-brand-700 text-white text-xs font-bold tabular">
                      {done.length + index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900">{o.customerName}</span>
                        <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{o.postcode}</span>
                        {isNew && <span className="text-[10px] font-bold text-brand-700">New</span>}
                        {o.amountToCollect ? <span className="text-[10px] font-bold bg-signal-100 text-signal-700 px-1.5 py-0.5 rounded">Collect {formatMoney(o.amountToCollect)}</span> : null}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{o.description || o.deliveryAddress}</p>
                    </div>
                    {!isNew && <StatusBadge status={o.status} size="sm" />}
                    <div className="flex items-center">
                      <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} className="w-7 h-7 rounded text-slate-400 hover:text-ink disabled:opacity-20" aria-label="Move up">
                        ▲
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, index + 1)}
                        disabled={index === stops.length - 1}
                        className="w-7 h-7 rounded text-slate-400 hover:text-ink disabled:opacity-20"
                        aria-label="Move down"
                      >
                        ▼
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStop(o.id)}
                        className="ml-1 px-2 h-7 rounded text-xs font-semibold text-red-600 hover:bg-red-50"
                        title={isNew ? "Don't add" : "Take off this route (back to Pending)"}
                      >
                        {isNew ? "Undo" : "Remove"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add orders */}
          <div>
            <p className="text-sm font-bold text-slate-800 mb-2">Add orders from Pending</p>
            <div className="flex gap-2 mb-2">
              <div className="relative flex-1">
                <Icon d={ICON.search} className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, postcode, order no. or tracking"
                  className={`${inputCls} pl-9`}
                />
              </div>
              <button type="button" onClick={addPicked} disabled={!picked.length} className={btnSecondary}>
                <Icon d={ICON.plus} className="w-4 h-4" /> Add {picked.length || ""}
              </button>
            </div>
            <div className="border border-slate-200 rounded-xl max-h-[200px] overflow-y-auto">
              {available.length === 0 ? (
                <p className="px-4 py-5 text-sm text-slate-500 text-center">{search ? "No Pending orders match." : "Nothing waiting in Pending."}</p>
              ) : (
                available.map((o) => (
                  <label key={o.id} className="flex items-center gap-3 px-3 py-2 border-b border-slate-100 last:border-0 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={picked.includes(o.id)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, o.id] : p.filter((x) => x !== o.id)))}
                      className="rounded border-slate-300 text-brand-600"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="text-sm font-semibold text-slate-900">{o.customerName}</span>{" "}
                      <span className="font-mono text-[10px] text-slate-500">{o.postcode}</span>
                      <span className="block text-xs text-slate-500 truncate">
                        {o.trackingNumber}
                        {o.externalRef ? ` · No. ${o.externalRef}` : ""}
                        {o.description ? ` · ${o.description}` : ""}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
            <p className="text-sm text-slate-600">
              {done.length + stops.length} stops
              {addedCount ? ` · ${addedCount} new` : ""}
              {removedCount ? ` · ${removedCount} back to Pending` : ""}
              {toCollect > 0 ? ` · collect ${formatMoney(toCollect)}` : ""}
              {route.distanceKm != null && !addedCount && !removedCount && ` · ${kmToMiles(route.distanceKm).toFixed(0)} mi`}
              {route.estimatedMinutes != null && !addedCount && !removedCount && ` · ~${formatDuration(route.estimatedMinutes)}`}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className={btnSecondary}>
                Cancel
              </button>
              <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
                {busy && <Spinner className="w-4 h-4 text-white" />} Save route
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
