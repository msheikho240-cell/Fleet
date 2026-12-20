"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

interface Order {
  id: string;
  trackingNumber: string;
  status: string;
  customerName: string;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
}

interface Route {
  id: string;
  name: string;
  date: string;
  vehicle: { registration: string; make: string; model: string } | null;
  orders: Order[];
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-gray-100 text-gray-700",
  ASSIGNED: "bg-blue-100 text-blue-700",
  IN_TRANSIT: "bg-yellow-100 text-yellow-700",
  OUT_FOR_DELIVERY: "bg-orange-100 text-orange-700",
  DELIVERED: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
};

export default function DriverDashboard() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    fetch(`/api/routes?date=${today}`)
      .then((r) => r.json())
      .then((d) => { setRoutes(d.routes || []); setLoading(false); });
  }, []);

  const totalOrders = routes.reduce((sum, r) => sum + r.orders.length, 0);
  const delivered = routes.reduce((sum, r) => sum + r.orders.filter((o) => o.status === "DELIVERED").length, 0);
  const pending = totalOrders - delivered;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Today&apos;s Deliveries</h1>
      <p className="text-gray-500 text-sm mb-6">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: "Total", value: totalOrders, color: "bg-brand-50 text-brand-700" },
          { label: "Delivered", value: delivered, color: "bg-green-50 text-green-700" },
          { label: "Remaining", value: pending, color: "bg-orange-50 text-orange-700" },
        ].map((s) => (
          <div key={s.label} className={`rounded-xl p-6 ${s.color}`}>
            <p className="text-3xl font-bold">{s.value}</p>
            <p className="text-sm font-medium opacity-70">{s.label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : routes.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-400">
          <p>No routes assigned for today.</p>
        </div>
      ) : (
        routes.map((route) => (
          <div key={route.id} className="bg-white rounded-xl border border-gray-200 mb-4 overflow-hidden">
            <div className="p-4 border-b border-gray-100 bg-gray-50">
              <h3 className="font-semibold">{route.name}</h3>
              {route.vehicle && (
                <p className="text-xs text-gray-500">{route.vehicle.make} {route.vehicle.model} — {route.vehicle.registration}</p>
              )}
            </div>
            <div className="divide-y divide-gray-100">
              {route.orders.map((order) => (
                <Link
                  key={order.id}
                  href={`/driver/route/${order.id}`}
                  className="flex items-center justify-between p-4 hover:bg-gray-50 transition"
                >
                  <div>
                    <p className="font-medium text-sm">{order.customerName}</p>
                    <p className="text-xs text-gray-500">{order.deliveryAddress}, {order.postcode}</p>
                    {order.description && <p className="text-xs text-gray-400 mt-0.5">{order.description}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] || ""}`}>
                      {order.status}
                    </span>
                    <svg className="w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
