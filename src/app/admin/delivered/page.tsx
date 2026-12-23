"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMoney, paymentMethodLabel } from "@/lib/tracking";
import { localDateKey } from "@/lib/dates";
import { deliveryDue } from "@/lib/due";
import { downloadCsv } from "@/lib/csv";
import { api, btnSecondary, EmptyState, ICON, Icon, PageHeader, Spinner } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import OrderDrawer from "@/components/dispatch/OrderDrawer";
import OrderFormModal from "@/components/dispatch/OrderFormModal";
import type { EditableOrder, Order } from "@/components/dispatch/types";

type DeliveredOrder = Order & {
  proofPhoto: string | null;
  proofPhoto2: string | null;
  proofSignature: string | null;
  recipientName: string | null;
  safePlace: string | null;
};

const PAGE_SIZE = 50;

/** Delivery-date ranges for the quick filter */
function rangeFor(key: string): { from?: string; to?: string } {
  const today = new Date();
  const back = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return localDateKey(d);
  };
  switch (key) {
    case "today":
      return { from: localDateKey(today), to: localDateKey(today) };
    case "7":
      return { from: back(6), to: localDateKey(today) };
    case "30":
      return { from: back(29), to: localDateKey(today) };
    default:
      return {};
  }
}

const RANGES = [
  { key: "all", label: "All time" },
  { key: "today", label: "Today" },
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
];

