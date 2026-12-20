"use client";

import { useState, useEffect } from "react";

interface Route {
  id: string;
  name: string;
  date: string;
  driver: { name: string };
  vehicle: { registration: string; make: string; model: string } | null;
  orders: { id: string; status: string; customerName: string; postcode: string }[];
  startedAt: string | null;
  completedAt: string | null;
}

export default function RoutesPage() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/routes")
      .then((r) => r.json())
      .then((d) => { setRoutes(d.routes || []); setLoading(false); });
  }, []);

  return (
    <div className="p-6 lg:p-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Routes</h1>
        <p className="text-slate-500 text-sm mt-0.5">View all delivery routes and their progress</p>
      </div>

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
          <p className="text-slate-500 font-medium mb-1">No routes yet</p>
          <p className="text-slate-400 text-sm">Go to Dispatch, select orders, and create a route.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {routes.map((route) => {
            const delivered = route.orders.filter((o) => o.status === "DELIVERED").length;
            const progress = route.orders.length ? Math.round((delivered / route.orders.length) * 100) : 0;
            return (
              <div key={route.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-card hover:shadow-card-hover transition-all">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-slate-900">{route.name}</h3>
                    <p className="text-sm text-slate-500">
                      {new Date(route.date).toLocaleDateString("en-GB")} &middot; {route.driver.name}
                      {route.vehicle && ` \u2022 ${route.vehicle.registration}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-700">{delivered}/{route.orders.length}</span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${progress === 100 ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-brand-50 text-brand-700 border border-brand-100"}`}>
                      {progress}%
                    </span>
                  </div>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden mb-4">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${progress === 100 ? "bg-gradient-to-r from-emerald-500 to-emerald-600" : "bg-gradient-to-r from-brand-500 to-brand-600"}`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {route.orders.map((o) => (
                    <span
                      key={o.id}
                      className={`text-xs px-2.5 py-1 rounded-lg font-medium ${
                        o.status === "DELIVERED"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                          : "bg-slate-50 text-slate-600 border border-slate-100"
                      }`}
                    >
                      {o.customerName} ({o.postcode})
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
