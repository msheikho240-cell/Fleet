"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { isLive, timeAgo } from "@/lib/dates";
import { api, btnPrimary, btnSecondary, EmptyState, Field, ICON, Icon, inputCls, Modal, PageHeader, PageLoader } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

interface Driver {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
  createdAt: string;
  lastLocationAt: string | null;
}

export default function DriversPage() {
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState<Driver | null>(null);
  const [host, setHost] = useState("");

  useEffect(() => setHost(window.location.host), []);

  const [editFor, setEditFor] = useState<Driver | null>(null);
  const load = useCallback(() => {
    api<{ drivers: Driver[] }>("/api/drivers")
      .then((d) => setDrivers(d.drivers))
      .catch((e) => toast(e.message, "error"));
  }, []);

  useEffect(load, [load]);

  const toggle = async (d: Driver) => {
    try {
      await api(`/api/drivers/${d.id}`, { method: "PATCH", json: { active: !d.active } });
      toast(d.active ? `${d.name} deactivated — they can no longer sign in` : `${d.name} reactivated`);
      load();
    } catch (e) {
      const err = e as Error & { upgrade?: boolean };
      toast(err.message, "error");
    }
  };

  if (!drivers) return <PageLoader />;
  const active = drivers.filter((d) => d.active).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Drivers"
        subtitle={`${active} active driver${active === 1 ? "" : "s"}`}
        actions={
          <button onClick={() => setAdding(true)} className={btnPrimary}>
            <Icon d={ICON.plus} className="w-4 h-4" strokeWidth={2} /> Add driver
          </button>
        }
      />

      <div className="bg-brand-50 border border-brand-100 text-brand-900 rounded-xl px-5 py-4 mb-6 text-sm flex gap-3">
        <Icon d={ICON.phone} className="w-5 h-5 text-brand-500 flex-shrink-0 mt-0.5" />
        <p>
          Drivers sign in on their phone at <b>{host}/login</b>, then use <b>Add to Home Screen</b> to install it
          like an app. While it&apos;s open, their van shows on the Live Map and customers see how many stops away they are.
        </p>
      </div>

      {drivers.length === 0 ? (
        <EmptyState icon={ICON.users} title="No drivers yet" text="Add your first driver — they'll get their own login for the driver app." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  {["Driver", "Phone", "Location", "Status", ""].map((h) => (
                    <th key={h} className="p-4 text-left font-semibold text-slate-500 text-xs">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => {
                  const live = isLive(d.lastLocationAt);
                  return (
                    <tr key={d.id} className={`border-b border-slate-100 last:border-0 ${d.active ? "" : "opacity-50"}`}>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <div className="w-10 h-10 rounded-full bg-ink-700 flex items-center justify-center text-white font-bold">
                              {d.name.charAt(0).toUpperCase()}
                            </div>
                            {live && <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-brand-600 ring-2 ring-white" />}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{d.name}</p>
                            <p className="text-xs text-slate-500">{d.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-slate-600">{d.phone ? <a href={`tel:${d.phone}`} className="hover:text-brand-600">{d.phone}</a> : "—"}</td>
                      <td className="p-4">
                        {live ? (
                          <Link href="/admin/live" className="text-brand-700 font-semibold text-xs">
                            ● Live now
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">{d.lastLocationAt ? `Last seen ${timeAgo(d.lastLocationAt)}` : "Never shared"}</span>
                        )}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${d.active ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-500"}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${d.active ? "bg-brand-600" : "bg-slate-400"}`} />
                          {d.active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <button onClick={() => setEditFor(d)} className="text-xs font-semibold text-slate-500 hover:text-slate-900 mr-4">
                          Edit
                        </button>
                        <button onClick={() => setResetFor(d)} className="text-xs font-semibold text-slate-500 hover:text-slate-900 mr-4">
                          Reset password
                        </button>
                        <button onClick={() => toggle(d)} className="text-xs font-semibold text-slate-500 hover:text-slate-900">
                          {d.active ? "Deactivate" : "Reactivate"}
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

      {adding && <AddDriverModal onClose={() => setAdding(false)} onSaved={load} />}
      {editFor && (
        <EditDriverModal
          driver={editFor}
          onClose={() => setEditFor(null)}
          onSaved={() => {
            setEditFor(null);
            load();
          }}
        />
      )}
      {resetFor && <ResetPasswordModal driver={resetFor} onClose={() => setResetFor(null)} />}
    </div>
  );
}

function AddDriverModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [upgrade, setUpgrade] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api("/api/drivers", { method: "POST", json: { ...form, phone: form.phone || undefined } });
      toast(`${form.name} added — share their email and password with them`);
      onSaved();
      onClose();
    } catch (err) {
      const e2 = err as Error & { upgrade?: boolean };
      setError(e2.message);
      setUpgrade(!!e2.upgrade);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title="Add driver" subtitle="They'll sign in to the driver app with these details" icon={ICON.users} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Full name *">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} required />
        </Field>
        <Field label="Email (login) *">
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Password *" hint="At least 6 characters">
            <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} required minLength={6} autoComplete="new-password" />
          </Field>
          <Field label="Phone">
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
          </Field>
        </div>
        {error && (
          <div className="bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg text-sm">
            {error}{" "}
            {upgrade && (
              <Link href="/admin/settings?tab=billing" className="font-semibold underline">
                See plans
              </Link>
            )}
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className={btnPrimary}>
            {loading ? "Adding…" : "Add driver"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ driver, onClose }: { driver: Driver; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api(`/api/drivers/${driver.id}`, { method: "PATCH", json: { password } });
      toast(`Password changed for ${driver.name}`);
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title={`New password for ${driver.name}`} icon={ICON.key} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" hint="At least 6 characters — tell the driver in person or by text">
          <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} required minLength={6} autoComplete="new-password" />
        </Field>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className={btnPrimary}>
            {loading ? "Saving…" : "Set password"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditDriverModal({ driver, onClose, onSaved }: { driver: Driver; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: driver.name, email: driver.email, phone: driver.phone || "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api(`/api/drivers/${driver.id}`, {
        method: "PATCH",
        json: { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || null },
      });
      toast(form.email.trim().toLowerCase() !== driver.email.toLowerCase() ? `Saved. ${form.name} now signs in with ${form.email.trim()}` : "Driver saved");
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title={`Edit ${driver.name}`} icon={ICON.users} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} required />
        </Field>
        <Field label="Login email" hint="The driver signs in with this. Their password stays the same.">
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} required />
        </Field>
        <Field label="Phone">
          <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
        </Field>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className={btnPrimary}>
            {loading ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
