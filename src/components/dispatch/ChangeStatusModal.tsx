"use client";

import { useState } from "react";
import { formatMoney, paymentMethodLabel, PAYMENT_METHODS, STATUS_LABELS } from "@/lib/tracking";
import { api, btnPrimary, btnSecondary, Field, ICON, inputCls, Modal, Spinner, StatusBadge } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";

type Target = "ON_ROUTE" | "PENDING" | "DELIVERED" | "CANCELLED";

export interface StatusOrder {
  id: string;
  status: string;
  customerName: string;
  route: { name: string } | null;
  amountToCollect: number | null;
  amountCollected: number | null;
  paymentMethod: string | null;
  paymentCollectedAt: string | null;
}

/** The office changes an order's status by hand, e.g. undoing a delivery tapped by mistake. */
export default function ChangeStatusModal({ order, onClose, onDone }: { order: StatusOrder; onClose: () => void; onDone: () => void }) {
  const onRoute = ["ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(order.status);
  const options: { id: Target; label: string; hint: string }[] = [];
  if (order.route && !onRoute) {
    options.push({
      id: "ON_ROUTE",
      label: order.status === "DELIVERED" ? `Not delivered: back on ${order.route.name}` : `Back on ${order.route.name}`,
      hint: "The driver sees it again as a stop to do",
    });
  }
  if (order.status !== "PENDING") options.push({ id: "PENDING", label: "Back to Pending", hint: "Off any route, ready to plan again" });
  if (order.status !== "DELIVERED") options.push({ id: "DELIVERED", label: "Delivered", hint: "Close it as delivered (no photos from the office)" });
  if (order.status !== "CANCELLED") options.push({ id: "CANCELLED", label: "Cancelled", hint: "The customer won't get this delivery" });

  const [to, setTo] = useState<Target | null>(order.status === "DELIVERED" && order.route ? "ON_ROUTE" : null);
  const [reason, setReason] = useState("");
  const [clearPayment, setClearPayment] = useState(true);
  const [payMethod, setPayMethod] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState(order.amountToCollect && !order.paymentCollectedAt ? order.amountToCollect.toFixed(2) : "");
  const [payNote, setPayNote] = useState("");
  const [busy, setBusy] = useState(false);

  const undoingPaidDelivery = order.status === "DELIVERED" && !!order.paymentCollectedAt && to !== null && to !== "DELIVERED";
  const due = order.amountToCollect && order.amountToCollect > 0 && !order.paymentCollectedAt ? order.amountToCollect : 0;
  const needsPayment = to === "DELIVERED" && due > 0;
  const paid = parseFloat(payAmount);
  const short = needsPayment && isFinite(paid) && paid + 0.005 < due;
  const ready = !!to && reason.trim().length >= 3 && (!needsPayment || (!!payMethod && isFinite(paid) && (!short || payNote.trim().length > 2)));

  const save = async () => {
    if (!to) return;
    setBusy(true);
    try {
      await api(`/api/orders/${order.id}/correct`, {
        method: "POST",
        json: {
          to,
          reason: reason.trim(),
          clearPayment: undoingPaidDelivery ? clearPayment : undefined,
          payment: needsPayment ? { method: payMethod, amount: paid, note: short ? payNote.trim() : undefined } : undefined,
        },
      });
      toast("Status changed");
      onDone();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not change the status", "error");
      setBusy(false);
    }
  };

  return (
    <Modal title="Change status" subtitle={order.customerName} icon={ICON.pencil} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          Now: <StatusBadge status={order.status} />
        </div>

        <div className="space-y-2" role="radiogroup" aria-label="New status">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={to === o.id}
              onClick={() => setTo(o.id)}
              className={`w-full flex items-start gap-3 text-left px-3.5 py-3 rounded-lg border-2 ${
                to === o.id ? (o.id === "CANCELLED" ? "border-red-500 bg-red-50" : "border-ink bg-paper") : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 ${to === o.id ? "border-ink bg-ink" : "border-slate-300"}`} />
              <span>
                <span className="block font-semibold text-sm text-slate-900">{o.label}</span>
                <span className="block text-xs text-slate-500">{o.hint}</span>
              </span>
            </button>
          ))}
        </div>

        {undoingPaidDelivery && (
          <label className="flex items-start gap-2.5 text-sm bg-signal-100 border border-signal-300 rounded-lg px-3 py-2.5">
            <input type="checkbox" checked={clearPayment} onChange={(e) => setClearPayment(e.target.checked)} className="mt-0.5 w-4 h-4 accent-ink" />
            <span>
              The driver recorded {formatMoney(order.amountCollected)} {paymentMethodLabel(order.paymentMethod).toLowerCase()}. <b>Clear it</b>, so they collect
              it again on delivery. Untick if the money really was taken.
            </span>
          </label>
        )}

        {needsPayment && (
          <div className="rounded-lg border-2 border-signal-400 bg-signal-100/60 p-3">
            <p className="text-sm font-bold text-ink">{formatMoney(due)} was due at the door. How was it paid?</p>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPayMethod(m.id)}
                  className={`py-2 rounded-lg border-2 text-sm font-bold ${payMethod === m.id ? "border-ink bg-ink text-white" : "border-slate-300 bg-white text-slate-700"}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 mt-2 text-sm font-semibold text-slate-700">
              Amount received (£)
              <input value={payAmount} onChange={(e) => setPayAmount(e.target.value)} type="number" step="0.01" min="0" className="w-28 px-3 py-2 border border-slate-300 rounded-lg text-right bg-white" />
            </label>
            {short && (
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Why less was collected"
                className="w-full mt-2 px-3 py-2 bg-white border border-red-300 rounded-lg text-sm"
              />
            )}
          </div>
        )}

        <Field label="Reason *" hint="Saved in the order's history with your name. The customer doesn't see it.">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={order.status === "DELIVERED" ? "e.g. Driver tapped Delivered at the wrong house" : "What happened"}
            className={inputCls}
          />
        </Field>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={busy || !ready} className={btnPrimary}>
            {busy && <Spinner className="w-4 h-4 text-white" />}
            {to === "ON_ROUTE"
              ? "Put back on route"
              : to === "PENDING"
                ? "Move to Pending"
                : to
                  ? `Mark as ${STATUS_LABELS[to].toLowerCase()}`
                  : "Change status"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
