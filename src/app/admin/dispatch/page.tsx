"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface OrderService {
  id?: string;
  name: string;
  price: number;
  notes?: string;
}

interface Order {
  id: string;
  trackingNumber: string;
  status: string;
  customerName: string;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  sellingPrice: number | null;
  deliverySequence: number | null;
  driver: { name: string } | null;
  route: { name: string } | null;
  services: OrderService[];
}

interface Driver {
  id: string;
  name: string;
  email: string;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  PENDING: { bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400" },
  ASSIGNED: { bg: "bg-blue-50", text: "text-blue-700", dot: "bg-blue-500" },
  IN_TRANSIT: { bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
  OUT_FOR_DELIVERY: { bg: "bg-orange-50", text: "text-orange-700", dot: "bg-orange-500" },
  DELIVERED: { bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
  FAILED: { bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500" },
};

const AVAILABLE_SERVICES = [
  "Fitting",
  "Assembly",
  "Removal of Old Item",
  "Unpacking",
  "Room of Choice Delivery",
];

export default function DispatchPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showRoute, setShowRoute] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    const res = await fetch(`/api/orders?${params}`);
    const data = await res.json();
    setOrders(data.orders || []);
    setTotal(data.total || 0);
    setLoading(false);
  }, [statusFilter]);

  const fetchDrivers = async () => {
    const res = await fetch("/api/drivers");
    const data = await res.json();
    setDrivers(data.drivers || []);
  };

