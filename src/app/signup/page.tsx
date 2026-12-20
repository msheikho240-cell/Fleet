"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TRIAL_DAYS } from "@/lib/plans";
import { Icon, ICON, Spinner } from "@/components/ui/kit";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "FleetDash";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ companyName: "", name: "", email: "", phone: "", password: "", depotPostcode: "", trackingPrefix: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          phone: form.phone || undefined,
          depotPostcode: form.depotPostcode || undefined,
          trackingPrefix: form.trackingPrefix || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create your account");
      router.replace("/admin/overview");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  const input = "w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white outline-none transition-all";

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-950 p-12 flex-col justify-between text-white">
        <div className="absolute inset-0 opacity-[0.05]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "40px 40px" }} />
        <Link href="/" className="relative flex items-center gap-3">
          <div className="w-10 h-10 bg-white/15 rounded-xl flex items-center justify-center">
            <Icon d="M13 10V3L4 14h7v7l9-11h-7z" className="w-5 h-5" strokeWidth={2} />
          </div>
          <span className="text-xl font-bold">{APP}</span>
        </Link>
        <div className="relative">
          <h1 className="text-4xl font-extrabold leading-tight">Run your deliveries like the big couriers.</h1>
          <p className="text-brand-100 text-lg mt-4">Free for {TRIAL_DAYS} days. No card needed.</p>
          <ul className="mt-8 space-y-3">
            {[
              "Plan and optimise routes from your depot in seconds",
              "Driver app with navigation, photo + signature proof",
              "Live tracking page for your customers",
              "Connect your shop through the API",
            ].map((f) => (
              <li key={f} className="flex gap-3 items-start">
                <span className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center flex-shrink-0">
                  <Icon d={ICON.check} className="w-3.5 h-3.5" strokeWidth={3} />
                </span>
                <span className="text-brand-50">{f}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-brand-200 text-sm">Already have an account? <Link href="/login" className="text-white font-semibold underline">Sign in</Link></p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10 bg-white">
        <form onSubmit={submit} className="w-full max-w-md space-y-4 animate-fade-in">
          <div className="mb-2">
            <h2 className="text-2xl font-bold text-slate-900">Start your free trial</h2>
            <p className="text-slate-500 text-sm">{TRIAL_DAYS} days, every feature, cancel any time.</p>
          </div>

          <input value={form.companyName} onChange={set("companyName")} placeholder="Company name" className={input} required minLength={2} autoComplete="organization" />
          <div className="grid grid-cols-2 gap-3">
            <input value={form.name} onChange={set("name")} placeholder="Your name" className={input} required autoComplete="name" />
            <input value={form.phone} onChange={set("phone")} placeholder="Phone (optional)" className={input} type="tel" autoComplete="tel" />
          </div>
          <input value={form.email} onChange={set("email")} placeholder="Work email" className={input} type="email" required autoComplete="email" />
          <input value={form.password} onChange={set("password")} placeholder="Password (8+ characters)" className={input} type="password" required minLength={8} autoComplete="new-password" />
          <div className="grid grid-cols-2 gap-3">
            <input value={form.depotPostcode} onChange={set("depotPostcode")} placeholder="Depot postcode" className={`${input} uppercase`} />
            <input value={form.trackingPrefix} onChange={set("trackingPrefix")} placeholder="Tracking prefix e.g. ABC" className={`${input} uppercase`} maxLength={5} />
          </div>
          <p className="text-[11px] text-slate-400 -mt-2">Depot = where your vans start. The prefix goes in front of your tracking numbers (you can change both later).</p>

          {error && <div className="bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl px-4 py-3">{error}</div>}

          <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-brand-600 to-brand-700 text-white py-3.5 rounded-xl font-semibold hover:from-brand-700 hover:to-brand-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
            {loading && <Spinner className="w-5 h-5 text-white" />}
            {loading ? "Creating your account…" : "Create account"}
          </button>
          <p className="text-center text-sm text-slate-500 lg:hidden">
            Already have an account?{" "}
            <Link href="/login" className="text-brand-600 font-semibold">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
