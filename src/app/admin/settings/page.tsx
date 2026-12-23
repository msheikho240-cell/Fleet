"use client";

import { useCallback, useEffect, useState } from "react";
import { formatLimit, type PlanInfo, type SubscriptionState } from "@/lib/plans";
import { timeAgo } from "@/lib/dates";
import { api, btnPrimary, btnSecondary, Field, ICON, Icon, inputCls, PageHeader, PageLoader } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

interface CompanyData {
  company: {
    id: string;
    name: string;
    slug: string;
    email: string | null;
    phone: string | null;
    brandColor: string;
    trackingPrefixes: string;
    depotPostcode: string | null;
    plan: string;
    status: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    hasBilling: boolean;
  };
  plan: PlanInfo;
  subscription: SubscriptionState;
  usage: { drivers: number; ordersThisMonth: number };
  plans: PlanInfo[];
  billingEnabled: boolean;
}

type Tab = "company" | "billing" | "api" | "account";

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>("company");
  const [data, setData] = useState<CompanyData | null>(null);

  const load = useCallback(() => {
    api<CompanyData>("/api/company")
      .then(setData)
      .catch((e) => toast(e.message, "error"));
  }, []);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab");
    if (t === "billing" || t === "api" || t === "company" || t === "account") setTab(t);
    if (sp.get("paid")) toast("Thanks! Your plan is being activated — it can take a few seconds.");
    load();
  }, [load]);

  const go = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", `?tab=${t}`);
  };

  if (!data) return <PageLoader />;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in max-w-5xl">
      <PageHeader title="Settings" subtitle={data.company.name} />

      <div className="flex gap-1 bg-white border border-slate-200 rounded-lg p-1 shadow-card mb-6 w-fit">
        {(
          [
            ["company", "Company", ICON.building],
            ["billing", "Plan & billing", ICON.cash],
            ["api", "API & integrations", ICON.key],
            ["account", "My account", ICON.users],
          ] as [Tab, string, string][]
        ).map(([id, label, icon]) => (
          <button
            key={id}
            onClick={() => go(id)}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-all ${tab === id ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
          >
            <Icon d={icon} className="w-4 h-4" />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{label.split(" ")[0]}</span>
          </button>
        ))}
      </div>

      {tab === "company" && <CompanyTab data={data} onSaved={load} />}
      {tab === "billing" && <BillingTab data={data} />}
      {tab === "api" && <ApiTab data={data} />}
      {tab === "account" && <AccountTab />}
    </div>
  );
}

/* ---------------- Company ---------------- */
function CompanyTab({ data, onSaved }: { data: CompanyData; onSaved: () => void }) {
  const c = data.company;
  const [form, setForm] = useState({
    name: c.name,
    email: c.email || "",
    phone: c.phone || "",
    brandColor: c.brandColor,
    trackingPrefixes: c.trackingPrefixes.split(",").join(", "),
    depotPostcode: c.depotPostcode || "",
  });
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/company", {
        method: "PATCH",
        json: {
          name: form.name,
          email: form.email || null,
          phone: form.phone || null,
          brandColor: form.brandColor,
          trackingPrefixes: form.trackingPrefixes,
          depotPostcode: form.depotPostcode || null,
        },
      });
      toast("Settings saved");
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-slate-200 shadow-card p-5 sm:p-6 grid sm:grid-cols-2 gap-4">
      <div className="sm:col-span-2">
        <Field label="Company name" hint="Shown to your customers on the tracking page">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} required />
        </Field>
      </div>
      <Field label="Contact email">
        <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
      </Field>
      <Field label="Customer phone line" hint="Customers can call this from the tracking page">
        <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
      </Field>
      <Field label="Depot postcode" hint="Where vans start — used for route optimisation">
        <input value={form.depotPostcode} onChange={(e) => setForm({ ...form, depotPostcode: e.target.value })} className={`${inputCls} uppercase placeholder:normal-case`} placeholder="HP18 9QQ" />
      </Field>
      <Field label="Tracking number prefixes" hint="2–5 letters, comma separated. The first is the default (e.g. DXP, FH)">
        <input value={form.trackingPrefixes} onChange={(e) => setForm({ ...form, trackingPrefixes: e.target.value })} className={`${inputCls} uppercase placeholder:normal-case`} />
      </Field>
      <Field label="Brand colour" hint="Used on your customers' tracking page">
        <div className="flex gap-3 items-center">
          <input type="color" value={form.brandColor} onChange={(e) => setForm({ ...form, brandColor: e.target.value })} className="w-12 h-11 rounded-lg border border-slate-200 cursor-pointer" />
          <input value={form.brandColor} onChange={(e) => setForm({ ...form, brandColor: e.target.value })} className={`${inputCls} font-mono`} pattern="#[0-9a-fA-F]{6}" />
        </div>
      </Field>
      <div className="flex items-end">
        <div className="w-full rounded-lg bg-ink text-white text-sm font-semibold overflow-hidden">
          <div className="h-1.5" style={{ background: form.brandColor }} />
          <p className="p-4">Your customers&apos; tracking page header</p>
        </div>
      </div>
      <div className="sm:col-span-2 flex justify-end pt-2">
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

