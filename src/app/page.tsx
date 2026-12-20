"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PAID_PLANS, PLANS, TRIAL_DAYS } from "@/lib/plans";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "FleetDash";

/* ─── Animated delivery‑tracking illustration ─── */
function DeliveryAnimation() {
  return (
    <div className="relative w-full max-w-lg mx-auto">
      <style>{`
        @keyframes vanDrive {
          0%   { transform: translateX(-40px); opacity: 0; }
          15%  { opacity: 1; }
          100% { transform: translateX(260px); opacity: 1; }
        }
        @keyframes routeDraw {
          from { stroke-dashoffset: 600; }
          to   { stroke-dashoffset: 0; }
        }
        @keyframes pinDrop1 { 0%,30% { opacity:0; transform:translateY(-18px) scale(0.5); } 40%,100% { opacity:1; transform:translateY(0) scale(1); } }
        @keyframes pinDrop2 { 0%,50% { opacity:0; transform:translateY(-18px) scale(0.5); } 60%,100% { opacity:1; transform:translateY(0) scale(1); } }
        @keyframes pinDrop3 { 0%,70% { opacity:0; transform:translateY(-18px) scale(0.5); } 80%,100% { opacity:1; transform:translateY(0) scale(1); } }
        @keyframes packagePulse {
          0%,100% { transform: scale(1); }
          50%     { transform: scale(1.08); }
        }
        @keyframes statusSlide {
          0%   { opacity:0; transform: translateX(-12px); }
          100% { opacity:1; transform: translateX(0); }
        }
        @keyframes ringPulse {
          0%   { r: 6; opacity: 0.5; }
          100% { r: 14; opacity: 0; }
        }
        @keyframes float {
          0%,100% { transform: translateY(0); }
          50%     { transform: translateY(-6px); }
        }
        .van-anim  { animation: vanDrive 4s ease-in-out infinite; }
        .route-anim { animation: routeDraw 3s ease-in-out infinite; stroke-dasharray: 600; }
        .pin1 { animation: pinDrop1 4s ease-out infinite; }
        .pin2 { animation: pinDrop2 4s ease-out infinite; }
        .pin3 { animation: pinDrop3 4s ease-out infinite; }
        .pkg-pulse { animation: packagePulse 2s ease-in-out infinite; }
        .status-slide { animation: statusSlide 1s ease-out 0.5s both; }
        .ring-pulse { animation: ringPulse 2s ease-out infinite; }
        .float-anim { animation: float 3s ease-in-out infinite; }
      `}</style>

      <svg viewBox="0 0 420 340" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto drop-shadow-2xl">
        {/* Background card */}
        <rect x="10" y="10" width="400" height="320" rx="24" fill="white" fillOpacity="0.08" stroke="white" strokeOpacity="0.15" strokeWidth="1" />

        {/* Map grid lines */}
        <g opacity="0.06" stroke="white" strokeWidth="0.5">
          <line x1="10" y1="80" x2="410" y2="80" />
          <line x1="10" y1="140" x2="410" y2="140" />
          <line x1="10" y1="200" x2="410" y2="200" />
          <line x1="10" y1="260" x2="410" y2="260" />
          <line x1="80" y1="10" x2="80" y2="330" />
          <line x1="160" y1="10" x2="160" y2="330" />
          <line x1="240" y1="10" x2="240" y2="330" />
          <line x1="320" y1="10" x2="320" y2="330" />
        </g>

        {/* Animated route path */}
        <path
          className="route-anim"
          d="M60 260 Q 100 240, 140 200 Q 180 160, 220 150 Q 280 135, 320 100 Q 345 85, 360 60"
          stroke="url(#routeGrad)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <defs>
          <linearGradient id="routeGrad" x1="60" y1="260" x2="360" y2="60" gradientUnits="userSpaceOnUse">
            <stop stopColor="#818cf8" />
            <stop offset="1" stopColor="#34d399" />
          </linearGradient>
        </defs>

        {/* Route dots */}
        <circle cx="60" cy="260" r="4" fill="#818cf8" opacity="0.4" />
        <circle cx="140" cy="200" r="3" fill="#818cf8" opacity="0.3" />
        <circle cx="220" cy="150" r="3" fill="#a78bfa" opacity="0.3" />
        <circle cx="320" cy="100" r="3" fill="#34d399" opacity="0.3" />

        {/* Location pin 1 — origin (warehouse) */}
        <g className="pin1">
          <circle cx="60" cy="260" r="6" fill="#818cf8" className="ring-pulse" />
          <circle cx="60" cy="260" r="6" fill="#818cf8" />
          <path d="M60 243 C53 243 48 248 48 254 C48 262 60 274 60 274 C60 274 72 262 72 254 C72 248 67 243 60 243Z" fill="#6366f1" />
          <circle cx="60" cy="253" r="4" fill="white" />
          {/* Warehouse icon */}
          <rect x="57" y="251" width="6" height="4" rx="0.5" fill="#6366f1" />
          <path d="M56 251.5 L60 249 L64 251.5" stroke="#6366f1" strokeWidth="1.2" fill="none" />
        </g>

        {/* Location pin 2 — midpoint */}
        <g className="pin2">
          <path d="M220 133 C213 133 208 138 208 144 C208 152 220 164 220 164 C220 164 232 152 232 144 C232 138 227 133 220 133Z" fill="#a78bfa" />
          <circle cx="220" cy="143" r="4" fill="white" />
          <text x="220" y="145.5" textAnchor="middle" fill="#7c3aed" fontSize="6" fontWeight="bold">2</text>
        </g>

        {/* Location pin 3 — destination */}
        <g className="pin3">
          <circle cx="360" cy="60" r="6" fill="#34d399" className="ring-pulse" style={{ animationDelay: '1s' }} />
          <path d="M360 43 C353 43 348 48 348 54 C348 62 360 74 360 74 C360 74 372 62 372 54 C372 48 367 43 360 43Z" fill="#10b981" />
          <circle cx="360" cy="53" r="4" fill="white" />
          {/* Checkmark */}
          <path d="M357 53 L359 55.5 L363 51" stroke="#10b981" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Delivery van — animated along bottom */}
        <g className="van-anim">
          <g className="float-anim">
            {/* Van body */}
            <rect x="0" y="272" width="38" height="20" rx="4" fill="white" fillOpacity="0.95" />
            <rect x="26" y="268" width="14" height="24" rx="3" fill="white" fillOpacity="0.95" />
            {/* Windshield */}
            <rect x="28" y="270" width="10" height="10" rx="2" fill="#c7d2fe" />
            {/* Brand stripe */}
            <rect x="2" y="278" width="24" height="3" rx="1" fill="#6366f1" />
            {/* Wheels */}
            <circle cx="10" cy="294" r="4" fill="#334155" />
            <circle cx="10" cy="294" r="1.5" fill="#94a3b8" />
            <circle cx="32" cy="294" r="4" fill="#334155" />
            <circle cx="32" cy="294" r="1.5" fill="#94a3b8" />
          </g>
        </g>

        {/* Tracking status card — floating */}
        <g className="status-slide" style={{ animationDelay: '1.2s' }}>
          <rect x="240" y="175" width="156" height="85" rx="12" fill="white" fillOpacity="0.12" stroke="white" strokeOpacity="0.2" />
          {/* Header */}
          <text x="258" y="195" fill="white" fontSize="9" fontWeight="700" opacity="0.9">TRACKING STATUS</text>
          {/* Status rows */}
          <circle cx="258" cy="210" r="4" fill="#10b981" />
          <text x="268" y="213" fill="white" fontSize="8" opacity="0.8">Picked up</text>
          <text x="375" y="213" fill="#10b981" fontSize="7" textAnchor="end">Done</text>

          <circle cx="258" cy="228" r="4" fill="#818cf8" />
          <text x="268" y="231" fill="white" fontSize="8" opacity="0.8">In transit</text>
          <circle cx="370" cy="228" r="2" fill="#818cf8" className="ring-pulse" style={{ animationDelay: '0.5s' }} />

          <circle cx="258" cy="246" r="4" fill="white" fillOpacity="0.2" stroke="white" strokeOpacity="0.3" strokeWidth="1" />
          <text x="268" y="249" fill="white" fontSize="8" opacity="0.4">Delivered</text>
          <text x="375" y="249" fill="white" fontSize="7" opacity="0.3" textAnchor="end">Pending</text>
        </g>

        {/* Package icon — top right */}
        <g className="pkg-pulse" style={{ transformOrigin: '370px 30px' }}>
          <rect x="350" y="16" width="40" height="30" rx="6" fill="white" fillOpacity="0.1" stroke="white" strokeOpacity="0.2" />
          {/* Box */}
          <rect x="362" y="22" width="16" height="14" rx="2" fill="#f59e0b" fillOpacity="0.8" />
          <line x1="370" y1="22" x2="370" y2="36" stroke="white" strokeWidth="1" opacity="0.6" />
          <line x1="362" y1="29" x2="378" y2="29" stroke="white" strokeWidth="1" opacity="0.6" />
          {/* Tape */}
          <rect x="367" y="20" width="6" height="4" rx="1" fill="#fbbf24" />
        </g>

        {/* ETA badge */}
        <g className="status-slide" style={{ animationDelay: '1.8s' }}>
          <rect x="40" y="30" width="100" height="40" rx="10" fill="white" fillOpacity="0.1" stroke="white" strokeOpacity="0.2" />
          <text x="58" y="47" fill="white" fontSize="7" opacity="0.6" fontWeight="600">EST. ARRIVAL</text>
          <text x="58" y="62" fill="#34d399" fontSize="13" fontWeight="800">14:30</text>
          <text x="98" y="62" fill="white" fontSize="8" opacity="0.5">today</text>
        </g>

        {/* Speed/distance mini badge */}
        <g className="status-slide" style={{ animationDelay: '2.2s' }}>
          <rect x="145" y="40" width="68" height="28" rx="8" fill="white" fillOpacity="0.08" stroke="white" strokeOpacity="0.12" />
          <text x="155" y="55" fill="white" fontSize="7" opacity="0.5">3.2 mi left</text>
          <circle cx="200" cy="54" r="6" fill="#818cf8" fillOpacity="0.3" />
          <path d="M198 54 L200 51 L202 54" stroke="white" strokeWidth="1" opacity="0.6" fill="none" />
        </g>
      </svg>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [tracking, setTracking] = useState("");
  const [postcode, setPostcode] = useState("");

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (tracking && postcode) {
      router.push(`/track?tracking=${encodeURIComponent(tracking)}&postcode=${encodeURIComponent(postcode)}`);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-brand-700 rounded-xl flex items-center justify-center shadow-glow">
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <span className="text-xl font-bold bg-gradient-to-r from-slate-900 to-slate-600 bg-clip-text text-transparent">{APP}</span>
            </div>
            <div className="flex items-center gap-3 sm:gap-8">
              <a href="#services" className="hidden md:inline text-slate-500 hover:text-slate-900 text-sm font-medium transition-colors">Services</a>
              <a href="#track" className="hidden md:inline text-slate-500 hover:text-slate-900 text-sm font-medium transition-colors">Track</a>
              <a href="#pricing" className="hidden md:inline text-slate-500 hover:text-slate-900 text-sm font-medium transition-colors">For businesses</a>
              <Link href="/login" className="text-slate-700 hover:text-slate-900 text-sm font-semibold">
                Log In
              </Link>
              <Link href="/signup" className="bg-slate-900 text-white px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold hover:bg-slate-800 transition-all hover:shadow-lg whitespace-nowrap">
                Free trial
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative pt-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-600 via-brand-700 to-brand-950" />
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 30% 50%, rgba(255,255,255,0.1) 0%, transparent 50%), radial-gradient(circle at 70% 80%, rgba(99,102,241,0.3) 0%, transparent 40%)' }} />
        {/* Grid pattern */}
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-28 lg:py-36">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            {/* Left — text */}
            <div className="animate-fade-in">
              <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-white/20 rounded-full px-4 py-1.5 mb-8">
                <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                <span className="text-white/90 text-sm font-medium">Live tracking available</span>
              </div>
              <h1 className="text-5xl lg:text-7xl font-extrabold text-white tracking-tight leading-[1.1] mb-6">
                Deliveries,<br />
                <span className="bg-gradient-to-r from-white to-brand-200 bg-clip-text text-transparent">simplified.</span>
              </h1>
              <p className="text-xl text-brand-100 mb-10 max-w-xl leading-relaxed">
                Real-time tracking, photo proof, smart route planning. Everything you need to manage your deliveries in one place.
              </p>
              <div className="flex gap-4">
                <a href="#track" className="bg-white text-brand-700 px-8 py-3.5 rounded-xl font-semibold hover:bg-brand-50 transition-all hover:shadow-xl inline-flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  Track Delivery
                </a>
                <Link href="/login" className="bg-white/10 backdrop-blur-sm border border-white/20 text-white px-8 py-3.5 rounded-xl font-semibold hover:bg-white/20 transition-all inline-flex items-center gap-2">
                  Dashboard
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
              </div>

              {/* Stats strip */}
              <div className="mt-14 grid grid-cols-3 gap-6 max-w-md">
                {[
                  { value: "10K+", label: "Deliveries completed" },
                  { value: "99.2%", label: "On-time delivery" },
                  { value: "4.9★", label: "Customer rating" },
                ].map((s) => (
                  <div key={s.label} className="text-center">
                    <p className="text-3xl font-bold text-white">{s.value}</p>
                    <p className="text-sm text-brand-200 mt-1">{s.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right — animated delivery tracking illustration */}
            <div className="hidden lg:block">
              <DeliveryAnimation />
            </div>
          </div>
        </div>
      </section>

      {/* Track */}
      <section id="track" className="py-20 bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-10">
            <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 mb-3">Track a Delivery</h2>
            <p className="text-slate-500 text-lg">Enter your tracking number and postcode to see live status</p>
          </div>
          <form onSubmit={handleTrack} className="bg-gradient-to-br from-slate-50 to-white rounded-2xl p-8 border border-slate-200 shadow-card">
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Tracking Number</label>
                <input
                  type="text"
                  placeholder="e.g. DXP-12345678"
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                  className="w-full px-4 py-3.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none transition-shadow text-slate-900 placeholder:text-slate-400"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Delivery Postcode</label>
                <input
                  type="text"
                  placeholder="e.g. HP18 9QQ"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  className="w-full px-4 py-3.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none transition-shadow text-slate-900 placeholder:text-slate-400"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-gradient-to-r from-brand-600 to-brand-700 text-white py-3.5 rounded-xl font-semibold hover:from-brand-700 hover:to-brand-800 transition-all hover:shadow-lg active:scale-[0.99]"
            >
              Track My Delivery
            </button>
          </form>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 mb-3">What We Offer</h2>
            <p className="text-slate-500 text-lg">End-to-end delivery solutions for your business</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                title: "Furniture Delivery",
                desc: "Safe, careful delivery with two-person teams for heavy items. White glove service with fitting available.",
                gradient: "from-blue-500 to-indigo-600",
                iconBg: "bg-blue-50",
                iconColor: "text-blue-600",
                icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
              },
              {
                title: "Same-Day Delivery",
                desc: "Fast last-mile delivery for e-commerce. Same-day and next-day options across the UK.",
                gradient: "from-emerald-500 to-teal-600",
                iconBg: "bg-emerald-50",
                iconColor: "text-emerald-600",
                icon: "M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z",
              },
              {
                title: "Photo Proof",
                desc: "Every delivery captured with photo evidence. Customers can verify their items arrived safely.",
                gradient: "from-violet-500 to-purple-600",
                iconBg: "bg-violet-50",
                iconColor: "text-violet-600",
                icon: "M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z",
              },
            ].map((s) => (
              <div key={s.title} className="group bg-white rounded-2xl p-8 shadow-card hover:shadow-card-hover border border-slate-100 transition-all duration-300 hover:-translate-y-1">
                <div className={`w-14 h-14 ${s.iconBg} rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300`}>
                  <svg className={`w-7 h-7 ${s.iconColor}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={s.icon} />
                  </svg>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">{s.title}</h3>
                <p className="text-slate-500 text-sm leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing — for businesses */}
      <section id="pricing" className="py-20 bg-gradient-to-b from-slate-50 to-white">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-14">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-brand-600 bg-brand-50 px-3 py-1 rounded-full mb-4">For delivery businesses</span>
            <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 mb-3">Run your own deliveries on {APP}</h2>
            <p className="text-slate-500 text-lg max-w-2xl mx-auto">
              Route optimisation, a driver app, live customer tracking and an API for your shop — try everything free for {TRIAL_DAYS} days.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {PAID_PLANS.map((id) => {
              const p = PLANS[id];
              const popular = id === "PRO";
              return (
                <div key={id} className={`relative bg-white rounded-2xl p-8 border flex flex-col ${popular ? "border-brand-300 shadow-xl ring-4 ring-brand-50 md:-translate-y-2" : "border-slate-200 shadow-card"}`}>
                  {popular && <span className="absolute -top-3 left-8 bg-brand-600 text-white text-xs font-bold px-3 py-1 rounded-full">Most popular</span>}
                  <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                  <p className="text-sm text-slate-500">{p.tagline}</p>
                  <p className="mt-6">
                    <span className="text-4xl font-extrabold text-slate-900">£{p.price}</span>
                    <span className="text-slate-500"> /month</span>
                  </p>
                  <ul className="mt-6 space-y-3 text-sm text-slate-600 flex-1">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2.5">
                        <svg className="w-5 h-5 text-emerald-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/signup"
                    className={`mt-8 text-center py-3 rounded-xl font-semibold transition-all ${popular ? "bg-gradient-to-r from-brand-600 to-brand-700 text-white hover:from-brand-700 hover:to-brand-800" : "bg-slate-100 text-slate-800 hover:bg-slate-200"}`}
                  >
                    Start free trial
                  </Link>
                </div>
              );
            })}
          </div>
          <p className="text-center text-sm text-slate-400 mt-8">No card needed for the trial · prices exclude VAT · cancel any time</p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20 bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-14">
            <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 mb-3">Questions?</h2>
            <p className="text-slate-500 text-lg">Everything you need to know about our service</p>
          </div>
          <div className="space-y-3">
            {[
              { q: "How do I track my delivery?", a: "Enter the tracking number from your confirmation (for example DXP-12345678) and your delivery postcode in the tracking form above. On delivery day you'll see how many stops are before yours and an arrival window." },
              { q: "What areas do you cover?", a: "We deliver across the UK, with focused coverage in the South East and Midlands regions." },
              { q: "How do I see proof of delivery?", a: "Once delivered, the photo and signature are shown on the tracking page. Enter your tracking number and postcode to view them." },
              { q: "Can my business use this for our own deliveries?", a: `Yes — start a ${TRIAL_DAYS}-day free trial, add your drivers and vans, and connect your shop through the API. Plans start at £${PLANS.STARTER.price} a month.` },
              { q: "What if delivery fails?", a: "We will leave a card and attempt redelivery on the next business day. Contact us for special arrangements." },
            ].map((faq, i) => (
              <details key={i} className="group bg-slate-50 rounded-xl border border-slate-100 hover:border-brand-200 transition-colors">
                <summary className="flex justify-between items-center cursor-pointer p-5 list-none">
                  <span className="font-semibold text-slate-800">{faq.q}</span>
                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center group-open:bg-brand-50 group-open:border-brand-200 transition-colors">
                    <svg className="w-4 h-4 text-slate-400 group-open:rotate-180 group-open:text-brand-600 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </summary>
                <div className="px-5 pb-5">
                  <p className="text-slate-500 leading-relaxed">{faq.a}</p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-sidebar text-slate-400 py-12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-brand-700 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <span className="text-white font-bold text-lg">{APP}</span>
            </div>
            <p className="text-sm">&copy; {new Date().getFullYear()} {APP}. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
