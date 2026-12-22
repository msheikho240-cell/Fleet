"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TRIAL_DAYS } from "@/lib/plans";
import { Spinner } from "@/components/ui/kit";
import AuthAside from "@/components/ui/AuthAside";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "JO Courier";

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

  const input = "w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-600/30 focus:border-brand-600 outline-none transition-colors";

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <AuthAside
        title="Run your deliveries like the big couriers."
        footer={
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-white font-semibold underline">
              Sign in
            </Link>
          </>
        }
      >
        <p className="mt-5 text-slate-300 text-lg">Free for {TRIAL_DAYS} days. No card needed.</p>
        <ul className="mt-8 space-y-3 text-slate-200">
          {[
            "Plan and optimise routes from your depot in seconds",
            "Driver app with Google Maps, Waze, photo and signature proof",
            "A live tracking page for your customers",
            "Connect your shop through the API",
          ].map((f) => (
            <li key={f} className="flex gap-3">
              <span className="mt-2 w-2 h-2 rounded-full bg-signal-400 flex-shrink-0" />
              {f}
            </li>
          ))}
        </ul>
      </AuthAside>

      <div className="flex items-center justify-center p-6 sm:p-10 bg-white">
        <form onSubmit={submit} className="w-full max-w-md space-y-4 animate-fade-in">
          <div className="mb-2">
            <h2 className="text-3xl font-extrabold font-wide text-ink">Start your free trial</h2>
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
            <input value={form.depotPostcode} onChange={set("depotPostcode")} placeholder="Depot postcode" className={`${input} uppercase placeholder:normal-case`} />
            <input value={form.trackingPrefix} onChange={set("trackingPrefix")} placeholder="Tracking prefix e.g. ABC" className={`${input} uppercase placeholder:normal-case`} maxLength={5} />
          </div>
          <p className="text-[11px] text-slate-400 -mt-2">Depot = where your vans start. The prefix goes in front of your tracking numbers (you can change both later).</p>

          {error && <div className="bg-red-50 border border-red-100 text-red-700 text-sm rounded-lg px-4 py-3">{error}</div>}

          <button type="submit" disabled={loading} className="w-full bg-ink text-white py-3.5 rounded-lg font-semibold hover:bg-ink-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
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
