"use client";

import { useCallback, useEffect, useState } from "react";
import { collectBreakdown, formatDay, formatMoney, paymentMethodLabel, STATUS_LABELS, statusStyle, trackingUrl } from "@/lib/tracking";
import { deliveryDue, dayKeyOf, dueChip } from "@/lib/due";
import ChangeStatusModal from "./ChangeStatusModal";
import { api, btnDanger, btnPrimary, btnSecondary, ICON, Icon, Spinner, StatusBadge, Stars } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import { whatsappLink } from "@/components/driver/nav-links";
import { WhatsAppIcon } from "@/components/driver/icons";

interface FullOrder {
  id: string;
  trackingNumber: string;
  externalRef: string | null;
  source: string;
  status: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  notes: string | null;
  sellingPrice: number | null;
  deliverySequence: number | null;
  proofPhoto: string | null;
  proofPhoto2: string | null;
  safePlace: string | null;
  proofSignature: string | null;
  recipientName: string | null;
  deliveredAt: string | null;
  failureReason: string | null;
  scheduledFor: string | null;
  attempts: number;
  attemptPhoto: string | null;
  lastAttemptAt: string | null;
  lastAttemptBy: string | null;
  amountToCollect: number | null;
  amountCollected: number | null;
  paymentMethod: string | null;
  paymentCollectedAt: string | null;
  paymentNote: string | null;
  rating: number | null;
  feedback: string | null;
  createdAt: string;
  driver: { id: string; name: string; phone: string | null } | null;
  route: { id: string; name: string; date: string } | null;
  services: { id: string; name: string; price: number }[];
  events: { id: string; status: string; note: string | null; kind: string; author: string | null; createdAt: string }[];
}

