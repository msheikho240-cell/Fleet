"use client";

import { useEffect, useState } from "react";
import { localDateKey } from "@/lib/dates";
import { isDone } from "@/lib/tracking";
import { api, btnPrimary, btnSecondary, ICON, inputCls, Modal, Spinner } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import { LateWarning } from "./RoutePlanner";

interface RouteRow {
  id: string;
  name: string;
  date: string;
  startedAt: string | null;
  completedAt: string | null;
  driver: { name: string };
  vehicle: { registration: string } | null;
  orders: { id: string; status: string }[];
}

/** Put the selected Pending orders at the end of a route that already exists. */
export default function AddToRouteModal({
  orders,
  onClose,
  onDone,
}: {
  orders: { id: string; customerName: string; scheduledFor: string | null }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const orderIds = orders.map((o) => o.id);
  const [date, setDate] = useState(localDateKey());
  const [routes, setRoutes] = useState<RouteRow[] | null>(null);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRoutes(null);
    setChosen("");
    api<{ routes: RouteRow[] }>(`/api/routes?date=${date}`)
      .then((d) => setRoutes(d.routes))
      .catch((e) => toast(e instanceof Error ? e.message : "Could not load routes", "error"));
  }, [date]);

  const add = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      const r = await api<{ added: number }>(`/api/routes/${chosen}`, { method: "PATCH", json: { add: orderIds } });
      const route = routes?.find((x) => x.id === chosen);
      toast(`${r.added} order${r.added === 1 ? "" : "s"} added to ${route?.name || "the route"} (${route?.driver.name})`);
      onDone();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not add to the route", "error");
      setBusy(false);
    }
  };

  return (
    <Modal title={`Add ${orderIds.length} order${orderIds.length === 1 ? "" : "s"} to a route`} icon={ICON.map} onClose={onClose}>
      <div className="space-y-4">
        <label className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-700">
          Routes on
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} !w-auto`} />
        </label>

        <LateWarning orders={orders} routeDay={date} />

        {!routes ? (
          <div className="py-8 flex justify-center">
            <Spinner className="w-5 h-5 text-brand-600" />
          </div>
        ) : routes.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">No routes on this day. Use Plan route to make one.</p>
        ) : (
          <div className="space-y-2" role="radiogroup">
            {routes.map((r) => {
              const left = r.orders.filter((o) => !isDone(o.status)).length;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={chosen === r.id}
                  onClick={() => setChosen(r.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg border-2 ${chosen === r.id ? "border-ink bg-paper" : "border-slate-200 hover:border-slate-300"}`}
                >
                  <p className="font-semibold text-slate-900">
                    {r.name} <span className="font-normal text-slate-500">· {r.driver.name}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {r.orders.length} stops, {left} still to do
                    {r.vehicle ? ` · ${r.vehicle.registration}` : ""}
                    {r.completedAt ? " · finished (adding reopens it)" : r.startedAt ? " · on the road" : " · not started"}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <p className="text-xs text-slate-500">They go at the end of the route. Use Edit route on the Routes page to change the order.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="button" onClick={add} disabled={!chosen || busy} className={btnPrimary}>
            {busy && <Spinner className="w-4 h-4 text-white" />} Add to route
          </button>
        </div>
      </div>
    </Modal>
  );
}
