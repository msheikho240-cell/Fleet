"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { formatTime, localDateKey, timeAgo } from "@/lib/dates";
import { collectBreakdown, formatMoney } from "@/lib/tracking";
import { ICON, Icon, Spinner, Stars } from "@/components/ui/kit";
import type { MapLine, MapMarker } from "@/components/map/LiveMap";

const LiveMap = dynamic(() => import("@/components/map/LiveMap"), { ssr: false });
const APP = process.env.NEXT_PUBLIC_APP_NAME || "JO Courier";

interface TrackResult {
  order: {
    trackingNumber: string;
    status: string;
    customerName: string;
    deliveryAddress: string;
    postcode: string;
    description: string | null;
    latitude: number | null;
    longitude: number | null;
    deliverySequence: number | null;
    proofPhoto: string | null;
    proofPhoto2: string | null;
    safePlace: string | null;
    amountToCollect: number | null;
    amountCollected: number | null;
    paymentCollectedAt: string | null;
    proofSignature: string | null;
    recipientName: string | null;
    deliveredAt: string | null;
    failureReason: string | null;
    scheduledFor: string | null;
    attempts: number;
    rating: number | null;
    feedback: string | null;
    createdAt: string;
    services: { name: string; price: number }[];
    sellingPrice: number | null;
    events: { status: string; note: string | null; createdAt: string }[];
    driver: { name: string } | null;
    company: { name: string; brandColor: string; phone: string | null; email: string | null } | null;
  };
  live: {
    stopsBefore: number | null;
    eta: { from: string; to: string } | null;
    van: { lat: number; lng: number; updatedAt: string } | null;
    scheduledFor: string | null;
    path?: [number, number][] | null;
  };
}