export default function OrderDrawer({
  orderId,
  onClose,
  onChanged,
  onEdit,
}: {
  orderId: string;
  onClose: () => void;
  onChanged: () => void;
  onEdit: (o: FullOrder) => void;
}) {
  const [order, setOrder] = useState<FullOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    api<{ order: FullOrder }>(`/api/orders/${orderId}`)
      .then((d) => setOrder(d.order))
      .catch((e) => toast(e.message, "error"));
  }, [orderId]);

  useEffect(() => {
    setOrder(null);
    setConfirmDelete(false);
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const link = order ? trackingUrl(order.trackingNumber, order.postcode) : "";

  const unassign = async () => {
    setBusy(true);
    try {
      await api(`/api/orders/${orderId}`, { method: "PATCH", json: { unassign: true } });
      toast("Moved back to Pending");
      load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const patch = async (json: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      await api(`/api/orders/${orderId}`, { method: "PATCH", json });
      toast(done);
      load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const addNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await api(`/api/orders/${orderId}/notes`, { method: "POST", json: { text: note.trim() } });
      setNote("");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not add note", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    try {
      await api(`/api/orders/${orderId}`, { method: "DELETE" });
      toast("Order deleted");
      onChanged();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
      setBusy(false);
    }
  };

  const total = order ? (order.sellingPrice || 0) + order.services.reduce((s, x) => s + x.price, 0) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] animate-fade-in" onClick={onClose} />
      <aside className="relative w-full sm:max-w-md h-full bg-white shadow-2xl flex flex-col animate-slide-in overflow-hidden">
        {!order ? (
          <div className="flex-1 flex items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="p-5 border-b border-slate-200 border-t-4" style={{ borderTopColor: statusStyle(order.status).hex }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-slate-500">{order.trackingNumber}</p>
                  <h2 className="text-xl font-bold text-slate-900 truncate">{order.customerName}</h2>
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <StatusBadge status={order.status} />
                    <button
                      onClick={() => setChangingStatus(true)}
                      className="text-[11px] font-semibold text-slate-600 border border-slate-200 hover:border-slate-400 hover:text-ink rounded-md px-2 py-0.5"
                    >
                      Change status
                    </button>
                    {order.source !== "dashboard" && (
                      <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">via {order.source}</span>
                    )}
                    {order.externalRef && <span className="text-[11px] text-slate-500">Ref {order.externalRef}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button onClick={() => onEdit(order)} className={`${btnSecondary} !px-3 !py-2`} disabled={busy}>
                    <Icon d={ICON.pencil} className="w-4 h-4" /> Edit order
                  </button>
                  <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
                    <Icon d={ICON.close} />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Customer */}
              <section className="space-y-2 text-sm">
                <div className="flex gap-3">
                  <Icon d={ICON.pin} className="w-5 h-5 text-slate-400 flex-shrink-0" />
                  <div>
                    <p className="text-slate-800">{order.deliveryAddress}</p>
                    <p className="font-mono text-xs text-slate-500">{order.postcode}</p>
                  </div>
                </div>
                {order.customerPhone && (
                  <div className="flex items-center gap-3">
                    <Icon d={ICON.phone} className="w-5 h-5 text-slate-400" />
                    <a href={`tel:${order.customerPhone}`} className="text-brand-700 hover:underline">
                      {order.customerPhone}
                    </a>
                    <a
                      href={whatsappLink(order.customerPhone, `Hi ${order.customerName.split(" ")[0]}, it's ${"your delivery team"} about order ${order.trackingNumber}. You can track it here: ${link}`)}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold border border-slate-200 rounded-lg px-2.5 py-1.5 hover:bg-paper"
                    >
                      <WhatsAppIcon className="w-4 h-4 text-[#25d366]" /> WhatsApp
                    </a>
                  </div>
                )}
                {order.customerEmail && <p className="pl-8 text-slate-600">{order.customerEmail}</p>}
              </section>

              {(order.description || order.notes) && (
                <section className="bg-slate-50 rounded-lg p-4 text-sm space-y-1.5 border border-slate-100">
                  {order.description && <p className="text-slate-800 font-medium">{order.description}</p>}
                  {order.notes && <p className="text-amber-800 bg-amber-50 rounded-lg px-3 py-2 text-xs">📝 {order.notes}</p>}
                </section>
              )}

              {/* Money */}
              <section className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-sm">
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500">Goods</span>
                  <span className="font-semibold">{formatMoney(order.sellingPrice)}</span>
                </div>
                {order.services.map((s) => (
                  <div key={s.id} className="flex justify-between px-4 py-2.5">
                    <span className="text-violet-700">{s.name}</span>
                    <span className="font-semibold">{formatMoney(s.price)}</span>
                  </div>
                ))}
                <div className="flex justify-between px-4 py-2.5 bg-slate-50 rounded-b-xl">
                  <span className="font-semibold text-slate-700">Total</span>
                  <span className="font-bold text-slate-900">{formatMoney(total)}</span>
                </div>
              </section>

              {/* Delivery date: the day the customer expects it */}
              <DeliveryDate order={order} busy={busy} onChange={(key) => patch({ scheduledFor: key || null }, key ? `Delivery date set to ${formatDay(key)}` : "Delivery date removed")} />

              {/* Route */}
              {order.route && (
                <section className="flex items-center gap-3 text-sm bg-brand-50/60 border border-brand-100 rounded-lg px-4 py-3">
                  <Icon d={ICON.truck} className="w-5 h-5 text-brand-500" />
                  <div>
                    <p className="font-semibold text-slate-800">
                      {order.route.name} {order.deliverySequence ? `· stop ${order.deliverySequence}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(order.route.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                      {order.driver ? ` · ${order.driver.name}` : ""}
                    </p>
                  </div>
                </section>
              )}

              {/* Payment on delivery */}
              {order.amountToCollect ? (
                <section
                  className={`rounded-lg border px-4 py-3 text-sm ${
                    order.paymentCollectedAt
                      ? order.amountCollected != null && order.amountCollected + 0.005 < order.amountToCollect
                        ? "bg-red-50/70 border-red-100"
                        : "bg-brand-50 border-brand-100"
                      : "bg-signal-100/60 border-signal-300"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold text-slate-900">
                      {order.paymentCollectedAt ? "Payment collected" : "Driver collects on delivery"}
                    </p>
                    <p className="font-bold text-slate-900 tabular">{formatMoney(order.amountToCollect)}</p>
                  </div>
                  {order.paymentCollectedAt ? (
                    <p className="text-slate-600 mt-0.5">
                      {formatMoney(order.amountCollected)} by {paymentMethodLabel(order.paymentMethod).toLowerCase()} ·{" "}
                      {new Date(order.paymentCollectedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                      {order.amountCollected != null && order.amountCollected + 0.005 < order.amountToCollect && (
                        <span className="block text-red-700 font-semibold">
                          {formatMoney(order.amountToCollect - order.amountCollected)} short{order.paymentNote ? `: ${order.paymentNote}` : ""}
                        </span>
                      )}
                    </p>
                  ) : (
                    <p className="text-slate-600 mt-0.5">Not collected yet. The driver can&apos;t complete the delivery without recording it.</p>
                  )}
                  {collectBreakdown(order).length > 1 && (
                    <ul className="mt-2 pt-2 border-t border-black/10 space-y-0.5 text-slate-600">
                      {collectBreakdown(order).map((l, i) => (
                        <li key={i} className="flex justify-between gap-3">
                          <span>{l.label}</span>
                          <span className="tabular">{formatMoney(l.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : null}

              {/* Proof */}
              {(order.proofPhoto || order.proofSignature) && (
                <section>
                  <p className="text-xs font-bold text-slate-500 mb-2">Proof of delivery</p>
                  {order.recipientName && <p className="text-sm text-slate-700 mb-2">Received by <b>{order.recipientName}</b></p>}
                  {order.safePlace && <p className="text-sm text-slate-700 mb-2">Left in a safe place: <b>{order.safePlace}</b></p>}
                  <div className="grid grid-cols-3 gap-2">
                    {[order.proofPhoto, order.proofPhoto2].filter(Boolean).map((src, i) => (
                      <a key={i} href={src!} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src!} alt={`Delivery photo ${i + 1}`} className="rounded-lg border border-slate-200 aspect-square object-cover w-full" />
                      </a>
                    ))}
                    {order.proofSignature && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={order.proofSignature} alt="Signature" className="rounded-lg border border-slate-200 bg-white aspect-square object-contain w-full p-2" />
                    )}
                  </div>
                </section>
              )}

              {/* Missed delivery */}
              {(order.attempts > 0 || ["FAILED", "CANCELLED"].includes(order.status)) && (
                <section className={`rounded-lg border px-4 py-3 text-sm space-y-2 ${order.status === "CANCELLED" ? "bg-slate-50 border-slate-200" : "bg-red-50/70 border-red-100"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {order.status === "CANCELLED"
                          ? "Cancelled"
                          : order.status === "FAILED"
                            ? "Couldn't deliver, back to depot"
                            : order.status === "DELIVERED"
                              ? "Delivered after a missed attempt"
                              : order.status === "PENDING"
                                ? "Missed delivery, back in Pending"
                                : "Missed delivery"}
                      </p>
                      {order.failureReason && <p className="text-slate-600">{order.failureReason}</p>}
                      {order.lastAttemptAt && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          Last try {new Date(order.lastAttemptAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                          {order.lastAttemptBy ? ` by ${order.lastAttemptBy}` : ""}
                        </p>
                      )}
                    </div>
                    {order.attempts > 0 && (
                      <span className="text-[11px] font-semibold bg-white border border-red-100 text-red-700 rounded-md px-2 py-0.5 whitespace-nowrap">
                        {order.attempts} failed attempt{order.attempts === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                  {order.attemptPhoto && (
                    <a href={order.attemptPhoto} target="_blank" rel="noreferrer" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={order.attemptPhoto} alt="Photo from the delivery attempt" className="rounded-lg border border-slate-200 max-h-48 w-full object-cover" />
                    </a>
                  )}
                </section>
              )}

              {order.rating && (
                <section className="bg-amber-50/60 border border-amber-100 rounded-lg px-4 py-3">
                  <Stars value={order.rating} />
                  {order.feedback && <p className="text-sm text-slate-700 mt-1">&ldquo;{order.feedback}&rdquo;</p>}
                </section>
              )}

              {/* History */}
              <section>
                <p className="text-xs font-bold text-slate-500 mb-3">History</p>
                <ol className="relative border-l-2 border-slate-100 ml-2 space-y-4">
                  {order.events.length === 0 && <li className="ml-5 text-sm text-slate-400">Created {new Date(order.createdAt).toLocaleString("en-GB")}</li>}
                  {order.events.map((e) =>
                    e.kind === "NOTE" ? (
                      <li key={e.id} className="ml-5">
                        <span className="absolute -left-[7px] w-3 h-3 rounded-full ring-4 ring-white bg-ink" />
                        <div className="bg-paper border border-slate-200 rounded-lg px-3 py-2">
                          <p className="text-sm text-slate-800 whitespace-pre-line">{e.note}</p>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {e.author || "Team"} · {new Date(e.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                          </p>
                        </div>
                      </li>
                    ) : (
                      <li key={e.id} className="ml-5">
                        <span className="absolute -left-[7px] w-3 h-3 rounded-full ring-4 ring-white" style={{ background: statusStyle(e.status).hex }} />
                        <p className="text-sm font-semibold text-slate-800">{STATUS_LABELS[e.status]}</p>
                        {e.note && <p className="text-xs text-slate-500">{e.note}</p>}
                        <p className="text-[11px] text-slate-400">
                          {new Date(e.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                          {e.author ? ` · ${e.author}` : ""}
                        </p>
                      </li>
                    )
                  )}
                </ol>
                <div className="mt-4">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    maxLength={1000}
                    placeholder="Add a note for the team (the customer won't see it)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-brand-500 outline-none resize-none"
                  />
                  {note.trim() && (
                    <button onClick={addNote} disabled={busy} className={`${btnSecondary} mt-2`}>
                      Add note
                    </button>
                  )}
                </div>
              </section>
            </div>

            {/* Actions */}
            <div className="p-4 border-t border-slate-100 space-y-2 pb-safe">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(link);
                    toast("Tracking link copied");
                  }}
                  className={btnSecondary}
                >
                  <Icon d={ICON.copy} className="w-4 h-4" /> Copy link
                </button>
                <a href={link} target="_blank" rel="noreferrer" className={btnSecondary}>
                  <Icon d={ICON.link} className="w-4 h-4" /> Open tracking
                </a>
                <button onClick={() => onEdit(order)} className={btnSecondary} disabled={busy}>
                  <Icon d={ICON.pencil} className="w-4 h-4" /> Edit order
                </button>
                {order.route && !["DELIVERED", "FAILED", "CANCELLED"].includes(order.status) ? (
                  <button onClick={unassign} className={btnSecondary} disabled={busy}>
                    <Icon d={ICON.back} className="w-4 h-4" /> Take off route
                  </button>
                ) : (
                  <span />
                )}
              </div>
              {["FAILED", "CANCELLED"].includes(order.status) && (
                <button onClick={() => patch({ reopen: true }, "Back in Pending for a new delivery")} disabled={busy} className={`${btnPrimary} w-full`}>
                  <Icon d={ICON.back} className="w-4 h-4" /> Reopen for a new delivery
                </button>
              )}
              <button onClick={remove} disabled={busy} className={`${btnDanger} w-full`}>
                <Icon d={ICON.trash} className="w-4 h-4" />
                {confirmDelete ? "Tap again to delete permanently" : "Delete order"}
              </button>
            </div>
          </>
        )}
      </aside>
      {changingStatus && order && (
        <ChangeStatusModal
          order={order}
          onClose={() => setChangingStatus(false)}
          onDone={() => {
            load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function DeliveryDate({ order, busy, onChange }: { order: FullOrder; busy: boolean; onChange: (key: string) => void }) {
  const due = deliveryDue(order);
  const editable = !["DELIVERED", "CANCELLED"].includes(order.status);
  if (!editable && !due.dueKey) return null;
  const routeDay = dayKeyOf(order.route?.date);

  let advice = "";
  if (due.level === "plannedLate" && routeDay) advice = `${order.route?.name} runs ${formatDay(routeDay)}, after this date. Move it to an earlier route, or agree a new date with the customer.`;
  else if (due.level === "late" && ["PENDING", "FAILED"].includes(order.status)) advice = "Put it on the next route, or agree a new date with the customer.";
  else if (due.level === "late") advice = "It's on a route but the date has passed. Let the customer know.";
  else if (due.level === "today") advice = "Not on a route yet. Plan it today.";
  else if (due.level === "tomorrow") advice = "Not on a route yet. Plan it for tomorrow.";
  else if (due.level === "soon") advice = "Not on a route yet. Plan it in the next few days.";
  else if (due.level === "none") advice = "Set a date so this order gets flagged if it runs late.";

  return (
    <section
      className={`text-sm border rounded-lg px-4 py-3 ${due.soon ? "bg-signal-100/60 border-signal-300" : due.level === "plannedLate" ? "bg-red-50 border-red-200" : "border-slate-200"}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500">Delivery date</p>
          <p className="flex flex-wrap items-center gap-2 mt-0.5">
            <span className="font-bold text-slate-900">{due.dueKey ? formatDay(due.dueKey) : "Not set"}</span>
            {due.label && due.level !== "none" && (
              <span className={`text-[11px] font-bold rounded px-1.5 py-0.5 ${dueChip(due)}`}>
                {order.status === "DELIVERED" ? `Delivered ${due.label.toLowerCase()}` : due.label}
              </span>
            )}
          </p>
        </div>
        {editable && (
          <input
            type="date"
            value={due.dueKey || ""}
            onChange={(e) => onChange(e.target.value)}
            disabled={busy}
            className="px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-sm"
            aria-label="Change delivery date"
          />
        )}
      </div>
      {advice && editable && <p className={`text-xs mt-1.5 ${due.level === "plannedLate" ? "text-red-800" : "text-slate-700"}`}>{advice}</p>}
    </section>
  );
}
