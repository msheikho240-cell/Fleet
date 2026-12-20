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
    <div className="p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Routes</h1>

      {loading ? (
        <p className="text-gray-400">Loading...</p>
      ) : routes.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-400">
          <p>No routes yet. Go to Dispatch, select orders, and create a route.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {routes.map((route) => {
            const delivered = route.orders.filter((o) => o.status === "DELIVERED").length;
            return (
              <div key={route.id} className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-semibold text-gray-900">{route.name}</h3>
                    <p className="text-sm text-gray-500">
                      {new Date(route.date).toLocaleDateString("en-GB")} &middot; {route.driver.name}
                      {route.vehicle && ` &middot; ${route.vehicle.registration}`}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-gray-600">
                    {delivered}/{route.orders.length} delivered
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-green-500 h-2 rounded-full transition-all"
                    style={{ width: `${route.orders.length ? (delivered / route.orders.length) * 100 : 0}%` }}
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {route.orders.map((o) => (
                    <span
                      key={o.id}
                      className={`text-xs px-2 py-1 rounded ${
                        o.status === "DELIVERED" ? "bg-green-50 text-green-700" : "bg-gray-50 text-gray-600"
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