  useEffect(() => {
    fetchOrders();
    fetchDrivers();
  }, [fetchOrders]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedOrders = orders.filter((o) => selected.includes(o.id));

  const countByStatus = (s: string) => orders.filter((o) => o.status === s).length;

  return (
    <div className="p-6 lg:p-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dispatch Centre</h1>
          <p className="text-slate-500 text-sm mt-0.5">{total} orders &middot; {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <div className="flex gap-2.5">
          <button
            onClick={() => setShowImport(true)}
            className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-card"
          >
            <span className="flex items-center gap-2">
              <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
              Import CSV
            </span>
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2.5 bg-gradient-to-r from-brand-600 to-brand-700 text-white rounded-xl text-sm font-semibold hover:from-brand-700 hover:to-brand-800 transition-all shadow-card hover:shadow-card-hover"
          >
            <span className="flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              New Order
            </span>
          </button>
          {selected.length > 0 && (
            <button
              onClick={() => setShowRoute(true)}
              className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-xl text-sm font-semibold hover:from-emerald-600 hover:to-emerald-700 transition-all shadow-card animate-slide-up"
            >
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
                </svg>
                Plan Route ({selected.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Pending", count: countByStatus("PENDING"), icon: "M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z", gradient: "from-slate-500 to-slate-600", bg: "bg-slate-50" },
          { label: "In Transit", count: countByStatus("IN_TRANSIT") + countByStatus("OUT_FOR_DELIVERY"), icon: "M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0H21", gradient: "from-amber-500 to-orange-500", bg: "bg-amber-50" },
          { label: "Delivered", count: countByStatus("DELIVERED"), icon: "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z", gradient: "from-emerald-500 to-emerald-600", bg: "bg-emerald-50" },
          { label: "Failed", count: countByStatus("FAILED"), icon: "M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z", gradient: "from-red-500 to-rose-500", bg: "bg-red-50" },
        ].map((s) => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-5 border border-slate-100 shadow-card hover:shadow-card-hover transition-all duration-300`}>
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 bg-gradient-to-br ${s.gradient} rounded-xl flex items-center justify-center`}>
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d={s.icon} />
                </svg>
              </div>
            </div>
            <p className="text-3xl font-bold text-slate-900">{s.count}</p>
            <p className="text-sm text-slate-500 font-medium">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {["", "PENDING", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"].map((s) => {
          const style = s ? STATUS_STYLES[s] : null;
          return (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === s
                  ? "bg-brand-600 text-white shadow-glow"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
              }`}
            >
              {style && statusFilter !== s && <span className={`w-2 h-2 rounded-full ${style.dot}`} />}
              {s || "All Orders"}
            </button>
          );
        })}
      </div>

      {/* Orders table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200">
              <th className="p-4 text-left w-10">
                <input
                  type="checkbox"
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelected(orders.filter((o) => o.status === "PENDING").map((o) => o.id));
                    } else {
                      setSelected([]);
                    }
                  }}
                  className="rounded-md border-slate-300 text-brand-600 focus:ring-brand-500"
                />
              </th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Tracking</th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Customer</th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Address</th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Price</th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Services</th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Status</th>
              <th className="p-4 text-left font-semibold text-slate-500 text-xs uppercase tracking-wider">Driver</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-16 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <svg className="animate-spin w-8 h-8 text-brand-500" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span className="text-slate-400 text-sm">Loading orders...</span>
                  </div>
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-16 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center">
                      <svg className="w-8 h-8 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0l-3-3m3 3l3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                      </svg>
                    </div>
                    <p className="text-slate-400 text-sm">No orders found</p>
                  </div>
                </td>
              </tr>
            ) : (
              orders.map((order, idx) => {
                const style = STATUS_STYLES[order.status] || { bg: "bg-slate-100", text: "text-slate-700", dot: "bg-slate-400" };
                return (
                  <tr key={order.id} className={`border-b border-slate-100 hover:bg-slate-50/50 transition-colors ${idx % 2 === 0 ? "" : "bg-slate-50/30"}`}>
                    <td className="p-4">
                      <input
                        type="checkbox"
                        checked={selected.includes(order.id)}
                        onChange={() => toggleSelect(order.id)}
                        className="rounded-md border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                    </td>
                    <td className="p-4">
                      <span className="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-lg">{order.trackingNumber}</span>
                    </td>
                    <td className="p-4 font-medium text-slate-900">{order.customerName}</td>
                    <td className="p-4">
                      <div className="text-xs text-slate-500 max-w-[200px] truncate">{order.deliveryAddress}</div>
                      <span className="font-mono text-[10px] text-slate-400">{order.postcode}</span>
                    </td>
                    <td className="p-4">
                      {order.sellingPrice != null ? (
                        <span className="font-semibold text-slate-900">£{order.sellingPrice.toFixed(2)}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="p-4">
                      {order.services && order.services.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {order.services.map((s, i) => (
                            <span key={i} className="px-2 py-0.5 bg-violet-50 text-violet-700 border border-violet-100 rounded-lg text-[10px] font-semibold">
                              {s.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${style.bg} ${style.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                        {order.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-4">
                      {order.driver ? (
                        <span className="text-sm font-medium text-slate-700">{order.driver.name}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modals */}
      {showImport && <ImportModal onClose={() => { setShowImport(false); fetchOrders(); }} />}
      {showCreate && <CreateOrderModal onClose={() => { setShowCreate(false); fetchOrders(); }} />}
      {showRoute && (
        <RoutePlannerModal
          orders={selectedOrders}
          drivers={drivers}
          onClose={() => { setShowRoute(false); setSelected([]); fetchOrders(); }}
        />
      )}
    </div>
  );
}

/* ============= IMPORT MODAL ============= */
function ImportModal({ onClose }: { onClose: () => void }) {
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<{ imported: number; failed: number } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleImport = async () => {
    setLoading(true);
    const lines = csv.trim().split("\n");
    const headers = lines[0].split(",").map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const vals = line.split(",").map((v) => v.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => { obj[h] = vals[i] || ""; });
      return obj;
    });

    const res = await fetch("/api/orders/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orders: rows }),
    });
    const data = await res.json();
    setResult(data);
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-xl animate-slide-up">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Import Orders</h2>
            <p className="text-slate-500 text-xs">Paste CSV data with headers</p>
          </div>
        </div>
        <p className="text-xs text-slate-400 bg-slate-50 rounded-xl px-4 py-2.5 mb-4 font-mono">
          customerName, deliveryAddress, postcode, description, customerEmail, customerPhone, sellingPrice
        </p>
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={8}
          className="w-full border border-slate-200 rounded-xl p-4 font-mono text-xs mb-4 focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none resize-none bg-slate-50"
          placeholder={`customerName,deliveryAddress,postcode,description,sellingPrice\nJohn Smith,123 High St,HP18 9QQ,Sofa bed,499.99`}
        />
        {result && (
          <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 p-4 rounded-xl mb-4 text-sm flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Imported: {result.imported} &middot; Failed: {result.failed}
          </div>
        )}
        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors">Close</button>
          <button
            onClick={handleImport}
            disabled={loading || !csv.trim()}
            className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-brand-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 hover:from-brand-700 hover:to-brand-800 transition-all"
          >
            {loading ? "Importing..." : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============= CREATE ORDER MODAL ============= */
function CreateOrderModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({
    customerName: "", deliveryAddress: "", postcode: "", description: "",
    customerEmail: "", customerPhone: "", sellingPrice: "",
  });
  const [services, setServices] = useState<{ name: string; price: string; notes: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const addService = () => {
    setServices([...services, { name: "", price: "0", notes: "" }]);
  };

  const updateService = (idx: number, field: string, value: string) => {
    const updated = [...services];
    updated[idx] = { ...updated[idx], [field]: value };
    setServices(updated);
  };

  const removeService = (idx: number) => {
    setServices(services.filter((_, i) => i !== idx));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const payload: Record<string, unknown> = {
      customerName: form.customerName,
      deliveryAddress: form.deliveryAddress,
      postcode: form.postcode,
      description: form.description || undefined,
      customerEmail: form.customerEmail || undefined,
      customerPhone: form.customerPhone || undefined,
    };

    if (form.sellingPrice) {
      payload.sellingPrice = parseFloat(form.sellingPrice);
    }

    if (services.length > 0) {
      payload.services = services
        .filter((s) => s.name)
        .map((s) => ({ name: s.name, price: parseFloat(s.price) || 0, notes: s.notes || undefined }));
    }

    await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto animate-fade-in">
      <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-lg w-full p-8 my-8 shadow-xl animate-slide-up">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
          </div>
          <h2 className="text-lg font-bold text-slate-900">New Order</h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {[
            { key: "customerName", label: "Customer Name", required: true, full: true },
            { key: "deliveryAddress", label: "Delivery Address", required: true, full: true },
            { key: "postcode", label: "Postcode", required: true },
            { key: "sellingPrice", label: "Selling Price (£)", type: "number" },
            { key: "description", label: "Description", full: true },
            { key: "customerEmail", label: "Email" },
            { key: "customerPhone", label: "Phone" },
          ].map((f) => (
            <div key={f.key} className={f.full ? "col-span-2" : ""}>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">{f.label}</label>
              <input
                value={form[f.key as keyof typeof form]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                type={f.type || "text"}
                step={f.type === "number" ? "0.01" : undefined}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white outline-none transition-all"
                required={f.required}
              />
            </div>
          ))}
        </div>

        {/* Additional Services */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-bold text-slate-800">Additional Services</h3>
            <button type="button" onClick={addService} className="text-xs text-brand-600 font-semibold hover:text-brand-700 flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Add Service
            </button>
          </div>

          {services.length === 0 && (
            <p className="text-xs text-slate-400 mb-2">No services added — click Add Service for fitting, assembly, etc.</p>
          )}

          {services.map((svc, idx) => (
            <div key={idx} className="flex gap-2 items-start mb-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div className="flex-1">
                <select
                  value={svc.name}
                  onChange={(e) => updateService(idx, "name", e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-brand-500 outline-none"
                >
                  <option value="">Select service...</option>
                  {AVAILABLE_SERVICES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                  <option value="__custom">Custom...</option>
                </select>
                {svc.name === "__custom" && (
                  <input
                    placeholder="Service name"
                    onChange={(e) => updateService(idx, "name", e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs mt-1.5 focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                )}
              </div>
              <div className="w-24">
                <input
                  value={svc.price}
                  onChange={(e) => updateService(idx, "price", e.target.value)}
                  type="number"
                  step="0.01"
                  placeholder="£"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>
              <button type="button" onClick={() => removeService(idx)} className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-3 justify-end mt-6">
          <button type="button" onClick={onClose} className="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors">Cancel</button>
          <button type="submit" disabled={loading} className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-brand-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 hover:from-brand-700 hover:to-brand-800 transition-all">
            {loading ? "Creating..." : "Create Order"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ============= ROUTE PLANNER MODAL ============= */
function RoutePlannerModal({
  orders,
  drivers,
  onClose,
}: {
  orders: Order[];
  drivers: Driver[];
  onClose: () => void;
}) {
  const [name, setName] = useState(`Route ${new Date().toLocaleDateString("en-GB")}`);
  const [driverId, setDriverId] = useState("");
  const [loading, setLoading] = useState(false);
  const [orderedList, setOrderedList] = useState<Order[]>(orders);
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  const handleDragStart = (index: number) => { dragItem.current = index; };
  const handleDragEnter = (index: number) => { dragOverItem.current = index; };
  const handleDragEnd = () => {
    if (dragItem.current === null || dragOverItem.current === null) return;
    const items = [...orderedList];
    const draggedItem = items[dragItem.current];
    items.splice(dragItem.current, 1);
    items.splice(dragOverItem.current, 0, draggedItem);
    setOrderedList(items);
    dragItem.current = null;
    dragOverItem.current = null;
  };

  const moveUp = (index: number) => {
    if (index === 0) return;
    const items = [...orderedList];
    [items[index - 1], items[index]] = [items[index], items[index - 1]];
    setOrderedList(items);
  };

  const moveDown = (index: number) => {
    if (index === orderedList.length - 1) return;
    const items = [...orderedList];
    [items[index], items[index + 1]] = [items[index + 1], items[index]];
    setOrderedList(items);
  };

  const totalValue = orderedList.reduce((sum, o) => sum + (o.sellingPrice || 0), 0);
  const totalServices = orderedList.reduce((sum, o) => sum + (o.services?.length || 0), 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const orderSequence = orderedList.map((o, idx) => ({ id: o.id, deliverySequence: idx + 1 }));
    await fetch("/api/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, date: new Date().toISOString(), driverId, orderSequence }),
    });
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto animate-fade-in">
      <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-2xl w-full p-8 my-8 shadow-xl animate-slide-up">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Route Planner</h2>
              <p className="text-sm text-slate-500">{orderedList.length} deliveries &middot; Drag to reorder</p>
            </div>
          </div>
          <div className="flex gap-4">
            <div className="text-center bg-emerald-50 rounded-xl px-4 py-2 border border-emerald-100">
              <div className="text-lg font-bold text-emerald-700">£{totalValue.toFixed(2)}</div>
              <div className="text-[10px] text-emerald-600 font-medium">Total Value</div>
            </div>
            <div className="text-center bg-violet-50 rounded-xl px-4 py-2 border border-violet-100">
              <div className="text-lg font-bold text-violet-700">{totalServices}</div>
              <div className="text-[10px] text-violet-600 font-medium">Services</div>
            </div>
          </div>
        </div>

        {/* Route details */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Route Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Assign Driver</label>
            <select
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
              required
            >
              <option value="">Select driver...</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Delivery sequence list */}
        <div className="border border-slate-200 rounded-2xl overflow-hidden mb-6">
          <div className="bg-slate-50/80 px-4 py-3 border-b border-slate-200 flex items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider w-10">#</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex-1">Delivery Details</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider w-20 text-right">Price</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider w-24 text-center">Reorder</span>
          </div>

          {orderedList.map((order, index) => (
            <div
              key={order.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragEnter={() => handleDragEnter(index)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => e.preventDefault()}
              className="flex items-center px-4 py-3.5 border-b border-slate-100 hover:bg-brand-50/30 cursor-grab active:cursor-grabbing transition-colors group"
            >
              <div className="w-10 flex-shrink-0">
                <span className="inline-flex items-center justify-center w-7 h-7 bg-gradient-to-br from-brand-500 to-brand-600 text-white rounded-lg text-xs font-bold shadow-sm">
                  {index + 1}
                </span>
              </div>

              <div className="flex-1 min-w-0 mr-3">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900">{order.customerName}</span>
                  <span className="font-mono text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{order.trackingNumber}</span>
                </div>
                <div className="text-xs text-slate-500 truncate">{order.deliveryAddress}</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-mono text-[10px] bg-slate-100 px-2 py-0.5 rounded-md text-slate-500">{order.postcode}</span>
                  {order.services && order.services.length > 0 && (
                    <div className="flex gap-1">
                      {order.services.map((s, i) => (
                        <span key={i} className="px-1.5 py-0.5 bg-violet-50 text-violet-700 border border-violet-100 rounded-md text-[10px] font-semibold">
                          {s.name} {s.price > 0 && `£${s.price}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="w-20 text-right flex-shrink-0">
                <span className="text-sm font-bold text-slate-800">
                  {order.sellingPrice != null ? `£${order.sellingPrice.toFixed(2)}` : "—"}
                </span>
              </div>

              <div className="w-24 flex justify-center gap-0.5 flex-shrink-0">
                <button type="button" onClick={() => moveUp(index)} disabled={index === 0} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-20 text-slate-400 transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                </button>
                <button type="button" onClick={() => moveDown(index)} disabled={index === orderedList.length - 1} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-20 text-slate-400 transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </button>
                <span className="p-1.5 text-slate-300 group-hover:text-slate-400 transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" /></svg>
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-3 justify-end">
          <button type="button" onClick={onClose} className="px-5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors">Cancel</button>
          <button
            type="submit"
            disabled={loading || !driverId}
            className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-xl text-sm font-semibold disabled:opacity-50 hover:from-emerald-600 hover:to-emerald-700 transition-all"
          >
            {loading ? "Creating..." : `Create Route (${orderedList.length} stops)`}
          </button>
        </div>
      </form>
    </div>
  );
}
