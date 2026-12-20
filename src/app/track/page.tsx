"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "FleetDash";

interface OrderResult {
  trackingNumber: string;
  status: string;
  customerName: string;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  proofPhoto: string | null;
  deliveredAt: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
  driver: { name: string } | null;
}

const STATUS_STEPS = ["PENDING", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"];
const STATUS_LABELS: Record<string, string> = {
  PENDING: "Order Received",
  ASSIGNED: "Assigned to Driver",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  FAILED: "Delivery Failed",
};

export default function TrackPage() {
  const searchParams = useSearchParams();
  const [tracking, setTracking] = useState(searchParams.get("tracking") || "");
  const [postcode, setPostcode] = useState(searchParams.get("postcode") || "");
  const [order, setOrder] = useState<OrderResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get("tracking") && searchParams.get("postcode")) {
      handleTrack();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTrack = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError("");
    setOrder(null);
    setLoading(true);

    try {
      const res = await fetch(
        `/api/tracking?tracking=${encodeURIComponent(tracking)}&postcode=${encodeURIComponent(postcode)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not find order");
        return;
      }
      setOrder(data.order);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const currentStep = order ? STATUS_STEPS.indexOf(order.status) : -1;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Nav */}
      <nav className="bg-white/80 backdrop-blur-xl border-b border-slate-100 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-brand-700 rounded-xl flex items-center justify-center shadow-glow">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="text-xl font-bold bg-gradient-to-r from-slate-900 to-slate-600 bg-clip-text text-transparent">{APP}</span>
          </Link>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-6 py-16 animate-fade-in">
        <div className="text-center mb-10">
          <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 mb-2">Track Your Delivery</h1>
          <p className="text-slate-500 text-lg">Enter your tracking number and postcode</p>
        </div>

        <form onSubmit={handleTrack} className="bg-white rounded-2xl p-8 shadow-card border border-slate-200 mb-10">
          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Tracking Number</label>
              <input
                type="text"
                placeholder="e.g. DXP-12345678"
                value={tracking}
                onChange={(e) => setTracking(e.target.value)}
                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white outline-none transition-all"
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
                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white outline-none transition-all"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-brand-600 to-brand-700 text-white py-3.5 rounded-xl font-semibold hover:from-brand-700 hover:to-brand-800 transition-all hover:shadow-lg active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Searching...
              </span>
            ) : "Track My Delivery"}
          </button>
        </form>

        {error && (
          <div className="bg-red-50 border border-red-100 text-red-600 px-6 py-4 rounded-2xl text-center mb-10 flex items-center justify-center gap-2 animate-slide-up">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            {error}
          </div>
        )}

        {order && (
          <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden animate-slide-up">
            {/* Header */}
            <div className="bg-gradient-to-r from-brand-600 to-brand-700 p-8">
              <p className="text-brand-200 text-sm font-medium mb-1">Tracking Number</p>
              <p className="text-3xl font-bold text-white">{order.trackingNumber}</p>
              <p className="text-brand-200 mt-1">{order.description || "Package"}</p>
            </div>

            {/* Status timeline */}
            <div className="p-8">
              {order.status === "FAILED" ? (
                <div className="bg-red-50 border border-red-100 rounded-2xl p-5 mb-6 flex items-center gap-3">
                  <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-bold text-red-700">Delivery Failed</p>
                    {order.failureReason && <p className="text-red-600 text-sm mt-0.5">{order.failureReason}</p>}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between mb-10">
                  {STATUS_STEPS.map((step, i) => (
                    <div key={step} className="flex items-center flex-1">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold transition-all ${
                            i <= currentStep
                              ? "bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-glow"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {i <= currentStep ? (
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                            </svg>
                          ) : i + 1}
                        </div>
                        <span className="text-[10px] text-slate-500 mt-2 text-center max-w-[80px] font-medium">
                          {STATUS_LABELS[step]}
                        </span>
                      </div>
                      {i < STATUS_STEPS.length - 1 && (
                        <div className={`flex-1 h-1 mx-3 rounded-full transition-all ${i < currentStep ? "bg-brand-500" : "bg-slate-200"}`} />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Details */}
              <div className="grid md:grid-cols-2 gap-5">
                {[
                  { label: "Recipient", value: order.customerName },
                  { label: "Delivery Address", value: order.deliveryAddress },
                  ...(order.driver ? [{ label: "Driver", value: order.driver.name }] : []),
                  ...(order.deliveredAt ? [{ label: "Delivered At", value: new Date(order.deliveredAt).toLocaleString("en-GB") }] : []),
                ].map((d) => (
                  <div key={d.label} className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                    <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1">{d.label}</p>
                    <p className="font-medium text-slate-900">{d.value}</p>
                  </div>
                ))}
              </div>

              {/* Proof photo */}
              {order.proofPhoto && (
                <div className="mt-8 border-t border-slate-100 pt-8">
                  <p className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                    </svg>
                    Proof of Delivery
                  </p>
                  <img
                    src={order.proofPhoto}
                    alt="Delivery proof"
                    className="rounded-2xl max-w-sm border border-slate-200 shadow-card"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
