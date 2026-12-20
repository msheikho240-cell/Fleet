"use client";

import { useCallback, useEffect, useState } from "react";
import { api, btnPrimary, btnSecondary, EmptyState, Field, ICON, Icon, inputCls, Modal, PageHeader, PageLoader } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

interface Vehicle {
  id: string;
  registration: string;
  make: string;
  model: string;
  active: boolean;
  _count: { routes: number };
}

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ registration: "", make: "", model: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ vehicles: Vehicle[] }>("/api/vehicles?all=1")
      .then((d) => setVehicles(d.vehicles))
      .catch((e) => toast(e.message, "error"));
  }, []);

  useEffect(load, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/api/vehicles", { method: "POST", json: form });
      toast(`${form.registration.toUpperCase()} added`);
      setAdding(false);
      setForm({ registration: "", make: "", model: "" });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (v: Vehicle) => {
    try {
      await api(`/api/vehicles/${v.id}`, { method: "PATCH", json: { active: !v.active } });
      toast(v.active ? `${v.registration} retired` : `${v.registration} back in service`);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    }
  };

  if (!vehicles) return <PageLoader />;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Vehicles"
        subtitle={`${vehicles.filter((v) => v.active).length} vans in service`}
        actions={
          <button onClick={() => setAdding(true)} className={btnPrimary}>
            <Icon d={ICON.plus} className="w-4 h-4" strokeWidth={2} /> Add van
          </button>
        }
      />

      {vehicles.length === 0 ? (
        <EmptyState icon={ICON.truck} title="No vans yet" text="Add your vans so you can pick one when planning a route." />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {vehicles.map((v) => (
            <div key={v.id} className={`bg-white rounded-2xl border p-5 shadow-card ${v.active ? "border-slate-200" : "border-slate-100 opacity-60"}`}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center">
                    <Icon d={ICON.truck} className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    {/* UK number-plate look */}
                    <p className="inline-block font-mono font-bold text-slate-900 bg-yellow-300 border border-yellow-500 rounded px-2 py-0.5 tracking-wider text-sm">{v.registration}</p>
                    <p className="text-sm text-slate-500 mt-1">
                      {v.make} {v.model}
                    </p>
                  </div>
                </div>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${v.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                  {v.active ? "In service" : "Retired"}
                </span>
              </div>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
                <p className="text-xs text-slate-500">{v._count.routes} routes driven</p>
                <button onClick={() => toggle(v)} className="text-xs font-semibold text-slate-600 hover:text-slate-900">
                  {v.active ? "Retire" : "Put back in service"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {adding && (
        <Modal title="Add van" icon={ICON.truck} onClose={() => setAdding(false)}>
          <form onSubmit={add} className="space-y-3">
            <Field label="Registration *">
              <input value={form.registration} onChange={(e) => setForm({ ...form, registration: e.target.value })} className={`${inputCls} uppercase font-mono`} required placeholder="AB12 CDE" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Make *">
                <input value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} className={inputCls} required placeholder="Mercedes" />
              </Field>
              <Field label="Model *">
                <input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={inputCls} required placeholder="Sprinter" />
              </Field>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setAdding(false)} className={btnSecondary}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={btnPrimary}>
                {saving ? "Adding…" : "Add van"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
