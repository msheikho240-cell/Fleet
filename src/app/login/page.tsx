"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthAside from "@/components/ui/AuthAside";
import { LogoMark } from "@/components/ui/Sidebar";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "JO Courier";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Sent here because the company was paused or closed: clear the old session and say why
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("paused")) {
      fetch("/api/auth/me", { method: "DELETE" }).catch(() => {});
      setError("This account is paused. Please contact support.");
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        return;
      }

      // The session cookie is set by the server (httpOnly). Go back to the page they wanted, if any.
      const role = data.user?.role;
      const next = new URLSearchParams(window.location.search).get("next");
      const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";
      const home = isAdmin ? "/admin/overview" : "/driver/dashboard";
      const allowed =
        next && next.startsWith("/") && !next.startsWith("//") &&
        (isAdmin || (!next.startsWith("/admin") && !next.startsWith("/platform")));
      router.replace(allowed ? next : home);
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <AuthAside title="Today's vans, routes and drivers in one place." footer={<>© {new Date().getFullYear()} {APP}</>}>
        <p className="mt-5 text-slate-300 text-lg leading-relaxed">Office staff plan and track the day. Drivers get their stops, navigation and proof of delivery on their phone.</p>
      </AuthAside>

      {/* Right — login form */}
      <div className="flex items-center justify-center p-8 bg-white">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <LogoMark />
            <span className="text-xl font-extrabold font-wide text-ink">{APP}</span>
          </div>

          <div className="mb-8">
            <h1 className="text-3xl font-extrabold font-wide text-ink mb-2">Sign in</h1>
            <p className="text-slate-500">Office staff and drivers use the same sign-in.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-600 px-4 py-3 rounded-lg text-sm animate-slide-up">
                <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white outline-none transition-all text-slate-900 placeholder:text-slate-400"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white outline-none transition-all text-slate-900 placeholder:text-slate-400"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand-700 text-white py-3.5 rounded-lg font-semibold hover:bg-brand-800 transition-all hover:shadow-lg active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Signing in...
                </span>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <p className="text-center text-slate-500 text-sm mt-8">
            New here?{" "}
            <a href="/signup" className="text-brand-600 font-semibold hover:underline">
              Start a free trial for your company
            </a>
          </p>
          <p className="text-center text-slate-400 text-xs mt-3">Drivers: ask your office for your login.</p>
        </div>
      </div>
    </div>
  );
}
