"use client";

import { useState, useEffect } from "react";

interface Driver {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
  createdAt: string;
}

export default function DriversPage() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchDrivers = async () => {
    const res = await fetch("/api/drivers");
    const data = await res.json();
    setDrivers(data.drivers || []);
    setLoading(false);
  };

  useEffect(() => { fetchDrivers(); }, []);

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Drivers</h1>
        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700"
        >
          + Add Driver
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="p-4 text-left font-medium text-gray-600">Name</th>
              <th className="p-4 text-left font-medium text-gray-600">Email</th>
              <th className="p-4 text-left font-medium text-gray-600">Phone</th>
              <th className="p-4 text-left font-medium text-gray-600">Status</th>
              <th className="p-4 text-left font-medium text-gray-600">Joined</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="p-8 text-center text-gray-400">Loading...</td></tr>
            ) : drivers.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-gray-400">No drivers yet</td></tr>
            ) : (
              drivers.map((d) => (
                <tr key={d.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="p-4 font-medium">{d.name}</td>
                  <td className="p-4 text-gray-500">{d.email}</td>
                  <td className="p-4 text-gray-500">{d.phone || "—"}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${d.active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                      {d.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="p-4 text-gray-500">{new Date(d.createdAt).toLocaleDateString("en-GB")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && <AddDriverModal onClose={() => { setShowAdd(false); fetchDrivers(); }} />}
    </div>
  );
}

function AddDriverModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/drivers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to add driver");
      setLoading(false);
      return;
    }
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl max-w-md w-full p-6">
        <h2 className="text-lg font-bold mb-4">Add Driver</h2>
        {error && <div className="bg-red-50 text-red-700 p-3 rounded-lg mb-4 text-sm">{error}</div>}
        {["name", "email", "password", "phone"].map((f) => (
          <div key={f} className="mb-3">
            <label className="block text-xs font-medium text-gray-600 mb-1 capitalize">{f}</label>
            <input
              type={f === "password" ? "password" : f === "email" ? "email" : "text"}
              value={form[f as keyof typeof form]}
              onChange={(e) => setForm({ ...form, [f]: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              required={f !== "phone"}
              minLength={f === "password" ? 6 : undefined}
            />
          </div>
        ))}
        <div className="flex gap-3 justify-end mt-4">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
          <button type="submit" disabled={loading} className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium disabled:opacity-50">
            {loading ? "Adding..." : "Add Driver"}
          </button>
        </div>
      </form>
    </div>
  );
}
