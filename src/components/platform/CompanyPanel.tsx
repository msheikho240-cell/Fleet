"use client";

import { useState } from "react";
import { formatLimit } from "@/lib/plans";
import { localDateKey, timeAgo } from "@/lib/dates";
import { api, btnPrimary, btnSecondary, Field, ICON, Icon, inputCls, Modal, Spinner } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

export interface CompanyRow {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  plan: string;
  planName: string;
  price: number;
  status: string;
  locked: boolean;
  closedAt: string | null;
  message: string | null;
  active: boolean;
  trialDaysLeft: number | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  hasStripe: boolean;
  isOwnCompany: boolean;
  paying: boolean;
  controls: {
    maxDrivers: number | null;
    maxOrdersPerMonth: number | null;
    apiAccess: boolean | null;
    csvImport: boolean;
    ownerNote: string | null;
    planApi: boolean;
    planDrivers: number | null;
    planOrders: number | null;
  };
  contact: { name: string; email: string; phone: string | null } | null;
  usage: { drivers: number; driverLimit: number | null; ordersThisMonth: number; orderLimit: number | null; ordersThisWeek: number; totalOrders: number };
  lastOrderAt: string | null;
  createdAt: string;
}

const PLANS = [
  { id: "TRIAL", label: "Trial" },
  { id: "STARTER", label: "Starter" },
  { id: "PRO", label: "Pro" },
  { id: "BUSINESS", label: "Business" },
];

function addMonths(from: string | null, n: number) {
  const base = from && new Date(from) > new Date() ? new Date(from) : new Date();
  base.setMonth(base.getMonth() + n);
  return localDateKey(base);
}

