"use client";

import { useState } from "react";
import { localDateKey } from "@/lib/dates";
import { api, btnPrimary, btnSecondary, Field, ICON, Icon, inputCls, Modal, Spinner } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

const PLAN_OPTIONS = [
  { id: "TRIAL", label: "Free trial" },
  { id: "STARTER", label: "Starter" },
  { id: "PRO", label: "Pro" },
  { id: "BUSINESS", label: "Business" },
];

function inMonths(n: number) {
  const d = new Date();
  d.setMonth(d.getMonth() + n);
  return localDateKey(d);
}

/** Set up a new customer company and its first admin; shows the login details once to send them. */
export default function AddCompanyModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    companyName: "",
    adminName: "",
    adminEmail: "",
    phone: "",
    depotPostcode: "",
    trackingPrefix: "",
    plan: "TRIAL",
    trialDays: "14",
    paidUntil: inMonths(1),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ company: string; email: string; password: string; prefix: string } | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const trial = form.plan === "TRIAL";
      const res = await api<{ company: { name: string; prefix: string }; login: { email: string; password: string } }>("/api/platform/companies", {
        method: "POST",
        json: {
          companyName: form.companyName.trim(),
          adminName: form.adminName.trim(),
          adminEmail: form.adminEmail.trim(),
          phone: form.phone.trim() || undefined,
          depotPostcode: form.depotPostcode.trim() || undefined,
          trackingPrefix: form.trackingPrefix.trim() || undefined,
          plan: form.plan,
          trialDays: trial ? parseInt(form.trialDays) || 14 : undefined,
          paidUntil: !trial && form.paidUntil ? form.paidUntil : undefined,
        },
      });
      setCreated({ company: res.company.name, email: res.login.email, password: res.login.password, prefix: res.company.prefix });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the company");
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const loginUrl = `${window.location.origin}/login`;
    const message = `Your ${created.company} account is ready.\nSign in: ${loginUrl}\nEmail: ${created.email}\nTemporary password: ${created.password}\nPlease change your password in Settings after signing in.`;
    return (
      <Modal title="Company created" icon={ICON.check} onClose={onClose}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Send these details to the admin. The password is shown only now. They can change it in Settings → My account.
          </p>
          <div className="rounded-lg border border-slate-200 bg-paper p-4 text-sm space-y-1.5 font-mono">
            <p>Sign in: {loginUrl}</p>
            <p>Email: {created.email}</p>
            <p>
              Password: <b className="text-ink">{created.password}</b>
            </p>
            <p className="font-sans text-xs text-slate-500 pt-1">Tracking numbers start with {created.prefix}-</p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(message);
                toast("Login details copied");
              }}
              className={btnSecondary}
            >
              <Icon d={ICON.copy} className="w-4 h-4" /> Copy message
            </button>
            <button type="button" onClick={onClose} className={btnPrimary}>
              Done
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Add company" subtitle="A new customer with its own admin login and its own data" icon={ICON.building} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Field label="Company name *">
              <input value={form.companyName} onChange={set("companyName")} className={inputCls} required />
            </Field>
          </div>
          <Field label="Admin's name *">
            <input value={form.adminName} onChange={set("adminName")} className={inputCls} required />
          </Field>
          <Field label="Admin's email (their login) *">
            <input value={form.adminEmail} onChange={set("adminEmail")} type="email" className={inputCls} required />
          </Field>
          <Field label="Phone">
            <input value={form.phone} onChange={set("phone")} type="tel" className={inputCls} />
          </Field>
          <Field label="Depot postcode" hint="Where their vans start">
            <input value={form.depotPostcode} onChange={set("depotPostcode")} className={`${inputCls} uppercase placeholder:normal-case`} />
          </Field>
          <Field label="Tracking prefix" hint="2–5 letters. Empty = from the company name">
            <input value={form.trackingPrefix} onChange={set("trackingPrefix")} maxLength={5} className={`${inputCls} uppercase`} />
          </Field>
          <Field label="Plan">
            <select value={form.plan} onChange={set("plan")} className={inputCls}>
              {PLAN_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          {form.plan === "TRIAL" ? (
            <Field label="Trial length (days)">
              <input value={form.trialDays} onChange={set("trialDays")} type="number" min="1" max="365" className={inputCls} />
            </Field>
          ) : (
            <Field label="Paid until" hint="Service pauses 7 days after this unless you record another payment">
              <input value={form.paidUntil} onChange={set("paidUntil")} type="date" className={inputCls} />
            </Field>
          )}
        </div>
        {error && <div className="bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg text-sm">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy && <Spinner className="w-4 h-4 text-white" />} Create company
          </button>
        </div>
      </form>
    </Modal>
  );
}
