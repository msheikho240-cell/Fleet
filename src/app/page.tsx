"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PAID_PLANS, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { LogoMark } from "@/components/ui/Sidebar";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "JO Courier";

/* The road the van follows in the hero illustration (also used by animateMotion). */
const ROAD = "M70 360 C 150 360, 170 270, 250 262 S 360 300, 410 228 S 470 120, 560 118";

function RouteHero() {
  // Respect "reduce motion": the van then stays parked at the second stop
  const [still, setStill] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(mq.matches);
    const on = () => setStill(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return (
    <div className="relative w-full max-w-[600px] mx-auto">
      <svg viewBox="0 0 640 440" className="w-full h-auto rounded-xl border border-slate-200 bg-[#e8ede9]" role="img" aria-label="A van driving a route from the depot to a customer's door">
        {/* Basemap: fields, river and minor roads */}
        <rect width="640" height="440" fill="#e8ede9" />
        <path d="M0 300 C 120 280, 200 330, 320 310 S 520 260, 640 290 L640 440 L0 440Z" fill="#dfe8df" />
        <path d="M-10 190 C 90 170, 160 220, 260 196 S 430 150, 650 182" fill="none" stroke="#c9dbe6" strokeWidth="14" strokeLinecap="round" />
        {[
          "M30 80 L 230 120 L 300 40",
          "M330 430 L 380 330 L 520 360 L 620 330",
          "M470 20 L 520 140 L 630 170",
          "M20 230 L 140 250 L 120 420",
          "M220 430 L 260 330",
          "M590 230 L 470 250 L 430 410",
        ].map((d) => (
          <path key={d} d={d} fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        ))}
        <path d="M0 140 C 160 150, 330 60, 640 80" fill="none" stroke="#f6e7b8" strokeWidth="9" strokeLinecap="round" />
        <text x="470" y="72" fontSize="11" fill="#8a9a8f" fontWeight="600">A418</text>
        <text x="36" y="214" fontSize="11" fill="#8aa3b3" fontStyle="italic">River Thame</text>

        {/* The route */}
        <path d={ROAD} fill="none" stroke="#0e1b2a" strokeOpacity="0.18" strokeWidth="15" strokeLinecap="round" />
        <path d={ROAD} fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
        <path d={ROAD} fill="none" stroke="#0b7a5c" strokeWidth="6" strokeLinecap="round" />

        {/* Depot */}
        <g transform="translate(52 342)">
          <rect width="36" height="36" rx="7" fill="#0e1b2a" stroke="#fff" strokeWidth="3" />
          <text x="18" y="24" textAnchor="middle" fontSize="16" fontWeight="800" fill="#ffc629">D</text>
        </g>
        {/* Finished stops */}
        {[
          [250, 262],
          [410, 228],
        ].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <circle r="13" fill="#0b7a5c" stroke="#fff" strokeWidth="3" />
            <path d="M-5 0 L-1.5 4 L5.5 -4" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
        {/* Customer's door */}
        <g transform="translate(560 118)">
          <path d="M0 -2 C -14 -2 -20 -14 -20 -22 C -20 -34 -11 -42 0 -42 C 11 -42 20 -34 20 -22 C 20 -14 14 -2 0 -2Z" fill="#f5b400" stroke="#fff" strokeWidth="3" />
          <path d="M-7 -20 L0 -27 L7 -20 V-13 H-7Z" fill="#0e1b2a" />
        </g>

        {/* Van driving along the road */}
        <g transform={still ? "translate(410 228)" : undefined}>
          <circle r="22" fill="#f5b400" opacity="0.25">
            {!still && <animate attributeName="r" values="14;26;14" dur="2.4s" repeatCount="indefinite" />}
          </circle>
          <circle r="15" fill="#0e1b2a" stroke="#ffc629" strokeWidth="3" />
          <path d="M-8 -4 h9 v8 h-9z M1 -1 h4 l3 3 v2 h-7z" fill="#ffc629" />
          {!still && <animateMotion dur="11s" repeatCount="indefinite" keyPoints="0;0.62;0.62;0.98;0.98" keyTimes="0;0.55;0.62;0.95;1" calcMode="linear" path={ROAD} />}
        </g>
      </svg>

      {/* ETA card */}
      <div className="absolute -right-2 sm:-right-6 bottom-6 w-56 bg-signal-400 text-ink rounded-xl p-4 shadow-lift border border-signal-500">
        <p className="text-sm font-semibold">Your driver is 1 stop away</p>
        <p className="text-2xl font-extrabold font-wide tabular leading-tight mt-1">17:20 – 18:05</p>
        <p className="text-xs mt-1 text-ink/70">3-seater sofa bed, room of choice</p>
      </div>
      {/* Proof card */}
      <div className="absolute -left-2 sm:-left-6 top-6 bg-white rounded-xl border border-slate-200 shadow-lift p-3 flex items-center gap-3">
        <div className="w-11 h-11 rounded-lg bg-[#d9cfc0] relative overflow-hidden" aria-hidden="true">
          <div className="absolute inset-x-2 bottom-0 h-6 bg-[#8a6f52] rounded-t" />
          <div className="absolute left-1 top-1 w-3 h-5 bg-[#5d6b78] rounded-sm" />
        </div>
        <div>
          <p className="text-sm font-semibold text-ink">Delivered 14:32</p>
          <p className="text-xs text-slate-500">Photo and signature saved</p>
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  { title: "Booked onto a van", text: "You get a tracking number and the day it's coming. The page updates by itself from here." },
  { title: "Watch it on the map", text: "On delivery day you see how many stops are before yours, an arrival window and the van moving." },
  { title: "Proof at the door", text: "The driver takes a photo and a signature. Both appear on your tracking page straight away." },
];

const FAQS = [
  { q: "Where do I find my tracking number?", a: "It's in your order confirmation email or text, for example DXP-12345678. Enter it with your delivery postcode." },
  { q: "When will I get an arrival time?", a: "As soon as the van sets off. You'll see how many stops are before yours and a one-hour window that narrows as the driver gets closer." },
  { q: "Can you take away my old furniture or build the new one?", a: "Yes. Removal of old items, assembly, fitting and room-of-choice delivery can be added to the order. They show on your tracking page." },
  { q: "What if nobody is home?", a: "The driver records why the delivery couldn't be made and we'll contact you to rebook. The reason shows on your tracking page." },
  { q: "Can my business use this for our own vans?", a: `Yes. Start a ${TRIAL_DAYS}-day free trial, add your drivers and vans, and connect your shop. Plans start at £${PLANS.STARTER.price} a month.` },
];

export default function HomePage() {
  const router = useRouter();
  const [tracking, setTracking] = useState("");
  const [postcode, setPostcode] = useState("");

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (tracking.trim() && postcode.trim()) {
      router.push(`/track?tracking=${encodeURIComponent(tracking.trim())}&postcode=${encodeURIComponent(postcode.trim())}`);
    }
  };

  return (
    <div className="min-h-screen bg-white text-ink">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-5 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark className="w-9 h-9" />
            <span className="text-lg font-extrabold font-wide">{APP}</span>
          </Link>
          <nav className="flex items-center gap-2 sm:gap-6">
            <a href="#track" className="hidden md:inline text-sm font-medium text-slate-600 hover:text-ink">Track a delivery</a>
            <a href="#how" className="hidden md:inline text-sm font-medium text-slate-600 hover:text-ink">How it works</a>
            <a href="#business" className="hidden md:inline text-sm font-medium text-slate-600 hover:text-ink">For businesses</a>
            <Link href="/login" className="text-sm font-semibold text-ink px-3 py-2 rounded-lg hover:bg-paper">Log in</Link>
            <Link href="/signup" className="text-sm font-semibold bg-ink text-white px-4 py-2 rounded-lg hover:bg-ink-700 whitespace-nowrap">Free trial</Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section id="track" className="bg-paper border-b border-slate-200 overflow-hidden">
        <div className="max-w-7xl mx-auto px-5 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-[1.05fr_1fr] gap-12 lg:gap-16 items-center">
          <div>
            <h1 className="font-wide font-extrabold tracking-[-0.03em] leading-[0.98] text-[42px] sm:text-[56px] xl:text-[64px] max-w-[15ch]">
              Deliveries you can follow to the door.
            </h1>
            <p className="mt-6 text-lg text-slate-600 max-w-xl leading-relaxed">
              Furniture and home deliveries from our depot to your room of choice. See the van on the map, your arrival window, and photo proof when it lands.
            </p>

            <form onSubmit={handleTrack} className="mt-8 bg-white border border-slate-300 rounded-xl p-2 shadow-lift max-w-xl grid sm:grid-cols-[1.4fr_1fr_auto] gap-2">
              <label className="sr-only" htmlFor="hero-tracking">Tracking number</label>
              <input
                id="hero-tracking"
                value={tracking}
                onChange={(e) => setTracking(e.target.value)}
                placeholder="Tracking number"
                className="px-4 py-3 rounded-lg text-base uppercase placeholder:normal-case outline-none focus:bg-paper"
                required
              />
              <label className="sr-only" htmlFor="hero-postcode">Postcode</label>
              <input
                id="hero-postcode"
                value={postcode}
                onChange={(e) => setPostcode(e.target.value)}
                placeholder="Postcode"
                className="px-4 py-3 rounded-lg text-base uppercase placeholder:normal-case outline-none focus:bg-paper sm:border-l border-slate-200"
                required
              />
              <button type="submit" className="bg-brand-700 hover:bg-brand-800 text-white font-semibold px-6 py-3 rounded-lg">
                Track
              </button>
            </form>
            <p className="mt-3 text-sm text-slate-500">Your tracking number is in your order confirmation, for example DXP-12345678.</p>
          </div>

          <RouteHero />
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="max-w-7xl mx-auto px-5 lg:px-8 py-20">
        <h2 className="font-wide font-extrabold text-3xl sm:text-4xl tracking-[-0.02em] max-w-2xl">What happens after you order</h2>
        <ol className="mt-10 grid md:grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
          {STEPS.map((s, i) => (
            <li key={s.title} className="bg-white p-7">
              <span className="inline-flex w-9 h-9 items-center justify-center rounded-full bg-ink text-signal-400 font-extrabold tabular">{i + 1}</span>
              <h3 className="mt-5 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-slate-600 leading-relaxed">{s.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-16 grid lg:grid-cols-3 gap-6">
          {[
            { t: "Large furniture", d: "Sofas, wardrobes, beds and dining sets, carried in by a two-person crew where needed." },
            { t: "Assembly and fitting", d: "Add assembly or fitting to an order and the driver arrives with the right tools and time on site." },
            { t: "Old item removal", d: "We take away the old sofa or mattress on the same visit, so there's nothing left in the hall." },
          ].map((c) => (
            <div key={c.t} className="border-t-2 border-ink pt-5">
              <h3 className="text-lg font-bold">{c.t}</h3>
              <p className="mt-2 text-slate-600 leading-relaxed">{c.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* For businesses */}
      <section id="business" className="bg-ink text-white">
        <div className="max-w-7xl mx-auto px-5 lg:px-8 py-20">
          <div className="grid lg:grid-cols-[1fr_1.4fr] gap-12">
            <div>
              <h2 className="font-wide font-extrabold text-3xl sm:text-5xl tracking-[-0.02em] leading-[1.02]">Run your own vans on {APP}.</h2>
              <p className="mt-5 text-slate-300 text-lg leading-relaxed max-w-md">
                Plan routes from your depot in seconds, give drivers an app with navigation and proof of delivery, and send customers a live tracking page with your name on it.
              </p>
              <ul className="mt-8 space-y-3 text-slate-200">
                {["Route optimisation on real roads", "Driver app with Google Maps, Waze and WhatsApp", "Live van location for your customers", "API for your shop or marketplace"].map((f) => (
                  <li key={f} className="flex gap-3">
                    <span className="mt-2 w-2 h-2 rounded-full bg-signal-400 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="inline-flex mt-10 bg-signal-400 hover:bg-signal-300 text-ink font-bold px-6 py-3.5 rounded-lg">
                Start a {TRIAL_DAYS}-day free trial
              </Link>
              <p className="mt-3 text-sm text-slate-400">No card needed. Cancel any time.</p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 self-start">
              {PAID_PLANS.map((id) => {
                const p = PLANS[id];
                const popular = id === "PRO";
                return (
                  <div key={id} className={`rounded-xl p-6 flex flex-col ${popular ? "bg-white text-ink" : "bg-ink-800 border border-white/10"}`}>
                    <p className="font-bold">{p.name}</p>
                    <p className={`text-sm ${popular ? "text-slate-500" : "text-slate-400"}`}>{p.tagline}</p>
                    <p className="mt-6 font-wide whitespace-nowrap">
                      <span className="text-3xl xl:text-4xl font-extrabold tabular">£{p.price}</span>
                      <span className={`text-sm ${popular ? "text-slate-500" : "text-slate-400"}`}> /month</span>
                    </p>
                    <ul className={`mt-6 space-y-2 text-sm flex-1 ${popular ? "text-slate-700" : "text-slate-300"}`}>
                      {p.features.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                    {popular && <p className="mt-4 text-xs font-semibold text-brand-700">Most popular</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-5 lg:px-8 py-20">
        <h2 className="font-wide font-extrabold text-3xl tracking-[-0.02em]">Questions</h2>
        <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
          {FAQS.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex justify-between items-center cursor-pointer list-none text-lg font-semibold">
                {f.q}
                <span className="ml-4 w-7 h-7 flex items-center justify-center rounded-full border border-slate-300 text-slate-500 group-open:rotate-45 transition-transform" aria-hidden="true">
                  +
                </span>
              </summary>
              <p className="mt-3 text-slate-600 leading-relaxed pr-10">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-paper">
        <div className="max-w-7xl mx-auto px-5 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2.5 text-ink">
            <LogoMark className="w-7 h-7" />
            <span className="font-extrabold font-wide">{APP}</span>
          </div>
          <div className="flex gap-6">
            <a href="#track" className="hover:text-ink">Track</a>
            <Link href="/login" className="hover:text-ink">Staff login</Link>
            <Link href="/signup" className="hover:text-ink">For businesses</Link>
          </div>
          <p>© {new Date().getFullYear()} {APP}</p>
        </div>
      </footer>
    </div>
  );
}
