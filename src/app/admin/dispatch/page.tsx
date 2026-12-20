"use client";

import { useState, useEffect, useCallback } from "react";

interface Order {
  id: string;
  trackingNumber: string;
  status: string;
  customerName: string;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  driver: { name: string } | null;
  route: { name: string } | null;
}

interface Driver {
  id: string;
  name: string;
  email: string;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-gray-100 text-gray-700",
  ASSIGNED: "bg-blue-100 text-blue-700",
  IN_TRANSIT: "bg-yellow-100 text-yellow-700",
  OUT_FOR_DELIVERY: "bg-orange-100 text-orange-700",
  DELIVERED: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
};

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

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dispatch</h1>
          <p className="text-gray-500 text-sm">{total} orders total</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowImport(true)}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Import Orders
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700"
          >
            + New Order
          </button>
          {selected.length > 0 && (
            <button
              onClick={() => setShowRoute(true)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
            >
              Create Route ({selected.length})
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6">
        {["", "PENDING", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
              statusFilter === s
                ? "bg-brand-600 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      {/* Orders table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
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
                  className="rounded"
                />
              </th>
              <th className="p-4 text-left font-medium text-gray-600">Tracking</th>
              <th className="p-4 text-left font-medium text-gray-600">Customer</th>
              <th className="p-4 text-left font-medium text-gray-600">Postcode</th>
              <th className="p-4 text-left font-medium text-gray-600">Status</th>
              <th className="p-4 text-left font-medium text-gray-600">Driver</th>
              <th className="p-4 text-left font-medium text-gray-600">Route</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-gray-400">Loading...</td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-gray-400">No orders found</td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="p-4">
                    <input
                      type="checkbox"
                      checked={selected.includes(order.id)}
                      onChange={() => toggleSelect(order.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="p-4 font-mono text-xs">{order.trackingNumber}</td>
                  <td className="p-4">{order.customerName}</td>
                  <td className="p-4 font-mono text-xs">{order.postcode}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[order.status] || ""}`}>
                      {order.status}
                    </span>
                  </td>
                  <td className="p-4 text-gray-500">{order.driver?.name || "—"}</td>
                  <td className="p-4 text-gray-500">{order.route?.name || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Import Modal */}
      {showImport && <ImportModal onClose={() => { setShowImport(false); fetchOrders(); }} />}
      {/* Create Order Modal */}
      {showCreate && <CreateOrderModal onClose={() => { setShowCreate(false); fetchOrders(); }} />}
      {/* Create Route Modal */}
      {showRoute && (
        <CreateRouteModal
          orderIds={selected}
          drivers={drivers}
          onClose={() => { setShowRoute(false); setSelected([]); fetchOrders(); }}
        />
      )}
    </div>
  );
}

function ImportModal({ onClose }: { onClose: () => void }) {
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<{ imported: number; failed: number } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleImport = async () => {
    setLoading(true);
    // Parse CSV → JSON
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
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full p-6">
        <h2 className="text-lg font-bold mb-4">Import Orders (CSV)</h2>
        <p className="text-sm text-gray-500 mb-3">
          Paste CSV with headers: customerName, deliveryAddress, postcode, description, customerEmail, customerPhone
        </p>
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={10}
          className="w-full border border-gray-300 rounded-lg p-3 font-mono text-xs mb-4"
          placeholder={`customerName,deliveryAddress,postcode,description\nJohn Smith,123 High St,HP18 9QQ,Sofa bed`}
        />
        {result && (
          <div className="bg-green-50 text-green-700 p-3 rounded-lg mb-4 text-sm">
            Imported: {result.imported} | Failed: {result.failed}
          </div>
        )}
        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Close</button>
          <button
            onClick={handleImport}
            disabled={loading || !csv.trim()}
            className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Importing..." : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateOrderModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({
    customerName: "", deliveryAddress: "", postcode: "", description: "", customerEmail: "", customerPhone: "",
  });
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <form onSubmit={handleCreate} className="bg-white rounded-xl max-w-md w-full p-6">
        <h2 className="text-lg font-bold mb-4">New Order</h2>
        {["customerName", "deliveryAddress", "postcode", "description", "customerEmail", "customerPhone"].map((f) => (
          <div key={f} className="mb-3">
            <label className="block text-xs font-medium text-gray-600 mb-1 capitalize">
              {f.replace(/([A-Z])/g, " $1")}
            </label>
            <input
              value={form[f as keyof typeof form]}
              onChange={(e) => setForm({ ...form, [f]: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              required={["customerName", "deliveryAddress", "postcode"].includes(f)}
            />
          </div>
        ))}
        <div className="flex gap-3 justify-end mt-4">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
          <button type="submit" disabled={loading} className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium disabled:opacity-50">
            {loading ? "Creating..." : "Create Order"}
          </button>
        </div>
      </form>
    </div>
  );
}

function CreateRouteModal({
  orderIds,
  drivers,
  onClose,
}: {
  orderIds: string[];
  drivers: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [name, setName] = useState(`Route ${new Date().toLocaleDateString("en-GB")}`);
  const [driverId, setDriverId] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        date: new Date().toISOString(),
        driverId,
        orderIds,
      }),
    });
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <form onSubmit={handleCreate} className="bg-white rounded-xl max-w-md w-full p-6">
        <h2 className="text-lg font-bold mb-4">Create Route ({orderIds.length} orders)</h2>
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Route Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            required
          />
        </div>
        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-600 mb-1">Assign Driver</label>
          <select
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            required
          >
            <option value="">Select driver...</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-3 justify-end">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
          <button type="submit" disabled={loading || !driverId} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium disabled:opacity-50">
            {loading ? "Creating..." : "Create Route"}
          </button>
        </div>
      </form>
    </div>
  );
}