export default function DeliveredPage() {
  const [orders, setOrders] = useState<DeliveredOrder[] | null>(null);
  const [total, setTotal] = useState(0);
  const [collected, setCollected] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [range, setRange] = useState("all");
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditableOrder | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => setPage(1), [debounced, range]);

  const params = useCallback(
    (extra: Record<string, string> = {}) => {
      const p = new URLSearchParams({ status: "DELIVERED", sort: "delivered", ...extra });
      if (debounced) p.set("q", debounced);
      const r = rangeFor(range);
      if (r.from) p.set("from", r.from);
      if (r.to) p.set("to", r.to);
      return p;
    },
    [debounced, range]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api<{ orders: DeliveredOrder[]; total: number; pages: number; collected: number }>(
        `/api/orders?${params({ page: String(page), limit: String(PAGE_SIZE) })}`
      );
      setOrders(d.orders);
      setTotal(d.total);
      setPages(Math.max(1, d.pages));
      setCollected(d.collected || 0);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not load delivered orders", "error");
    } finally {
      setLoading(false);
    }
  }, [params, page]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const d = await api<{ orders: DeliveredOrder[] }>(`/api/orders?${params({ limit: "500" })}`);
      downloadCsv(
        `delivered-${localDateKey()}.csv`,
        d.orders.map((o) => ({
          deliveredAt: o.deliveredAt ? new Date(o.deliveredAt).toLocaleString("en-GB") : "",
          deliveryDate: o.scheduledFor ? o.scheduledFor.slice(0, 10) : "",
          onTime: (() => {
            const d = deliveryDue(o);
            return d.level === "onTime" ? "On time" : d.level === "deliveredLate" ? d.label : "";
          })(),
          trackingNumber: o.trackingNumber,
          orderNumber: o.externalRef || "",
          customerName: o.customerName,
          customerPhone: o.customerPhone || "",
          deliveryAddress: o.deliveryAddress,
          postcode: o.postcode,
          description: o.description || "",
          driver: o.driver?.name || "",
          receivedBy: o.recipientName || (o.safePlace ? `Safe place: ${o.safePlace}` : ""),
          sellingPrice: o.sellingPrice ?? "",
          amountCollected: o.amountCollected ?? "",
          paymentMethod: paymentMethodLabel(o.paymentMethod),
          services: o.services.map((s) => `${s.name}:${s.price}`).join(";"),
          attempts: o.attempts || 0,
        }))
      );
      toast(`Exported ${d.orders.length} delivered orders`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Export failed", "error");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      <PageHeader
        title="Delivered"
        subtitle={
          orders
            ? `${total} delivered order${total === 1 ? "" : "s"}${collected > 0 ? ` · ${formatMoney(collected)} collected at the door` : ""}`
            : "Every completed delivery, with its proof"
        }
        actions={
          <button onClick={exportCsv} className={btnSecondary} disabled={exporting || !total}>
            {exporting ? <Spinner className="w-4 h-4" /> : <Icon d={ICON.download} className="w-4 h-4" />} Export
          </button>
        }
      />

      <div className="flex flex-col lg:flex-row gap-3 mb-4">
        <div className="relative lg:w-96">
          <Icon d={ICON.search} className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Order no., tracking, postcode or customer name"
            aria-label="Search delivered orders"
            className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none shadow-card"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              aria-pressed={range === r.key}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${
                range === r.key ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
        {!orders ? (
          <div className="p-16 flex justify-center">
            <Spinner className="w-6 h-6 text-brand-600" />
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ICON.check}
            title={debounced || range !== "all" ? "No delivered orders match" : "No deliveries yet"}
            text={debounced || range !== "all" ? "Try another order number, postcode or name, or a wider date range." : "Completed deliveries appear here with their photos and signature."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className={`w-full text-sm ${loading ? "opacity-60" : ""}`}>
              <thead className="bg-slate-50/80 border-b border-slate-100">
                <tr>
                  {["Delivered", "Order", "Customer", "Postcode", "Driver", "Payment", "Proof"].map((h) => (
                    <th key={h} className="p-4 text-left font-semibold text-slate-500 text-xs">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => {
                  const photos = [o.proofPhoto, o.proofPhoto2].filter(Boolean) as string[];
                  return (
                    <tr key={o.id} onClick={() => setOpenId(o.id)} className="hover:bg-slate-50/70 cursor-pointer">
                      <td className="p-4 whitespace-nowrap">
                        {o.deliveredAt ? (
                          <>
                            <p className="font-semibold text-slate-800">
                              {new Date(o.deliveredAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                            </p>
                            <p className="text-xs text-slate-500">{new Date(o.deliveredAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
                            <OnTime order={o} />
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span className="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-lg">{o.trackingNumber}</span>
                        {o.externalRef && <p className="text-xs text-slate-500 mt-1">No. {o.externalRef}</p>}
                      </td>
                      <td className="p-4">
                        <p className="font-semibold text-slate-900">{o.customerName}</p>
                        <p className="text-xs text-slate-500 max-w-[220px] truncate">{o.description || o.deliveryAddress}</p>
                      </td>
                      <td className="p-4 font-mono text-xs text-slate-600 whitespace-nowrap">{o.postcode}</td>
                      <td className="p-4 text-slate-700 whitespace-nowrap">{o.driver?.name || "—"}</td>
                      <td className="p-4 whitespace-nowrap">
                        {o.paymentCollectedAt && o.amountCollected != null ? (
                          <>
                            <p className="font-semibold text-slate-900 tabular">{formatMoney(o.amountCollected)}</p>
                            <p className={`text-xs ${o.amountToCollect && o.amountCollected + 0.005 < o.amountToCollect ? "text-red-600 font-semibold" : "text-slate-500"}`}>
                              {paymentMethodLabel(o.paymentMethod)}
                              {o.amountToCollect && o.amountCollected + 0.005 < o.amountToCollect ? " · short" : ""}
                            </p>
                          </>
                        ) : (
                          <span className="text-xs text-slate-500">Paid</span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          {photos.map((src, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={src} alt={`Delivery photo ${i + 1}`} className="w-9 h-9 rounded-md object-cover border border-slate-200" />
                          ))}
                          {o.proofSignature && (
                            <span className="text-[11px] font-semibold text-brand-700 bg-brand-50 rounded px-1.5 py-0.5 ml-1">Signed</span>
                          )}
                          {!o.proofSignature && o.safePlace && (
                            <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 rounded px-1.5 py-0.5 ml-1">Safe place</span>
                          )}
                          {!photos.length && !o.proofSignature && !o.safePlace && <span className="text-xs text-slate-400">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {orders && pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm">
            <span className="text-slate-500">
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1 || loading} className={btnSecondary}>
                Previous
              </button>
              <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages || loading} className={btnSecondary}>
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {editing && <OrderFormModal order={editing} prefixes={[]} onClose={() => setEditing(null)} onSaved={load} />}
      {openId && (
        <OrderDrawer
          orderId={openId}
          onClose={() => setOpenId(null)}
          onChanged={load}
          onEdit={(o) => {
            setOpenId(null);
            setEditing(o);
          }}
        />
      )}
    </div>
  );
}

/** Was it delivered by the customer's delivery date? */
function OnTime({ order }: { order: DeliveredOrder }) {
  const d = deliveryDue(order);
  if (d.level === "onTime") return <p className="text-[11px] font-semibold text-brand-700 mt-0.5">On time</p>;
  if (d.level === "deliveredLate") return <p className="text-[11px] font-bold text-red-700 mt-0.5">{d.label}</p>;
  return null;
}
