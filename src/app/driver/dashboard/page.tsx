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

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  PENDING: { bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400" },
  ASSIGNED: { bg: "bg-blue-50", text: "text-blue-700", dot: "bg-blue-500" },
  IN_TRANSIT: { bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
  OUT_FOR_DELIVERY: { bg: "bg-orange-50", text: "text-orange-700", dot: "bg-orange-500" },
  DELIVERED: { bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
  FAILED: { bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500" },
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
  const progress = totalOrders > 0 ? Math.round((delivered / totalOrders) * 100) : 0;

  return (
    <div className="p-6 lg:p-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Today&apos;s Deliveries</h1>
        <p className="text-slate-500 text-sm mt-0.5">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: "Total", value: totalOrders, gradient: "from-brand-500 to-brand-600", bg: "bg-brand-50", textColor: "text-brand-700" },
          { label: "Delivered", value: delivered, gradient: "from-emerald-500 to-emerald-600", bg: "bg-emerald-50", textColor: "text-emerald-700" },
          { label: "Remaining", value: pending, gradient: "from-amber-500 to-orange-500", bg: "bg-amber-50", textColor: "text-amber-700" },
        ].map((s) => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-6 border border-slate-100 shadow-card`}>
            <div className="flex items-center justify-between mb-2">
              <div className={`w-10 h-10 bg-gradient-to-br ${s.gradient} rounded-xl flex items-center justify-center`}>
                <span className="text-lg font-bold text-white">{s.value}</span>
              </div>
            </div>
            <p className={`text-3xl font-bold ${s.textColor} animate-count-up`}>{s.value}</p>
            <p className="text-sm text-slate-500 font-medium">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Progress bar */}
      {totalOrders > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-8 shadow-card">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-slate-700">Today&apos;s Progress</span>
            <span className="text-sm font-bold text-brand-600">{progress}%</span>
          </div>
          <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-1000"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <svg className="animate-spin w-8 h-8 text-brand-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      ) : routes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center shadow-card">
          <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
            </svg>
          </div>
          <p className="text-slate-400 font-medium">No routes assigned for today</p>
        </div>
      ) : (
        routes.map((route) => (
          <div key={route.id} className="bg-white rounded-2xl border border-slate-200 mb-4 overflow-hidden shadow-card hover:shadow-card-hover transition-all">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">{route.name}</h3>
                {route.vehicle && (
                  <p className="text-xs text-slate-500 mt-0.5">{route.vehicle.make} {route.vehicle.model} &mdash; {route.vehicle.registration}</p>
                )}
              </div>
              <span className="text-xs font-semibold text-brand-600 bg-brand-50 px-3 py-1 rounded-lg border border-brand-100">
                {route.orders.length} stops
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {route.orders.map((order) => {
                const style = STATUS_STYLES[order.status] || { bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400" };
                return (
                  <Link
                    key={order.id}
                    href={`/driver/route/${order.id}`}
                    className="flex items-center justify-between p-5 hover:bg-slate-50/50 transition-colors group"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{order.customerName}</p>
                      <p className="text-xs text-slate-500">{order.deliveryAddress}, {order.postcode}</p>
                      {order.description && <p className="text-xs text-slate-400 mt-0.5">{order.description}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${style.bg} ${style.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                        {order.status.replace(/_/g, " ")}
                      </span>
                      <svg className="w-4 h-4 text-slate-300 group-hover:text-brand-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