/* ---------------- Billing ---------------- */
function Usage({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1.5">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold text-slate-900 tabular-nums">
          {used.toLocaleString("en-GB")} / {formatLimit(limit)}
        </span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${pct > 90 ? "bg-red-500" : pct > 70 ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: limit ? `${pct}%` : "4%" }} />
      </div>
    </div>
  );
}

function BillingTab({ data }: { data: CompanyData }) {
  const [busy, setBusy] = useState<string | null>(null);
  const c = data.company;
  const paid = data.plans.filter((p) => p.price > 0);

  const choose = async (plan: string) => {
    setBusy(plan);
    try {
      const res = await api<{ url: string }>("/api/billing/checkout", { method: "POST", json: { plan } });
      window.location.href = res.url;
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not start checkout", "error");
      setBusy(null);
    }
  };

  const portal = async () => {
    setBusy("portal");
    try {
      const res = await api<{ url: string }>("/api/billing/portal", { method: "POST" });
      window.location.href = res.url;
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not open billing", "error");
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 sm:p-6 grid md:grid-cols-2 gap-6">
        <div>
          <p className="text-xs font-bold text-slate-500">Current plan</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{data.plan.name}</p>
          <p className="text-sm text-slate-500">
            {c.status === "TRIALING" && c.trialEndsAt
              ? `Trial ends ${new Date(c.trialEndsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
              : c.status === "ACTIVE"
                ? c.currentPeriodEnd
                  ? `Renews ${new Date(c.currentPeriodEnd).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
                  : "Active"
                : data.subscription.message}
          </p>
          {c.hasBilling && data.billingEnabled && (
            <button onClick={portal} disabled={busy === "portal"} className={`${btnSecondary} mt-4`}>
              {busy === "portal" ? "Opening…" : "Manage card & invoices"}
            </button>
          )}
        </div>
        <div className="space-y-4">
          <Usage label="Active drivers" used={data.usage.drivers} limit={data.plan.drivers} />
          <Usage label="Orders this month" used={data.usage.ordersThisMonth} limit={data.plan.ordersPerMonth} />
        </div>
      </div>

      {!data.billingEnabled && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-5 py-4 text-sm">
          Online card payments aren&apos;t switched on yet. To change plan, contact us and we&apos;ll update your account.
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        {paid.map((p) => {
          const current = c.plan === p.id && c.status === "ACTIVE";
          const popular = p.id === "PRO";
          return (
            <div key={p.id} className={`relative bg-white rounded-xl border p-6 shadow-card flex flex-col ${popular ? "border-brand-300 ring-2 ring-brand-100" : "border-slate-200"}`}>
              {popular && <span className="absolute -top-3 left-6 bg-brand-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-full">Most popular</span>}
              <p className="font-bold text-slate-900">{p.name}</p>
              <p className="text-xs text-slate-500">{p.tagline}</p>
              <p className="mt-4">
                <span className="text-3xl font-extrabold text-slate-900">£{p.price}</span>
                <span className="text-slate-500 text-sm"> /month</span>
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-600 flex-1">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Icon d={ICON.check} className="w-4 h-4 text-brand-600 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                    {f}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => choose(p.id)}
                disabled={current || !!busy || !data.billingEnabled}
                className={`${popular ? btnPrimary : btnSecondary} w-full mt-6`}
              >
                {current ? "Current plan" : busy === p.id ? "Opening checkout…" : c.status === "ACTIVE" && c.hasBilling ? "Switch plan" : "Choose " + p.name}
              </button>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-400 text-center">Prices exclude VAT. Cancel any time from the billing portal.</p>
    </div>
  );
}

/* ---------------- API ---------------- */
interface Key {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

function Code({ children }: { children: string }) {
  return (
    <div className="relative group">
      <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 text-xs overflow-x-auto leading-relaxed">
        <code>{children}</code>
      </pre>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(children);
          toast("Copied");
        }}
        className="absolute top-2 right-2 text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white px-2 py-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
      >
        Copy
      </button>
    </div>
  );
}

function ApiTab({ data }: { data: CompanyData }) {
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [base, setBase] = useState("https://your-domain");
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ keys: Key[] }>("/api/company/api-keys")
      .then((d) => setKeys(d.keys))
      .catch(() => setKeys([]));
  }, []);

  useEffect(() => {
    setBase(window.location.origin);
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ secret: string }>("/api/company/api-keys", { method: "POST", json: { name: name || "API key" } });
      setSecret(res.secret);
      setName("");
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create key", "error");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    if (confirmRevoke !== id) return setConfirmRevoke(id);
    try {
      await api(`/api/company/api-keys/${id}`, { method: "DELETE" });
      toast("Key revoked — anything using it will stop working");
      setConfirmRevoke(null);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed", "error");
    }
  };

  const allowed = data.plan.api;
  const example = secret || "fd_live_YOUR_KEY";

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 sm:p-6">
        <h2 className="font-bold text-slate-900">API keys</h2>
        <p className="text-sm text-slate-500 mb-4">
          Let your website, Shopify/WooCommerce store or warehouse system send orders straight into Dispatch — no copying and pasting.
        </p>

        {!allowed ? (
          <div className="bg-brand-50 border border-brand-100 rounded-lg p-4 text-sm text-brand-900">
            API access is included in the <b>Pro</b> and <b>Business</b> plans.{" "}
            <a href="?tab=billing" className="font-semibold underline">
              See plans
            </a>
          </div>
        ) : (
          <>
            {secret && (
              <div className="bg-brand-50 border border-brand-200 rounded-lg p-4 mb-4">
                <p className="text-sm font-semibold text-brand-900 mb-2">Your new key — copy it now, it won&apos;t be shown again:</p>
                <div className="flex gap-2">
                  <code className="flex-1 bg-white border border-brand-200 rounded-lg px-3 py-2 text-xs font-mono break-all">{secret}</code>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(secret);
                      toast("Key copied");
                    }}
                    className={btnSecondary}
                  >
                    <Icon d={ICON.copy} className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            <form onSubmit={create} className="flex flex-col sm:flex-row gap-2 mb-4">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name, e.g. Shopify store" className={inputCls} maxLength={60} />
              <button type="submit" disabled={busy} className={`${btnPrimary} whitespace-nowrap`}>
                <Icon d={ICON.plus} className="w-4 h-4" strokeWidth={2} /> Create key
              </button>
            </form>
            {keys && keys.length > 0 && (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {keys.map((k) => (
                  <li key={k.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800">{k.name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {k.prefix}… · {k.lastUsedAt ? `used ${timeAgo(k.lastUsedAt)}` : "never used"}
                      </p>
                    </div>
                    <button onClick={() => revoke(k.id)} className="text-xs font-semibold text-red-600 hover:text-red-700 whitespace-nowrap">
                      {confirmRevoke === k.id ? "Tap again to revoke" : "Revoke"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-bold text-slate-900">Quick start</h2>
          <p className="text-sm text-slate-500">
            Send your key in the <code className="bg-slate-100 px-1 rounded">Authorization</code> header. Everything is JSON.
          </p>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-800 mb-2">Create an order</p>
          <Code>{`curl -X POST ${base}/api/v1/orders \\
  -H "Authorization: Bearer ${example}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "reference": "WEB-1001",
    "customerName": "John Smith",
    "customerPhone": "07700900123",
    "deliveryAddress": "14 High Street, Aylesbury",
    "postcode": "HP20 1SQ",
    "description": "3-seater sofa bed",
    "sellingPrice": 649,
    "deliveryDate": "2026-12-29",
    "services": [{ "name": "Assembly / Fitting", "price": 35 }]
  }'`}</Code>
          <p className="text-xs text-slate-500 mt-2">
            Returns the <b>trackingNumber</b> and a <b>trackingUrl</b> you can email to your customer. Sending the same <code>reference</code> again returns the
            existing order instead of a duplicate. Send up to 100 at once as <code>{`{ "orders": [...] }`}</code>.
          </p>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-800 mb-2">Check an order (status, history, proof of delivery)</p>
          <Code>{`curl ${base}/api/v1/orders/DXP-12345678 \\
  -H "Authorization: Bearer ${example}"`}</Code>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-800 mb-2">List orders changed since a time</p>
          <Code>{`curl "${base}/api/v1/orders?updatedSince=2026-01-01T00:00:00Z&status=DELIVERED" \\
  -H "Authorization: Bearer ${example}"`}</Code>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="font-semibold text-slate-800 mb-1">Order fields</p>
            <ul className="text-slate-600 space-y-0.5 text-xs">
              <li>
                <b>customerName, deliveryAddress, postcode</b> — required
              </li>
              <li>customerPhone, customerEmail, description, notes</li>
              <li>sellingPrice + service prices: what the driver collects at the door (leave out or 0 if paid); weight</li>
              <li>services: [{`{ name, price }`}]</li>
              <li>reference: your own order number</li>
              <li>deliveryDate: the day the customer expects it, YYYY-MM-DD</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-800 mb-1">Statuses</p>
            <p className="text-xs text-slate-600">PENDING → ASSIGNED → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED (or FAILED / CANCELLED). A missed delivery that is rebooked goes back to PENDING.</p>
            <p className="font-semibold text-slate-800 mb-1 mt-3">Cancel</p>
            <p className="text-xs text-slate-600">
              <code>DELETE /api/v1/orders/:trackingNumber</code> while still PENDING.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function AccountTab() {
  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <EmailForm />
      <PasswordForm />
    </div>
  );
}

function EmailForm() {
  const [me, setMe] = useState("");
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ user: { email: string } }>("/api/auth/me")
      .then((d) => {
        setMe(d.user.email);
        setEmail(d.user.email);
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<{ email: string }>("/api/auth/me", { method: "PATCH", json: { currentPassword: current, newEmail: email.trim() } });
      toast(`You now sign in with ${r.email}`);
      setMe(r.email);
      setCurrent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the email");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-slate-200 shadow-card p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="font-bold text-slate-900">Login email</h2>
        <p className="text-sm text-slate-500">You sign in with {me || "…"}</p>
      </div>
      <Field label="New login email">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="email" required />
      </Field>
      <Field label="Your password" hint="To confirm it's you">
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} autoComplete="current-password" required />
      </Field>
      {error && <div className="bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg text-sm">{error}</div>}
      <button type="submit" disabled={busy || !email.trim() || email.trim().toLowerCase() === me.toLowerCase()} className={btnPrimary}>
        {busy ? "Saving…" : "Change email"}
      </button>
    </form>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (next.length < 8) return setError("Use at least 8 characters");
    if (next !== again) return setError("The new passwords don't match");
    setBusy(true);
    try {
      await api("/api/auth/me", { method: "PATCH", json: { currentPassword: current, newPassword: next } });
      toast("Password changed");
      setCurrent("");
      setNext("");
      setAgain("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the password");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-slate-200 shadow-card p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="font-bold text-slate-900">Change your password</h2>
        <p className="text-sm text-slate-500">If you were given a temporary password, change it here.</p>
      </div>
      <Field label="Current password">
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} autoComplete="current-password" required />
      </Field>
      <Field label="New password" hint="At least 8 characters">
        <input type="password" value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} autoComplete="new-password" required />
      </Field>
      <Field label="New password again">
        <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} className={inputCls} autoComplete="new-password" required />
      </Field>
      {error && <div className="bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg text-sm">{error}</div>}
      <button type="submit" disabled={busy} className={btnPrimary}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
