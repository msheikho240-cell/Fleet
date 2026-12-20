"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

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
    <div className="min-h-screen bg-gray-50">
      {/* Nav */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">D</span>
            </div>
            <span className="text-xl font-bold text-gray-900">DXP Courier</span>
          </Link>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-bold text-center mb-8">Track Your Delivery</h1>

        <form onSubmit={handleTrack} className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 mb-8">
          <div className="grid md:grid-cols-2 gap-4 mb-4">
            <input
              type="text"
              placeholder="Tracking Number (e.g. DXP-12345678)"
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              className="px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
              required
            />
            <input
              type="text"
              placeholder="Delivery Postcode"
              value={postcode}
              onChange={(e) => setPostcode(e.target.value)}
              className="px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-600 text-white py-3 rounded-lg font-semibold hover:bg-brand-700 transition disabled:opacity-50"
          >
            {loading ? "Searching..." : "Track"}
          </button>
        </form>

        {error && (
          <div className="bg-red-50 text-red-700 px-6 py-4 rounded-xl text-center mb-8">{error}</div>
        )}

        {order && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            {/* Header */}
            <div className="bg-brand-600 text-white p-6">
              <p className="text-sm text-blue-200">Tracking Number</p>
              <p className="text-2xl font-bold">{order.trackingNumber}</p>
              <p className="text-blue-100 mt-1">{order.description || "Package"}</p>
            </div>

            {/* Status timeline */}
            <div className="p-6">
              {order.status === "FAILED" ? (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                  <p className="font-semibold text-red-700">Delivery Failed</p>
                  {order.failureReason && <p className="text-red-600 text-sm mt-1">{order.failureReason}</p>}
                </div>
              ) : (
                <div className="flex items-center justify-between mb-8">
                  {STATUS_STEPS.map((step, i) => (
                    <div key={step} className="flex items-center flex-1">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                            i <= currentStep
                              ? "bg-brand-600 text-white"
                              : "bg-gray-200 text-gray-400"
                          }`}
                        >
                          {i <= currentStep ? "\u2713" : i + 1}
                        </div>
                        <span className="text-xs text-gray-500 mt-1 text-center max-w-[80px]">
                          {STATUS_LABELS[step]}
                        </span>
                      </div>
                      {i < STATUS_STEPS.length - 1 && (
                        <div
                          className={`flex-1 h-1 mx-2 rounded ${
                            i < currentStep ? "bg-brand-600" : "bg-gray-200"
                          }`}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Details */}
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">Recipient</p>
                  <p className="font-medium">{order.customerName}</p>
                </div>
                <div>
                  <p className="text-gray-500">Delivery Address</p>
                  <p className="font-medium">{order.deliveryAddress}</p>
                </div>
                {order.driver && (
                  <div>
                    <p className="text-gray-500">Driver</p>
                    <p className="font-medium">{order.driver.name}</p>
                  </div>
                )}
                {order.deliveredAt && (
                  <div>
                    <p className="text-gray-500">Delivered At</p>
                    <p className="font-medium">{new Date(order.deliveredAt).toLocaleString("en-GB")}</p>
                  </div>
                )}
              </div>

              {/* Proof photo */}
              {order.proofPhoto && (
                <div className="mt-6 border-t border-gray-100 pt-6">
                  <p className="text-sm font-medium text-gray-700 mb-3">Proof of Delivery</p>
                  <img
                    src={order.proofPhoto}
                    alt="Delivery proof"
                    className="rounded-lg max-w-sm border border-gray-200"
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