const STEPS = [
  { key: "PENDING", label: "Order received" },
  { key: "ASSIGNED", label: "Scheduled" },
  { key: "IN_TRANSIT", label: "On the van" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { key: "DELIVERED", label: "Delivered" },
];

function headline(r: TrackResult): { title: string; sub: string } {
  const { order, live } = r;
  const first = order.customerName.split(" ")[0];
  switch (order.status) {
    case "DELIVERED":
      return {
        title: "Delivered",
        sub: order.deliveredAt
          ? `${new Date(order.deliveredAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} at ${formatTime(order.deliveredAt)}`
          : "Your order has arrived",
      };
    case "FAILED":
      return {
        title: "We couldn't deliver",
        sub: `${order.failureReason ? `${order.failureReason}. ` : ""}Your order is back at our depot and we'll be in touch to arrange a new time.`,
      };
    case "CANCELLED":
      return {
        title: "Order cancelled",
        sub: `This delivery has been cancelled. Questions? Contact ${order.company?.name || "us"}.`,
      };
    case "OUT_FOR_DELIVERY":
      return {
        title: live.stopsBefore === 0 ? `You're next, ${first}!` : "Out for delivery",
        sub: live.eta ? `Arriving between ${formatTime(live.eta.from)} and ${formatTime(live.eta.to)}` : "Your driver is on the way",
      };
    case "IN_TRANSIT":
      return {
        title: live.stopsBefore != null ? `${live.stopsBefore} stop${live.stopsBefore === 1 ? "" : "s"} before you` : "On its way",
        sub: live.eta ? `Expected between ${formatTime(live.eta.from)} and ${formatTime(live.eta.to)}` : "Your order is on the van",
      };
    case "ASSIGNED":
      return {
        title: "Delivery scheduled",
        sub: live.scheduledFor
          ? `${new Date(live.scheduledFor).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} — we'll update this page when the van sets off`
          : "We'll update this page when the van sets off",
      };
    default:
      // A delivery date that has already passed isn't a promise any more
      if (order.scheduledFor && order.scheduledFor.slice(0, 10) >= localDateKey()) {
        return {
          title: order.attempts > 0 ? "Delivery rebooked" : "Delivery booked",
          sub: `For ${new Date(order.scheduledFor).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}. We'll update this page when the van sets off.`,
        };
      }
      if (order.attempts > 0) {
        return { title: "We tried to deliver", sub: "We'll be in touch to arrange a new delivery time." };
      }
      return { title: "Order received", sub: "We're preparing your delivery and will schedule it soon." };
  }
}

function Feedback({ tracking, postcode, done }: { tracking: string; postcode: string; done: { rating: number; feedback: string | null } | null }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<{ rating: number; feedback: string | null } | null>(done);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (sent) {
    return (
      <div className="text-center">
        <Stars value={sent.rating} size="w-6 h-6" />
        <p className="text-sm text-slate-600 mt-2">Thanks for your feedback!</p>
      </div>
    );
  }

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/tracking/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking, postcode, rating, feedback: text || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setSent({ rating, feedback: text || null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-center">
      <p className="font-semibold text-slate-800 mb-3">How was your delivery?</p>
      <div className="flex justify-center gap-1 mb-3" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} onClick={() => setRating(i)} onMouseEnter={() => setHover(i)} aria-label={`${i} stars`} className="p-1 active:scale-90 transition">
            <svg className={`w-9 h-9 ${i <= (hover || rating) ? "text-amber-400" : "text-slate-200"}`} viewBox="0 0 24 24" fill="currentColor">
              <path d={ICON.star} />
            </svg>
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="space-y-3 animate-slide-up">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder={rating >= 4 ? "Anything you'd like to say to the driver?" : "Sorry about that — what went wrong?"}
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 outline-none"
          />
          <button onClick={submit} disabled={busy} className="px-6 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
            {busy ? "Sending…" : "Send feedback"}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}

function TrackInner() {
  const searchParams = useSearchParams();
  const [tracking, setTracking] = useState(searchParams.get("tracking") || "");
  const [postcode, setPostcode] = useState(searchParams.get("postcode") || "");
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const lookup = useCallback(async (tn: string, pc: string, quiet = false) => {
    if (!quiet) {
      setError("");
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/tracking?tracking=${encodeURIComponent(tn)}&postcode=${encodeURIComponent(pc)}`);
      const data = await res.json();
      if (!res.ok) {
        if (!quiet) {
          setError(data.error || "Could not find order");
          setResult(null);
        }
        return;
      }
      setResult(data);
      setCheckedAt(new Date());
    } catch {
      if (!quiet) setError("Something went wrong. Please try again.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tn = searchParams.get("tracking");
    const pc = searchParams.get("postcode");
    if (tn && pc) lookup(tn, pc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep it live while the order is on its way
  useEffect(() => {
    if (!result || !["IN_TRANSIT", "OUT_FOR_DELIVERY", "ASSIGNED"].includes(result.order.status)) return;
    const t = setInterval(() => lookup(result.order.trackingNumber, result.order.postcode, true), 30000);
    return () => clearInterval(t);
  }, [result, lookup]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    window.history.replaceState(null, "", `/track?tracking=${encodeURIComponent(tracking.trim())}&postcode=${encodeURIComponent(postcode.trim())}`);
    lookup(tracking.trim(), postcode.trim());
  };

  const brand = result?.order.company?.brandColor || "#0b7a5c";
  const companyName = result?.order.company?.name || APP;

  const { markers, lines } = useMemo(() => {
    const markers: MapMarker[] = [];
    const lines: MapLine[] = [];
    if (!result) return { markers, lines };
    const o = result.order;
    if (o.latitude != null && o.longitude != null) {
      markers.push({ id: "home", lat: o.latitude, lng: o.longitude, kind: "home", color: brand, title: "Your address", subtitle: o.postcode });
    }
    const van = result.live.van;
    if (van) {
      markers.push({ id: "van", lat: van.lat, lng: van.lng, kind: "van", title: "Your driver", subtitle: `updated ${timeAgo(van.updatedAt)}` });
      if (result.live.path && result.live.path.length > 1) lines.push({ id: "l", points: result.live.path, color: brand });
      else if (o.latitude != null && o.longitude != null) lines.push({ id: "l", points: [[van.lat, van.lng], [o.latitude, o.longitude]], color: brand, dashed: true });
    }
    return { markers, lines };
  }, [result, brand]);

  const currentStep = result ? STEPS.findIndex((s) => s.key === result.order.status) : -1;
  const h = result ? headline(result) : null;
  const showMap = result && markers.length > 0 && !["DELIVERED", "CANCELLED"].includes(result.order.status);

  return (
    <div className="min-h-screen bg-paper">
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-extrabold font-wide" style={{ background: brand }}>
              {companyName.charAt(0).toUpperCase()}
            </div>
            <span className="text-lg font-extrabold font-wide text-ink">{companyName}</span>
          </Link>
          {result?.order.company?.phone && (
            <a href={`tel:${result.order.company.phone}`} className="text-sm font-semibold text-slate-600 flex items-center gap-1.5">
              <Icon d={ICON.phone} className="w-4 h-4" /> <span className="hidden sm:inline">{result.order.company.phone}</span>
              <span className="sm:hidden">Call</span>
            </a>
          )}
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-fade-in">
        {!result && (
          <div className="text-center mb-8">
            <h1 className="font-wide font-extrabold text-4xl sm:text-5xl text-ink tracking-[-0.02em] mb-2">Track your delivery</h1>
            <p className="text-slate-500 text-lg">Enter your tracking number and postcode</p>
          </div>
        )}

        <form onSubmit={submit} className={`bg-white rounded-xl shadow-card border border-slate-200 mb-6 ${result ? "p-3 sm:p-4" : "p-6 sm:p-8"}`}>
          <div className={`grid gap-3 ${result ? "grid-cols-[1fr_1fr_auto]" : "md:grid-cols-2 mb-5"}`}>
            <input
              type="text"
              placeholder="Tracking number e.g. DXP-12345678"
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:bg-white outline-none uppercase text-sm"
              required
              aria-label="Tracking number"
            />
            <input
              type="text"
              placeholder="Postcode"
              value={postcode}
              onChange={(e) => setPostcode(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:bg-white outline-none uppercase text-sm"
              required
              aria-label="Postcode"
            />
            {result && (
              <button type="submit" disabled={loading} className="px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold" aria-label="Track">
                {loading ? <Spinner className="w-4 h-4 text-white" /> : <Icon d={ICON.search} className="w-4 h-4" strokeWidth={2} />}
              </button>
            )}
          </div>
          {!result && (
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand-700 text-white py-3.5 rounded-lg font-semibold hover:bg-brand-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading && <Spinner className="w-5 h-5 text-white" />}
              {loading ? "Searching…" : "Track my delivery"}
            </button>
          )}
        </form>

        {error && (
          <div className="bg-red-50 border border-red-100 text-red-600 px-6 py-4 rounded-xl text-center mb-6 animate-slide-up">{error}</div>
        )}

        {result && h && (
          <div className="space-y-4 animate-slide-up">
            {/* Hero */}
            <div className="rounded-xl bg-ink text-white relative overflow-hidden">
              <div className="h-1.5" style={{ background: brand }} />
              <div className="p-6 sm:p-8">
                <p className="text-slate-400 text-sm font-medium tabular">{result.order.trackingNumber}</p>
                <h2 className="font-wide font-extrabold text-3xl sm:text-[40px] leading-[1.05] tracking-[-0.02em] mt-1">{h.title}</h2>
                {result.live.eta && ["IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(result.order.status) ? (
                  <div className="mt-4">
                    <p className="text-slate-300 text-sm">Arriving between</p>
                    <p className="font-wide font-extrabold text-signal-400 text-4xl sm:text-5xl tabular leading-none mt-1">
                      {formatTime(result.live.eta.from)}–{formatTime(result.live.eta.to)}
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-300 mt-2 text-lg">{h.sub}</p>
                )}
                {result.live.stopsBefore != null && result.order.status === "OUT_FOR_DELIVERY" && result.live.stopsBefore > 0 && (
                  <p className="inline-flex items-center gap-2 mt-5 bg-white/10 rounded-full px-4 py-1.5 text-sm font-semibold">
                    <span className="w-2 h-2 rounded-full bg-signal-400" />
                    {result.live.stopsBefore} stop{result.live.stopsBefore === 1 ? "" : "s"} before yours
                  </p>
                )}
                {checkedAt && ["IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(result.order.status) && (
                  <p className="text-slate-400 text-xs mt-4">Live. Updated at {formatTime(checkedAt)} and refreshes by itself.</p>
                )}
              </div>
            </div>

            {/* Money due at the door */}
            {result.order.amountToCollect && !result.order.paymentCollectedAt && !["DELIVERED", "FAILED", "CANCELLED"].includes(result.order.status) ? (
              <div className="bg-signal-100 border border-signal-300 rounded-xl px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-ink">To pay on delivery</p>
                  <p className="text-sm text-slate-700">Please have it ready for the driver: cash, card or bank transfer.</p>
                  {collectBreakdown(result.order).length > 1 && (
                    <p className="text-xs text-slate-600 mt-1">
                      {collectBreakdown(result.order)
                        .map((l) => `${l.label} ${formatMoney(l.amount)}`)
                        .join(" + ")}
                    </p>
                  )}
                </div>
                <p className="text-2xl font-extrabold font-wide tabular text-ink">{formatMoney(result.order.amountToCollect)}</p>
              </div>
            ) : null}

            {/* Progress steps */}
            {!["FAILED", "CANCELLED"].includes(result.order.status) && (
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
                <div className="flex items-start">
                  {STEPS.map((step, i) => {
                    const reached = i <= currentStep;
                    return (
                      <div key={step.key} className="flex-1 flex flex-col items-center relative">
                        {i > 0 && <div className="absolute top-4 right-1/2 w-full h-1 -z-0 rounded-full" style={{ background: i <= currentStep ? brand : "#e2e8f0" }} />}
                        <div
                          className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${reached ? "text-white" : "bg-slate-100 text-slate-400"}`}
                          style={reached ? { background: brand } : undefined}
                        >
                          {reached ? <Icon d={ICON.check} className="w-4 h-4" strokeWidth={3} /> : i + 1}
                        </div>
                        <span className={`text-[10px] sm:text-xs mt-2 text-center leading-tight ${i === currentStep ? "font-bold text-slate-900" : "text-slate-500"}`}>{step.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {showMap && (
              <LiveMap markers={markers} lines={lines} scrollZoom={false} maxZoom={14} fitKey={result.live.van ? "van" : "home"} className="h-72 sm:h-80 rounded-xl border border-slate-200 shadow-card" />
            )}

            {/* Proof */}
            {result.order.status === "DELIVERED" && (result.order.proofPhoto || result.order.proofSignature) && (
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card">
                <p className="font-bold text-slate-900 mb-1">Proof of delivery</p>
                {result.order.recipientName && <p className="text-sm text-slate-600 mb-3">Received by {result.order.recipientName}</p>}
                {result.order.safePlace && <p className="text-sm text-slate-600 mb-3">Left in a safe place: {result.order.safePlace}</p>}
                <div className="grid grid-cols-3 gap-3">
                  {[result.order.proofPhoto, result.order.proofPhoto2].filter(Boolean).map((src, i) => (
                    <a key={i} href={src!} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src!} alt={`Your delivery, photo ${i + 1}`} className="rounded-lg border border-slate-200 w-full aspect-square object-cover" />
                    </a>
                  ))}
                  {result.order.proofSignature && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={result.order.proofSignature} alt="Signature" className="rounded-lg border border-slate-200 w-full aspect-square object-contain bg-white p-3" />
                  )}
                </div>
              </div>
            )}

            {result.order.status === "DELIVERED" && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-card">
                <Feedback
                  tracking={result.order.trackingNumber}
                  postcode={result.order.postcode}
                  done={result.order.rating ? { rating: result.order.rating, feedback: result.order.feedback } : null}
                />
              </div>
            )}

            {/* Details + history */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-card space-y-3 text-sm">
                <div>
                  <p className="text-xs text-slate-400 font-semibold">Delivering to</p>
                  <p className="font-medium text-slate-900">{result.order.customerName}</p>
                  <p className="text-slate-600">
                    {result.order.deliveryAddress}, {result.order.postcode}
                  </p>
                </div>
                {result.order.description && (
                  <div>
                    <p className="text-xs text-slate-400 font-semibold">Items</p>
                    <p className="text-slate-800">{result.order.description}</p>
                  </div>
                )}
                {result.order.services.length > 0 && (
                  <div>
                    <p className="text-xs text-slate-400 font-semibold">Included</p>
                    <p className="text-slate-800">{result.order.services.map((s) => s.name).join(", ")}</p>
                  </div>
                )}
                {result.order.driver && (
                  <div>
                    <p className="text-xs text-slate-400 font-semibold">Your driver</p>
                    <p className="text-slate-800">{result.order.driver.name}</p>
                  </div>
                )}
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-card">
                <p className="text-xs text-slate-400 font-semibold mb-3">History</p>
                <ol className="relative border-l-2 border-slate-100 ml-1.5 space-y-3">
                  {(result.order.events.length ? [...result.order.events].reverse() : [{ status: "PENDING", note: "Order received", createdAt: result.order.createdAt }]).map((e, i) => (
                    <li key={i} className="ml-4 text-sm">
                      <span className="absolute -left-[6px] w-2.5 h-2.5 rounded-full ring-4 ring-white" style={{ background: i === 0 ? brand : "#cbd5e1" }} />
                      <p className={i === 0 ? "font-semibold text-slate-900" : "text-slate-700"}>{e.note || e.status}</p>
                      <p className="text-xs text-slate-400">
                        {new Date(e.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {formatTime(e.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {(result.order.company?.phone || result.order.company?.email) && (
              <p className="text-center text-sm text-slate-500 pt-2">
                Questions? Contact {companyName}
                {result.order.company?.phone && (
                  <>
                    {" "}
                    on{" "}
                    <a href={`tel:${result.order.company.phone}`} className="font-semibold text-slate-700">
                      {result.order.company.phone}
                    </a>
                  </>
                )}
                {result.order.company?.email && (
                  <>
                    {" "}
                    ·{" "}
                    <a href={`mailto:${result.order.company.email}`} className="font-semibold text-slate-700">
                      {result.order.company.email}
                    </a>
                  </>
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Spinner />
        </div>
      }
    >
      <TrackInner />
    </Suspense>
  );
}
