"use client";

import { useState } from "react";
import { AVAILABLE_SERVICES, formatDay, normaliseServiceName } from "@/lib/tracking";
import { dayKeyFromToday, dayKeyOf } from "@/lib/due";
import { api, btnPrimary, btnSecondary, Field, ICON, Icon, inputCls, Modal } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import type { EditableOrder } from "./types";

interface ServiceRow {
  name: string;
  custom: boolean;
  price: string;
}

export default function OrderFormModal({
  order,
  prefixes,
  onClose,
  onSaved,
}: {
  order?: EditableOrder | null;
  prefixes: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!order;
  const [form, setForm] = useState({
    customerName: order?.customerName || "",
    deliveryAddress: order?.deliveryAddress || "",
    postcode: order?.postcode || "",
    description: order?.description || "",
    customerEmail: order?.customerEmail || "",
    customerPhone: order?.customerPhone || "",
    sellingPrice: order?.sellingPrice != null ? String(order.sellingPrice) : "",
    notes: order?.notes || "",
    externalRef: order?.externalRef || "",
    deliveryDate: dayKeyOf(order?.scheduledFor) || "",
    prefix: prefixes[0] || "DXP",
  });
  // Once the driver has taken the money, the price is history
  const paymentLocked = !!order?.paymentCollectedAt;
  const [services, setServices] = useState<ServiceRow[]>(
    (order?.services || []).map((s) => ({
      name: normaliseServiceName(s.name),
      custom: !(AVAILABLE_SERVICES as readonly string[]).includes(normaliseServiceName(s.name)),
      price: s.price ? String(s.price) : "",
    }))
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // An open order at the same postcode: the admin decides
  const [dupWarning, setDupWarning] = useState<{ message: string; trackingNumber: string } | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const updateService = (idx: number, patch: Partial<ServiceRow>) =>
    setServices((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));

  const servicesTotal = services.reduce((sum, s) => sum + (parseFloat(s.price) || 0), 0);

  const handleSubmit = async (e: React.FormEvent | null, allowDuplicate = false) => {
    e?.preventDefault();
    setLoading(true);
    setError("");
    setDupWarning(null);

    const base = {
      customerName: form.customerName.trim(),
      deliveryAddress: form.deliveryAddress.trim(),
      postcode: form.postcode.trim(),
      description: form.description.trim() || (editing ? null : undefined),
      customerEmail: form.customerEmail.trim() || (editing ? null : undefined),
      customerPhone: form.customerPhone.trim() || (editing ? null : undefined),
      notes: form.notes.trim() || (editing ? null : undefined),
      ...(paymentLocked ? {} : { sellingPrice: form.sellingPrice ? parseFloat(form.sellingPrice) : editing ? null : undefined }),
      externalRef: form.externalRef.trim() || (editing ? null : undefined),
      scheduledFor: form.deliveryDate || null,
      services: services
        .filter((s) => s.name.trim())
        .map((s) => ({ name: s.name.trim(), price: parseFloat(s.price) || 0 })),
    };

    try {
      if (editing) {
        await api(`/api/orders/${order!.id}`, { method: "PATCH", json: base });
        toast("Order updated");
      } else {
        const payload = { ...base, prefix: form.prefix, allowDuplicate };
        const res = await api<{ order: { trackingNumber: string }; located: boolean }>("/api/orders", { method: "POST", json: payload });
        toast(`Order ${res.order.trackingNumber} created${res.located ? "" : " — postcode not found on the map"}`, res.located ? "success" : "info");
      }
      onSaved();
      onClose();
    } catch (err) {
      const dup = (err as { data?: { duplicate?: { canOverride: boolean; order: { trackingNumber: string } } } }).data?.duplicate;
      if (dup?.canOverride) {
        setDupWarning({ message: err instanceof Error ? err.message : "Possible duplicate", trackingNumber: dup.order.trackingNumber });
      } else {
        setError(err instanceof Error ? err.message : "Could not save");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title={editing ? `Edit ${order!.trackingNumber}` : "New Order"} icon={editing ? ICON.cog : ICON.plus} onClose={onClose} wide>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Field label="Customer name *">
              <input value={form.customerName} onChange={set("customerName")} className={inputCls} required />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Delivery address *">
              <input value={form.deliveryAddress} onChange={set("deliveryAddress")} className={inputCls} required placeholder="House number, street, town" />
            </Field>
          </div>
          <Field label="Postcode *">
            <input value={form.postcode} onChange={set("postcode")} className={`${inputCls} uppercase placeholder:normal-case`} required placeholder="HP18 9QQ" />
          </Field>
          <div>
            <Field label="Selling price (£)">
              <input
                value={form.sellingPrice}
                onChange={set("sellingPrice")}
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                placeholder="0.00"
                disabled={paymentLocked}
              />
            </Field>
            {paymentLocked ? (
              <p className="text-[11px] font-semibold text-brand-700 mt-1">The driver already collected this. It can&apos;t change.</p>
            ) : (parseFloat(form.sellingPrice) || 0) + servicesTotal > 0 ? (
              <p className="text-[11px] font-bold text-signal-700 mt-1">
                Driver collects £{((parseFloat(form.sellingPrice) || 0) + servicesTotal).toFixed(2)} at the door
                {servicesTotal > 0 && ` (item £${(parseFloat(form.sellingPrice) || 0).toFixed(2)} + services £${servicesTotal.toFixed(2)})`}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500 mt-1">Paid. The driver collects nothing (leave 0 or empty)</p>
            )}
          </div>
          <Field label="Phone">
            <input value={form.customerPhone} onChange={set("customerPhone")} type="tel" className={inputCls} placeholder="07…" />
          </Field>
          <Field label="Email">
            <input value={form.customerEmail} onChange={set("customerEmail")} type="email" className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Items / description">
              <input value={form.description} onChange={set("description")} className={inputCls} placeholder="e.g. 3-seater sofa bed, grey" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Notes for the driver">
              <textarea value={form.notes} onChange={set("notes")} rows={2} className={inputCls} placeholder="Access, parking, call before arrival…" />
            </Field>
          </div>
          <Field label="Your order number" hint="Optional — from your shop or invoice">
            <input value={form.externalRef} onChange={set("externalRef")} className={inputCls} />
          </Field>
          <div>
            <Field label="Delivery date" hint="The day the customer expects it">
              <input type="date" value={form.deliveryDate} onChange={set("deliveryDate")} className={inputCls} />
            </Field>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {[
                { label: "Today", n: 0 },
                { label: "Tomorrow", n: 1 },
                { label: "In 3 days", n: 3 },
                { label: "In a week", n: 7 },
              ].map((q) => {
                const key = dayKeyFromToday(q.n);
                const on = form.deliveryDate === key;
                return (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setForm({ ...form, deliveryDate: key })}
                    aria-pressed={on}
                    title={formatDay(key)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${on ? "bg-ink text-white border-ink" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
            {!form.deliveryDate && <p className="text-[11px] text-amber-700 mt-1">Without a date this order can&apos;t be flagged when it&apos;s running late.</p>}
          </div>
          {!editing && (
            <>
              {prefixes.length > 1 && (
                <Field label="Tracking prefix">
                  <select value={form.prefix} onChange={set("prefix")} className={inputCls}>
                    {prefixes.map((p) => (
                      <option key={p} value={p}>
                        {p}-XXXXXXXX
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </>
          )}
        </div>

        {(
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-bold text-slate-800">
                Additional services {servicesTotal > 0 && <span className="text-violet-600 font-semibold">· £{servicesTotal.toFixed(2)}</span>}
              </h3>
              <button
                type="button"
                onClick={() => setServices([...services, { name: "", custom: false, price: "" }])}
                className="text-xs text-brand-600 font-semibold hover:text-brand-700 flex items-center gap-1"
              >
                <Icon d={ICON.plus} className="w-3.5 h-3.5" strokeWidth={2} />
                Add service
              </button>
            </div>

            {services.length === 0 && <p className="text-xs text-slate-400 mb-2">Fitting, assembly, removal of old item… add any extras the driver must do.</p>}

            {services.map((svc, idx) => (
              <div key={idx} className="flex gap-2 items-start mb-2 bg-violet-50/50 p-3 rounded-lg border border-violet-100">
                <div className="flex-1 min-w-0">
                  {svc.custom ? (
                    <input
                      autoFocus
                      value={svc.name}
                      placeholder="Service name"
                      onChange={(e) => updateService(idx, { name: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                    />
                  ) : (
                    <select
                      value={svc.name}
                      onChange={(e) =>
                        e.target.value === "__custom" ? updateService(idx, { custom: true, name: "" }) : updateService(idx, { name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                    >
                      <option value="">Select service…</option>
                      {AVAILABLE_SERVICES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option value="__custom">Other (type it)…</option>
                    </select>
                  )}
                </div>
                <div className="w-24 relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">£</span>
                  <input
                    value={svc.price}
                    onChange={(e) => updateService(idx, { price: e.target.value })}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    className="w-full pl-6 pr-2 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setServices(services.filter((_, i) => i !== idx))}
                  className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                  aria-label="Remove service"
                >
                  <Icon d={ICON.close} className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* What the driver will take at the door, item + services */}
        {!paymentLocked && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-paper px-4 py-3 text-sm">
            <span className="text-slate-600">
              Driver collects at the door
              {servicesTotal > 0 && (parseFloat(form.sellingPrice) || 0) > 0 && (
                <span className="block text-xs text-slate-500">
                  Item £{(parseFloat(form.sellingPrice) || 0).toFixed(2)} + services £{servicesTotal.toFixed(2)}
                </span>
              )}
            </span>
            <b className="text-base tabular text-ink">
              {(parseFloat(form.sellingPrice) || 0) + servicesTotal > 0 ? `£${((parseFloat(form.sellingPrice) || 0) + servicesTotal).toFixed(2)}` : "Nothing (paid)"}
            </b>
          </div>
        )}
        {error && <div className="mt-4 bg-red-50 border border-red-100 text-red-700 p-3 rounded-lg text-sm">{error}</div>}
        {dupWarning && (
          <div role="alert" className="mt-4 bg-signal-100 border border-signal-300 p-3 rounded-lg text-sm">
            <p className="font-semibold text-ink">Possible duplicate</p>
            <p className="text-slate-700 mt-0.5">{dupWarning.message}. Check it isn&apos;t the same order before creating another.</p>
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => handleSubmit(null, true)} className={btnSecondary} disabled={loading}>
                It&apos;s a different order, create it
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-3 justify-end mt-6">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className={btnPrimary}>
            {loading ? "Saving…" : editing ? "Save changes" : "Create order"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
