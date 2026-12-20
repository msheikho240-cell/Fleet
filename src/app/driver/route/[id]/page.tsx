"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";

interface Order {
  id: string;
  trackingNumber: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  notes: string | null;
  proofPhoto: string | null;
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [failureReason, setFailureReason] = useState("");
  const [showFail, setShowFail] = useState(false);

  useEffect(() => {
    // Fetch single order using the orders list endpoint and find by id
    fetch(`/api/orders`)
      .then((r) => r.json())
      .then((d) => {
        const found = (d.orders || []).find((o: Order) => o.id === id);
        setOrder(found || null);
        setLoading(false);
      });
  }, [id]);

  const updateStatus = async (status: string) => {
    setUpdating(true);
    const body: Record<string, string> = { status };
    if (status === "FAILED") body.failureReason = failureReason;

    await fetch(`/api/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    // Refresh
    const res = await fetch(`/api/orders`);
    const data = await res.json();
    const found = (data.orders || []).find((o: Order) => o.id === id);
    setOrder(found || null);
    setUpdating(false);
    setShowFail(false);
  };

  const uploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    const formData = new FormData();
    formData.append("photo", file);

    await fetch(`/api/orders/${id}/proof`, {
      method: "POST",
      body: formData,
    });

    // Refresh
    const res = await fetch(`/api/orders`);
    const data = await res.json();
    const found = (data.orders || []).find((o: Order) => o.id === id);
    setOrder(found || null);
    setUploading(false);
  };

  if (loading) return <div className="p-8 text-gray-400">Loading...</div>;
  if (!order) return <div className="p-8 text-gray-400">Order not found</div>;

  const isActive = !["DELIVERED", "FAILED"].includes(order.status);

  return (
    <div className="p-8 max-w-2xl">
      <button onClick={() => router.back()} className="text-brand-600 text-sm mb-4 hover:underline flex items-center gap-1">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-100">
          <p className="text-xs text-gray-400 font-mono">{order.trackingNumber}</p>
          <h2 className="text-xl font-bold mt-1">{order.customerName}</h2>
          <p className="text-gray-500 text-sm mt-1">{order.deliveryAddress}, {order.postcode}</p>
          {order.customerPhone && <p className="text-gray-500 text-sm">Tel: {order.customerPhone}</p>}
          {order.description && <p className="text-gray-400 text-sm mt-2">{order.description}</p>}
          {order.notes && (
            <div className="mt-3 bg-yellow-50 text-yellow-800 text-sm p-3 rounded-lg">
              <strong>Notes:</strong> {order.notes}
            </div>
          )}
        </div>

        {isActive && (
          <div className="p-6">
            <p className="text-sm font-medium text-gray-700 mb-3">Update Status</p>
            <div className="flex flex-wrap gap-2 mb-4">
              {order.status === "ASSIGNED" && (
                <button
                  onClick={() => updateStatus("IN_TRANSIT")}
                  disabled={updating}
                  className="px-4 py-2 bg-yellow-500 text-white rounded-lg text-sm font-medium hover:bg-yellow-600 disabled:opacity-50"
                >
                  Start Route
                </button>
              )}
              {["ASSIGNED", "IN_TRANSIT"].includes(order.status) && (
                <button
                  onClick={() => updateStatus("OUT_FOR_DELIVERY")}
                  disabled={updating}
                  className="px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-50"
                >
                  Out for Delivery
                </button>
              )}
              <button
                onClick={() => setShowFail(true)}
                disabled={updating}
                className="px-4 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50"
              >
                Failed
              </button>
            </div>

            {showFail && (
              <div className="bg-red-50 p-4 rounded-lg mb-4">
                <label className="block text-sm font-medium text-red-700 mb-1">Reason for failure</label>
                <input
                  value={failureReason}
                  onChange={(e) => setFailureReason(e.target.value)}
                  className="w-full px-3 py-2 border border-red-300 rounded-lg text-sm mb-2"
                  placeholder="e.g. No answer, wrong address"
                />
                <button
                  onClick={() => updateStatus("FAILED")}
                  disabled={updating}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium"
                >
                  Confirm Failed
                </button>
              </div>
            )}

            <div className="border-t border-gray-100 pt-4 mt-4">
              <p className="text-sm font-medium text-gray-700 mb-3">Proof of Delivery</p>
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {uploading ? "Uploading..." : "Take Photo & Deliver"}
                <input type="file" accept="image/*" capture="environment" onChange={uploadProof} className="hidden" />
              </label>
            </div>
          </div>
        )}

        {order.proofPhoto && (
          <div className="p-6 border-t border-gray-100">
            <p className="text-sm font-medium text-gray-700 mb-2">Delivery Photo</p>
            <img src={order.proofPhoto} alt="Proof" className="rounded-lg max-w-sm border border-gray-200" />
          </div>
        )}
      </div>
    </div>
  );
}
