"use client";

import { useEffect, useState } from "react";
import { collectBreakdown, formatMoney, STATUS_LABELS } from "@/lib/tracking";
import { formatDuration, kmToMiles } from "@/lib/route-math";
import { api, btnPrimary, ICON, Icon, PageLoader } from "@/components/ui/kit";

interface Data {
  route: {
    id: string;
    name: string;
    date: string;
    distanceKm: number | null;
    estimatedMinutes: number | null;
    driver: { name: string; phone: string | null };
    vehicle: { registration: string; make: string; model: string } | null;
    orders: {
      id: string;
      trackingNumber: string;
      status: string;
      customerName: string;
      customerPhone: string | null;
      deliveryAddress: string;
      postcode: string;
      description: string | null;
      notes: string | null;
      deliverySequence: number | null;
      sellingPrice: number | null;
      amountToCollect: number | null;
      services: { name: string; price: number }[];
    }[];
  };
  depotPostcode: string;
  company: { name: string; phone: string | null } | null;
}

/** Printable driver sheet: one row per stop with a box for the customer's signature. */
export default function PrintManifest({ params }: { params: { id: string } }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Data>(`/api/routes/${params.id}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [params.id]);

  if (error) return <div className="p-8 text-red-600">{error}</div>;
  if (!data) return <PageLoader />;
  const { route } = data;
  const services = route.orders.reduce((s, o) => s + o.services.length, 0);
  const cod = route.orders.filter((o) => o.amountToCollect && o.amountToCollect > 0);
  const codTotal = cod.reduce((s, o) => s + (o.amountToCollect || 0), 0);
  const codItems = cod.reduce((s, o) => s + (o.sellingPrice || 0), 0);
  const codServices = cod.reduce((s, o) => s + o.services.reduce((t, x) => t + (x.price || 0), 0), 0);

  return (
    <div className="bg-white min-h-screen p-6 sm:p-10 max-w-4xl mx-auto text-slate-900">
      <div className="no-print flex justify-end mb-6">
        <button onClick={() => window.print()} className={btnPrimary}>
          <Icon d={ICON.printer} className="w-4 h-4" /> Print
        </button>
      </div>

      <header className="flex justify-between items-start border-b-2 border-slate-900 pb-4 mb-6">
        <div>
          <p className="text-xs text-slate-500">{data.company?.name || "Delivery"} · Driver manifest</p>
          <h1 className="text-2xl font-bold">{route.name}</h1>
          <p className="text-sm text-slate-600">
            {new Date(route.date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <div className="text-right text-sm">
          <p>
            <b>Driver:</b> {route.driver.name}
          </p>
          {route.vehicle && (
            <p>
              <b>Van:</b> {route.vehicle.registration} ({route.vehicle.make} {route.vehicle.model})
            </p>
          )}
          <p>
            <b>Start:</b> {data.depotPostcode || "Depot"}
          </p>
          <p>
            {route.orders.length} stops · {services} services
            {cod.length > 0 && (
              <>
                {" "}
                · <b>Collect {formatMoney(codTotal)} from {cod.length} customer{cod.length === 1 ? "" : "s"}</b>
              </>
            )}
            {route.distanceKm != null && ` · ${kmToMiles(route.distanceKm).toFixed(0)} mi`}
            {route.estimatedMinutes != null && ` · ~${formatDuration(route.estimatedMinutes)}`}
          </p>
        </div>
      </header>

      {cod.length > 0 && (
        <div className="mb-4 border-2 border-black p-3 text-sm grid grid-cols-3 gap-2">
          <p>
            Items to collect
            <br />
            <b className="text-base">{formatMoney(codItems)}</b>
          </p>
          <p>
            Service fees to collect
            <br />
            <b className="text-base">{formatMoney(codServices)}</b>
          </p>
          <p>
            Total from {cod.length} customer{cod.length === 1 ? "" : "s"}
            <br />
            <b className="text-base">{formatMoney(codTotal)}</b>
          </p>
        </div>
      )}

      <ol className="space-y-0">
        {route.orders.map((o, i) => (
          <li key={o.id} className="print-break grid grid-cols-[40px_1fr_180px] gap-4 py-4 border-b border-slate-300">
            <div className="text-2xl font-bold">{o.deliverySequence ?? i + 1}</div>
            <div className="text-sm">
              <p className="font-bold text-base">
                {o.customerName} <span className="font-mono text-xs font-normal text-slate-500">{o.trackingNumber}</span>
              </p>
              <p>
                {o.deliveryAddress}, <b>{o.postcode}</b>
              </p>
              {o.customerPhone && <p>☎ {o.customerPhone}</p>}
              {o.description && <p className="mt-1">📦 {o.description}</p>}
              {o.services.length > 0 && (
                <p className="mt-1 font-semibold">
                  🔧 {o.services.map((s) => (s.price > 0 ? `${s.name} (${formatMoney(s.price)})` : s.name)).join(", ")}
                </p>
              )}
              {o.notes && <p className="mt-1 italic">Note: {o.notes}</p>}
              {o.amountToCollect ? (
                <div className="mt-1.5 inline-block border-2 border-black px-2.5 py-1">
                  <p className="font-bold">COLLECT {formatMoney(o.amountToCollect)}</p>
                  {collectBreakdown(o).length > 1 && (
                    <p className="text-xs">{collectBreakdown(o).map((l) => `${l.label} ${formatMoney(l.amount)}`).join(" + ")}</p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-xs font-semibold">Paid, nothing to collect</p>
              )}
              <p className="text-xs text-slate-500 mt-1">{STATUS_LABELS[o.status]}</p>
            </div>
            <div className="text-[10px] text-slate-500">
              <div className="border border-slate-400 h-14 rounded mb-1" />
              Signature
              <div className="border-b border-slate-400 h-5 mt-2" />
              Print name / time
            </div>
          </li>
        ))}
      </ol>

      <footer className="mt-6 text-xs text-slate-500">
        Printed {new Date().toLocaleString("en-GB")} {data.company?.phone ? `· Office ${data.company.phone}` : ""}
      </footer>
    </div>
  );
}