/** Everything the platform owner controls for one company. */
export default function CompanyPanel({ row, onClose, onSaved }: { row: CompanyRow; onClose: () => void; onSaved: () => void }) {
  const c = row.controls;
  const [busy, setBusy] = useState(false);
  const [paidUntil, setPaidUntil] = useState(row.currentPeriodEnd ? localDateKey(new Date(row.currentPeriodEnd)) : "");
  const [maxDrivers, setMaxDrivers] = useState(c.maxDrivers != null ? String(c.maxDrivers) : "");
  const [maxOrders, setMaxOrders] = useState(c.maxOrdersPerMonth != null ? String(c.maxOrdersPerMonth) : "");
  const [apiAccess, setApiAccess] = useState(c.apiAccess == null ? "plan" : c.apiAccess ? "on" : "off");
  const [csvImport, setCsvImport] = useState(c.csvImport);
  const [note, setNote] = useState(c.ownerNote || "");
  const [newLogin, setNewLogin] = useState<{ email: string; password: string } | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [deleteName, setDeleteName] = useState("");

  const patch = async (json: Record<string, unknown>, msg: string, close = false) => {
    setBusy(true);
    try {
      const res = await api<{ login?: { email: string; password: string } }>(`/api/platform/companies/${row.id}`, { method: "PATCH", json });
      if (res.login) setNewLogin(res.login);
      toast(msg);
      onSaved();
      if (close) onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveAccess = () =>
    patch(
      {
        maxDrivers: maxDrivers.trim() === "" ? null : parseInt(maxDrivers),
        maxOrdersPerMonth: maxOrders.trim() === "" ? null : parseInt(maxOrders),
        apiAccess: apiAccess === "plan" ? null : apiAccess === "on",
        csvImport,
      },
      "Access saved"
    );

  const remove = async () => {
    setBusy(true);
    try {
      const r = await api<{ orders: number; users: number }>(`/api/platform/companies/${row.id}?confirm=${encodeURIComponent(deleteName)}`, { method: "DELETE" });
      toast(`${row.name} deleted · ${r.orders} orders and ${r.users} logins removed`);
      onSaved();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete", "error");
      setBusy(false);
    }
  };

  const statusText = row.closedAt
    ? "Closed"
    : row.status === "SUSPENDED"
      ? "Paused"
      : row.status === "TRIALING"
        ? row.trialDaysLeft && row.trialDaysLeft > 0
          ? `Trial · ${row.trialDaysLeft} days left`
          : "Trial ended"
        : row.active
          ? "Active"
          : "Not active";

  return (
    <Modal title={row.name} subtitle={`${row.planName} · ${statusText}`} icon={ICON.building} onClose={onClose} wide>
      <div className="space-y-6">
        {/* At a glance */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          {[
            { label: "Drivers", value: `${row.usage.drivers} / ${formatLimit(row.usage.driverLimit)}` },
            { label: "Orders this month", value: `${row.usage.ordersThisMonth} / ${formatLimit(row.usage.orderLimit)}` },
            { label: "All orders", value: row.usage.totalOrders.toLocaleString("en-GB") },
            { label: "Last order", value: row.lastOrderAt ? timeAgo(row.lastOrderAt) : "—" },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-slate-200 px-2 py-2.5">
              <p className="text-[11px] text-slate-500">{s.label}</p>
              <p className="font-bold text-ink tabular text-sm">{s.value}</p>
            </div>
          ))}
        </section>
        <div className="text-sm text-slate-600 -mt-3">
          {row.contact ? (
            <p>
              Admin: <b className="text-slate-800">{row.contact.name}</b> · {row.contact.email}
              {row.contact.phone ? ` · ${row.contact.phone}` : ""}
            </p>
          ) : (
            <p>No admin login</p>
          )}
          <p className="text-xs text-slate-500">Joined {new Date(row.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
          {row.message && <p className={`mt-1 text-xs font-semibold ${row.active ? "text-amber-700" : "text-red-600"}`}>What they see: {row.message}</p>}
        </div>

        {row.hasStripe && (
          <p className="text-xs bg-amber-50 border border-amber-100 text-amber-900 rounded-lg px-3 py-2">
            This company pays through Stripe. Plan changes here are overwritten the next time Stripe reports a payment.
          </p>
        )}

        {/* Plan and billing */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Plan and payment</h3>
          <div className="grid grid-cols-4 gap-2">
            {PLANS.map((p) => (
              <button
                key={p.id}
                disabled={busy}
                onClick={() => patch(p.id === "TRIAL" ? { extendTrialDays: 14 } : { plan: p.id, status: "ACTIVE" }, `${row.name}: ${p.label}`)}
                className={`${btnSecondary} !justify-center ${row.plan === p.id ? "!border-ink !text-ink" : ""}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {row.plan !== "TRIAL" && !row.hasStripe && (
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-800">Paid until</p>
              <p className="text-xs text-slate-500 mb-2">For customers who pay by bank transfer or invoice. 7 days after this date the account pauses by itself.</p>
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" value={paidUntil} onChange={(e) => setPaidUntil(e.target.value)} className={`${inputCls} !w-auto`} />
                {[1, 3, 12].map((m) => (
                  <button key={m} type="button" onClick={() => setPaidUntil(addMonths(row.currentPeriodEnd, m))} className={`${btnSecondary} !py-2`}>
                    +{m} {m === 1 ? "month" : "months"}
                  </button>
                ))}
                <button disabled={busy} onClick={() => patch({ paidUntil: paidUntil || null }, paidUntil ? "Payment recorded" : "No end date")} className={btnPrimary}>
                  Save
                </button>
              </div>
            </div>
          )}
          {row.status === "TRIALING" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-600">Extend trial:</span>
              {[7, 14, 30].map((d) => (
                <button key={d} disabled={busy} onClick={() => patch({ extendTrialDays: d }, `Trial extended by ${d} days`)} className={`${btnSecondary} !py-2`}>
                  +{d} days
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Access control */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Access</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Max drivers" hint={`Empty = plan default (${formatLimit(c.planDrivers)})`}>
              <input value={maxDrivers} onChange={(e) => setMaxDrivers(e.target.value)} type="number" min="0" className={inputCls} placeholder={formatLimit(c.planDrivers)} />
            </Field>
            <Field label="Max orders a month" hint={`Empty = plan default (${formatLimit(c.planOrders)})`}>
              <input value={maxOrders} onChange={(e) => setMaxOrders(e.target.value)} type="number" min="0" className={inputCls} placeholder={formatLimit(c.planOrders)} />
            </Field>
            <Field label="Shop API (connect their website)">
              <select value={apiAccess} onChange={(e) => setApiAccess(e.target.value)} className={inputCls}>
                <option value="plan">As the plan allows ({c.planApi ? "on" : "off"})</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 sm:mt-6">
              <input type="checkbox" checked={csvImport} onChange={(e) => setCsvImport(e.target.checked)} className="w-4 h-4 accent-ink" />
              Can import orders from a spreadsheet
            </label>
          </div>
          <button disabled={busy} onClick={saveAccess} className={btnSecondary}>
            Save access
          </button>
        </section>

        {/* Private note */}
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-slate-800">
            Private note <span className="font-normal text-slate-500">· only you see this</span>
          </h3>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} className={inputCls} placeholder="e.g. Pays on the 1st by bank transfer. Contact: Ali" />
          {note !== (c.ownerNote || "") && (
            <button disabled={busy} onClick={() => patch({ ownerNote: note.trim() || null }, "Note saved")} className={btnSecondary}>
              Save note
            </button>
          )}
        </section>

        {/* Admin login */}
        {!row.isOwnCompany && (
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-800">Admin login</h3>
            {newLogin ? (
              <div className="rounded-lg border border-slate-200 bg-paper p-3 text-sm font-mono">
                <p>Email: {newLogin.email}</p>
                <p>
                  New password: <b className="text-ink">{newLogin.password}</b>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`Email: ${newLogin.email}\nNew password: ${newLogin.password}`);
                    toast("Copied");
                  }}
                  className="font-sans text-xs font-semibold text-brand-700 mt-1"
                >
                  Copy
                </button>
              </div>
            ) : (
              <button disabled={busy} onClick={() => patch({ action: "resetPassword" }, "New password made")} className={btnSecondary}>
                <Icon d={ICON.key} className="w-4 h-4" /> Reset admin password
              </button>
            )}
          </section>
        )}

        {/* Stop, leave, delete */}
        {!row.isOwnCompany && (
          <section className="space-y-3 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">Service</h3>
            <div className="flex flex-wrap gap-2">
              <a href={`/api/platform/companies/${row.id}/export`} className={btnSecondary}>
                <Icon d={ICON.download} className="w-4 h-4" /> Export all their data
              </a>
              {!row.closedAt &&
                (row.status === "SUSPENDED" ? (
                  <button disabled={busy} onClick={() => patch({ action: "resume" }, "Access restored")} className={btnPrimary}>
                    Resume service
                  </button>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => patch({ action: "pause" }, "Paused: their admins and drivers are signed out")}
                    className="px-4 py-2.5 rounded-lg text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50"
                  >
                    Pause service
                  </button>
                ))}
            </div>
            <p className="text-xs text-slate-500">
              Pause = their admins and drivers are signed out at once and can&apos;t sign in, and their shop API stops. Their data stays. Customers can still track existing orders.
            </p>

            {!row.closedAt ? (
              confirmClose ? (
                <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 text-sm space-y-2">
                  <p className="text-red-800">
                    Close {row.name}? Nobody from the company can sign in, tracking links stop, and you can then export and delete their data.
                  </p>
                  <div className="flex gap-2">
                    <button disabled={busy} onClick={() => patch({ action: "close" }, `${row.name} closed`)} className="px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white">
                      Close account
                    </button>
                    <button onClick={() => setConfirmClose(false)} className={btnSecondary}>
                      Keep it
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmClose(true)} className="text-sm font-semibold text-red-600 hover:underline">
                  Close account (company is leaving)…
                </button>
              )
            ) : (
              <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 space-y-3">
                <p className="text-sm text-red-800">
                  Closed {new Date(row.closedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Their data is kept until you delete it.
                </p>
                <button disabled={busy} onClick={() => patch({ action: "reopen" }, `${row.name} reopened`)} className={btnSecondary}>
                  Reopen account
                </button>
                <div>
                  <p className="text-sm font-semibold text-red-800">Delete for good</p>
                  <p className="text-xs text-red-700 mb-2">
                    Removes every order, route, driver, van, login, photo and signature of this company. This can&apos;t be undone. Export first if they want a copy. Type <b>{row.name}</b> to confirm.
                  </p>
                  <div className="flex gap-2">
                    <input value={deleteName} onChange={(e) => setDeleteName(e.target.value)} className={inputCls} placeholder={row.name} />
                    <button
                      disabled={busy || deleteName.trim() !== row.name}
                      onClick={remove}
                      className="px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white disabled:opacity-40 whitespace-nowrap"
                    >
                      {busy ? <Spinner className="w-4 h-4 text-white" /> : "Delete company"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
