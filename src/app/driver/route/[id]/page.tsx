"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ATTEMPT_OUTCOMES,
  FAILURE_REASONS,
  formatDay,
  formatMoney,
  suggestedOutcome,
  trackingUrl,
  type AttemptOutcome,
} from "@/lib/tracking";
import { localDateKey } from "@/lib/dates";
import { api, ICON, Icon, PageLoader, Spinner, StatusBadge } from "@/components/ui/kit";
import { toast } from "@/components/ui/Toast";
import SignaturePad, { type SignaturePadHandle } from "@/components/ui/SignaturePad";
import { appleMapsLink, googleMapsLink, smsLink, wazeLink, whatsappLink } from "@/components/driver/nav-links";
import { WazeIcon, WhatsAppIcon } from "@/components/driver/icons";
import { useLocationSharing } from "@/components/driver/useLocationSharing";

interface Order {
  id: string;
  trackingNumber: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  notes: string | null;
  sellingPrice: number | null;
  deliverySequence: number | null;
  latitude: number | null;
  longitude: number | null;
  proofPhoto: string | null;
  proofSignature: string | null;
  recipientName: string | null;
  failureReason: string | null;
  attempts: number;
  attemptPhoto: string | null;
  scheduledFor: string | null;
  events: { id: string; status: string; note: string | null; kind: string; author: string | null; createdAt: string }[];
  services: { id: string; name: string; price: number; notes: string | null }[];
  route: { id: string; name: string; orders: { id: string; deliverySequence: number | null; status: string }[] } | null;
}

/** Shrink phone photos (often 4–8 MB) before uploading on mobile data. */
async function compressImage(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export default function StopPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"view" | "deliver" | "fail">("view");
  const [outcome, setOutcome] = useState<AttemptOutcome | null>(null);
  const [rebookDay, setRebookDay] = useState("");
  const [attemptPhoto, setAttemptPhoto] = useState<File | null>(null);
  const [attemptPhotoUrl, setAttemptPhotoUrl] = useState<string | null>(null);
  const [result, setResult] = useState<{ outcome: AttemptOutcome; message: string; day?: string; nextId?: string } | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [recipient, setRecipient] = useState("");
  const [hasSignature, setHasSignature] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const sig = useRef<SignaturePadHandle>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  useLocationSharing(true);

  const load = useCallback(() => {
    api<{ order: Order }>(`/api/orders/${id}`)
      .then((d) => setOrder(d.order))
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(load, [load]);
  // Opened from the dashboard's "Deliver" / "Can't deliver" buttons
  useEffect(() => {
    const action = new URLSearchParams(window.location.search).get("do");
    if (action === "fail" || action === "deliver") setMode(action);
  }, []);
  useEffect(() => () => {
    if (attemptPhotoUrl) URL.revokeObjectURL(attemptPhotoUrl);
  }, [attemptPhotoUrl]);
  // Bring the "let the customer know" panel into view once a missed delivery is saved
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);
  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  if (error) return <div className="p-6 text-red-600">{error}</div>;
  if (!order) return <PageLoader />;

  const active = !["DELIVERED", "FAILED"].includes(order.status);
  const place = { lat: order.latitude, lng: order.longitude, address: order.deliveryAddress, postcode: order.postcode };
  const total = (order.sellingPrice || 0) + order.services.reduce((s, x) => s + x.price, 0);
  const stopsOnRoute = order.route?.orders.length || 0;
  const nextStop = order.route?.orders.find((o) => o.id !== order.id && !["DELIVERED", "FAILED"].includes(o.status));

  const setStatus = async (status: string, failureReason?: string) => {
    setBusy(true);
    try {
      await api(`/api/orders/${id}/status`, { method: "PATCH", json: { status, failureReason } });
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update", "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const goNext = () => {
    const nextId = result ? result.nextId : nextStop?.id;
    if (nextId) router.replace(`/driver/route/${nextId}`);
    else router.replace("/driver/dashboard");
  };

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setPhoto(f);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(f));
  };

  const complete = async () => {
    const signature = sig.current?.toDataURL() || null;
    if (!photo && !signature) {
      toast("Take a photo or get a signature first", "error");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      if (photo) {
        const blob = await compressImage(photo);
        fd.append("photo", blob, blob === photo ? photo.name : "proof.jpg");
      }
      if (signature) fd.append("signature", signature);
      if (recipient.trim()) fd.append("recipientName", recipient.trim());
      await api(`/api/orders/${id}/proof`, { method: "POST", body: fd });
      toast("Delivered ✓");
      goNext();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed — check your signal and try again", "error");
      setBusy(false);
    }
  };

  const pickReason = (r: string) => {
    setReason(r);
    // Suggest what happens next, unless the driver already chose
    if (!outcome || outcome === suggestedOutcome(reason)) setOutcome(suggestedOutcome(r));
  };

  const onAttemptPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setAttemptPhoto(f);
    if (attemptPhotoUrl) URL.revokeObjectURL(attemptPhotoUrl);
    setAttemptPhotoUrl(URL.createObjectURL(f));
  };

  const fail = async () => {
    if (!reason) return toast("Pick a reason", "error");
    if (!outcome) return toast("Pick what happens next", "error");
    if (outcome === "RESCHEDULE" && !rebookDay) return toast("Pick the new delivery day", "error");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("reason", reason);
      fd.append("outcome", outcome);
      if (outcome === "RESCHEDULE") fd.append("date", rebookDay);
      if (reasonNote.trim()) fd.append("comment", reasonNote.trim());
      if (attemptPhoto) {
        const blob = await compressImage(attemptPhoto);
        fd.append("photo", blob, "attempt.jpg");
      }
      const d = await api<{ customerMessage: string }>(`/api/orders/${id}/attempt`, { method: "POST", body: fd });
      // Remember the next stop now: a rebooked order leaves the route when we reload it
      setResult({ outcome, message: d.customerMessage, day: outcome === "RESCHEDULE" ? rebookDay : undefined, nextId: nextStop?.id });
      setMode("view");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save — check your signal and try again", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveNote = async () => {
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      await api(`/api/orders/${id}/notes`, { method: "POST", json: { text: noteText.trim() } });
      setNoteText("");
      setNoteOpen(false);
      toast("Note saved for the office");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save note", "error");
    } finally {
      setBusy(false);
    }
  };

  // Next three days for quick rebooking
  const quickDays = [1, 2, 3].map((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return localDateKey(d);
  });
  const notes = order.events.filter((e) => e.kind === "NOTE");

  const link = trackingUrl(order.trackingNumber, order.postcode);
  const firstName = order.customerName.split(" ")[0];

  return (
    <div className="max-w-xl mx-auto p-4 sm:p-6 pb-28 animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <Link href="/driver/dashboard" className="text-brand-600 text-sm font-semibold flex items-center gap-1">
          <Icon d={ICON.back} className="w-4 h-4" strokeWidth={2} /> All stops
        </Link>
        {order.deliverySequence && stopsOnRoute > 0 && (
          <span className="text-xs font-semibold text-slate-500">
            Stop {order.deliverySequence} of {stopsOnRoute}
          </span>
        )}
      </div>

      {/* Customer */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden mb-4">
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-400 font-mono">{order.trackingNumber}</p>
              <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{order.customerName}</h1>
            </div>
            <StatusBadge status={order.status} />
          </div>
          <p className="text-slate-700 mt-2 text-lg leading-snug">
            {order.deliveryAddress}
            <br />
            <b>{order.postcode}</b>
          </p>
          {order.description && <p className="text-slate-600 mt-3">📦 {order.description}</p>}
          {order.services.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {order.services.map((s) => (
                <div key={s.id} className="flex items-center justify-between bg-violet-50 border border-violet-100 rounded-lg px-3 py-2">
                  <span className="text-sm font-semibold text-violet-800">🔧 {s.name}</span>
                  {s.notes && <span className="text-xs text-violet-600">{s.notes}</span>}
                </div>
              ))}
            </div>
          )}
          {order.notes && <p className="text-sm bg-amber-50 text-amber-900 rounded-lg px-3 py-2.5 mt-3">📝 {order.notes}</p>}
          {total > 0 && <p className="text-xs text-slate-400 mt-3">Order value {formatMoney(total)}</p>}
        </div>

        {/* Navigation — both apps one tap away */}
        <div className="grid grid-cols-2 gap-2 px-5 pb-3">
          <a href={googleMapsLink(place)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 py-3.5 rounded-lg bg-brand-700 text-white font-semibold active:scale-[0.98] transition">
            <Icon d={ICON.map} className="w-5 h-5" />
            Google Maps
          </a>
          <a href={wazeLink(place)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 py-3.5 rounded-lg bg-[#33ccff] text-ink font-semibold active:scale-[0.98] transition">
            <WazeIcon />
            Waze
          </a>
        </div>
        <p className="px-5 pb-4 text-xs text-slate-500">
          On an iPhone?{" "}
          <a href={appleMapsLink(place)} target="_blank" rel="noreferrer" className="font-semibold text-ink underline underline-offset-2">
            Open in Apple Maps
          </a>
        </p>

        {/* Contact the customer */}
        <div className="grid grid-cols-3 border-t border-slate-200 divide-x divide-slate-200">
          {order.customerPhone ? (
            <>
              <a href={`tel:${order.customerPhone}`} className="flex flex-col items-center gap-1 py-3.5 text-ink font-semibold text-sm active:bg-paper">
                <Icon d={ICON.phone} className="w-5 h-5" />
                Call
              </a>
              <a
                href={whatsappLink(order.customerPhone, `Hi ${firstName}, it's your delivery driver. I'm on my way with your order. You can follow the van here: ${link}`)}
                target="_blank"
                rel="noreferrer"
                className="flex flex-col items-center gap-1 py-3.5 text-ink font-semibold text-sm active:bg-paper"
              >
                <WhatsAppIcon />
                WhatsApp
              </a>
              <a
                href={smsLink(order.customerPhone, `Hi ${firstName}, it's your delivery driver. I'm on my way with your order. Track me here: ${link}`)}
                className="flex flex-col items-center gap-1 py-3.5 text-ink font-semibold text-sm active:bg-paper"
              >
                <Icon d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" className="w-5 h-5" />
                Text
              </a>
            </>
          ) : (
            <span className="col-span-3 text-center py-3.5 text-sm text-slate-400">No phone number on this order</span>
          )}
        </div>
      </div>

      {/* After a missed delivery: tell the customer, then move on */}
      {result && (
        <div ref={resultRef} className="scroll-mt-20 bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-4 animate-slide-up">
          <div>
            <p className="text-xs font-semibold text-slate-500">Saved</p>
            <h2 className="text-lg font-bold text-slate-900">
              {result.outcome === "RETRY_TODAY" && "Moved to the end of your route"}
              {result.outcome === "RESCHEDULE" && `Rebooked for ${formatDay(result.day || "")}`}
              {result.outcome === "RETURN" && "Bring it back to the depot"}
              {result.outcome === "CANCEL" && "Order cancelled. Bring it back to the depot"}
            </h2>
            <p className="text-sm text-slate-500 mt-1">The office can see the reason{reasonNote.trim() ? " and your note" : ""}.</p>
          </div>
          {order.customerPhone && (
            <div>
              <p className="text-sm font-semibold text-slate-700 mb-2">Let {firstName} know</p>
              <p className="text-sm text-slate-600 bg-paper border border-slate-200 rounded-lg px-3 py-2.5 mb-2">{result.message}</p>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={whatsappLink(order.customerPhone, result.message)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 py-3 rounded-lg border border-slate-200 text-ink font-semibold text-sm active:bg-paper"
                >
                  <WhatsAppIcon /> WhatsApp
                </a>
                <a href={smsLink(order.customerPhone, result.message)} className="flex items-center justify-center gap-2 py-3 rounded-lg border border-slate-200 text-ink font-semibold text-sm active:bg-paper">
                  <Icon d={ICON.phone} className="w-5 h-5" /> Text
                </a>
              </div>
            </div>
          )}
          <button onClick={goNext} className="w-full py-4 rounded-xl bg-ink text-white font-bold">
            {result.nextId ? "Next stop →" : "Back to all stops"}
          </button>
        </div>
      )}

      {/* Actions */}
      {!result && active && mode === "view" && (
        <div className="space-y-3">
          {order.status !== "OUT_FOR_DELIVERY" && (
            <button
              onClick={async () => {
                if (await setStatus("OUT_FOR_DELIVERY")) {
                  toast(`${firstName} has been told you're on the way`);
                  load();
                }
              }}
              disabled={busy}
              className="w-full py-4 rounded-xl bg-signal-400 text-ink font-bold text-base active:scale-[0.99] disabled:opacity-50"
            >
              I&apos;m heading here now
            </button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setMode("fail")} className="py-4 rounded-xl bg-white border-2 border-red-200 text-red-600 font-bold active:scale-[0.99]">
              Can&apos;t deliver
            </button>
            <button onClick={() => setMode("deliver")} className="py-4 rounded-xl bg-brand-700 text-white font-bold active:scale-[0.99]">
              Deliver
            </button>
          </div>
        </div>
      )}

      {active && mode === "deliver" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-5 animate-slide-up">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-slate-900">Proof of delivery</h2>
            <button onClick={() => setMode("view")} className="text-sm text-slate-500">
              Back
            </button>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">1. Photo of the item at the door</p>
            {photoUrl ? (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl} alt="Delivery" className="w-full max-h-72 object-cover rounded-xl border border-slate-200" />
                <label className="absolute bottom-3 right-3 bg-white/90 backdrop-blur text-sm font-semibold px-3 py-1.5 rounded-lg cursor-pointer">
                  Retake
                  <input type="file" accept="image/*" capture="environment" onChange={onPhoto} className="hidden" />
                </label>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 h-36 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/40 text-brand-700 font-semibold cursor-pointer active:scale-[0.99]">
                <Icon d={ICON.camera} className="w-8 h-8" />
                Take photo
                <input type="file" accept="image/*" capture="environment" onChange={onPhoto} className="hidden" />
              </label>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">2. Who took it in?</p>
            <input
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder={`e.g. ${firstName} / neighbour at no. 12`}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-base focus:ring-2 focus:ring-brand-500 outline-none"
            />
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">3. Signature {photo ? "(optional)" : ""}</p>
            <SignaturePad ref={sig} onChange={setHasSignature} />
          </div>

          <button
            onClick={complete}
            disabled={busy || (!photo && !hasSignature)}
            className="w-full py-4 rounded-xl bg-brand-700 text-white font-bold text-base disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {busy && <Spinner className="w-5 h-5 text-white" />}
            {busy ? "Uploading…" : "Complete delivery"}
          </button>
        </div>
      )}

      {!result && active && mode === "fail" && (
        <div className="bg-white rounded-xl border border-red-200 shadow-card p-5 space-y-5 animate-slide-up">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-slate-900">Couldn&apos;t deliver</h2>
            <button onClick={() => setMode("view")} className="text-sm text-slate-500">
              Back
            </button>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">1. What happened?</p>
            <div className="grid grid-cols-2 gap-2">
              {FAILURE_REASONS.map((r) => (
                <button
                  key={r}
                  onClick={() => pickReason(r)}
                  className={`py-3 px-3 rounded-lg text-sm font-semibold border-2 text-left ${reason === r ? "border-red-500 bg-red-50 text-red-700" : "border-slate-200 text-slate-700"}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">2. What happens next?</p>
            <div className="space-y-2">
              {ATTEMPT_OUTCOMES.map((o) => (
                <button
                  key={o.id}
                  onClick={() => setOutcome(o.id)}
                  className={`w-full flex items-start gap-3 text-left px-3.5 py-3 rounded-lg border-2 ${
                    outcome === o.id ? (o.id === "CANCEL" ? "border-red-500 bg-red-50" : "border-ink bg-paper") : "border-slate-200"
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 ${
                      outcome === o.id ? (o.id === "CANCEL" ? "border-red-500 bg-red-500" : "border-ink bg-ink") : "border-slate-300"
                    }`}
                  />
                  <span>
                    <span className={`block font-semibold text-sm ${o.id === "CANCEL" ? "text-red-700" : "text-slate-900"}`}>{o.label}</span>
                    <span className="block text-xs text-slate-500">{o.hint}</span>
                  </span>
                </button>
              ))}
            </div>
            {outcome === "RESCHEDULE" && (
              <div className="mt-3 p-3 bg-paper rounded-lg border border-slate-200">
                <p className="text-xs font-semibold text-slate-600 mb-2">New delivery day</p>
                <div className="grid grid-cols-3 gap-2">
                  {quickDays.map((d, i) => (
                    <button
                      key={d}
                      onClick={() => setRebookDay(d)}
                      className={`py-2.5 rounded-lg text-sm font-semibold border-2 ${rebookDay === d ? "border-ink bg-ink text-white" : "border-slate-200 bg-white text-slate-700"}`}
                    >
                      {i === 0 ? "Tomorrow" : formatDay(d).split(" ").slice(0, 2).join(" ")}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between gap-3 mt-2 text-sm text-slate-600">
                  Another day
                  <input
                    type="date"
                    min={localDateKey()}
                    value={quickDays.includes(rebookDay) ? "" : rebookDay}
                    onChange={(e) => setRebookDay(e.target.value)}
                    className="px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                </label>
              </div>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">3. Photo (optional)</p>
            {attemptPhotoUrl ? (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={attemptPhotoUrl} alt="Delivery attempt" className="w-full max-h-56 object-cover rounded-xl border border-slate-200" />
                <label className="absolute bottom-3 right-3 bg-white/90 backdrop-blur text-sm font-semibold px-3 py-1.5 rounded-lg cursor-pointer">
                  Retake
                  <input type="file" accept="image/*" capture="environment" onChange={onAttemptPhoto} className="hidden" />
                </label>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-slate-200 text-slate-600 font-semibold cursor-pointer active:scale-[0.99]">
                <Icon d={ICON.camera} className="w-6 h-6" />
                Photo of the door or building
                <input type="file" accept="image/*" capture="environment" onChange={onAttemptPhoto} className="hidden" />
              </label>
            )}
            <p className="text-xs text-slate-500 mt-1.5">Shows you were there if the customer says nobody came.</p>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">4. Note for the office (optional)</p>
            <textarea
              value={reasonNote}
              onChange={(e) => setReasonNote(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="e.g. Knocked twice, called, no answer. Neighbour says they're back after 5pm."
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-red-400 outline-none resize-none"
            />
            <p className="text-xs text-slate-500 mt-1">Only your office sees this, not the customer.</p>
          </div>

          <button
            onClick={fail}
            disabled={busy || !reason || !outcome || (outcome === "RESCHEDULE" && !rebookDay)}
            className={`w-full py-4 rounded-xl text-white font-bold disabled:opacity-40 flex items-center justify-center gap-2 ${outcome === "CANCEL" ? "bg-red-600" : "bg-ink"}`}
          >
            {busy && <Spinner className="w-5 h-5 text-white" />}
            {busy
              ? "Saving…"
              : outcome === "RETRY_TODAY"
                ? "Try again later today"
                : outcome === "RESCHEDULE"
                  ? rebookDay
                    ? `Rebook for ${formatDay(rebookDay)}`
                    : "Pick a day to rebook"
                  : outcome === "RETURN"
                    ? "Bring back to depot"
                    : outcome === "CANCEL"
                      ? "Cancel this order"
                      : "Save"}
          </button>
        </div>
      )}

      {!active && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-3">
          {order.status === "FAILED" || order.status === "CANCELLED" ? (
            <div>
              <p className="text-red-700 font-semibold">
                {order.status === "CANCELLED" ? "Cancelled" : "Not delivered"}: {order.failureReason}
              </p>
              <p className="text-sm text-slate-500 mt-0.5">Bring it back to the depot.</p>
              {order.attemptPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={order.attemptPhoto} alt="Delivery attempt" className="mt-3 rounded-lg border border-slate-200 max-h-48 w-full object-cover" />
              )}
            </div>
          ) : (
            <>
              <p className="font-bold text-brand-800">Delivered{order.recipientName ? ` — received by ${order.recipientName}` : ""}</p>
              <div className="grid grid-cols-2 gap-2">
                {order.proofPhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={order.proofPhoto} alt="Proof" className="rounded-lg border border-slate-200 aspect-square object-cover w-full" />
                )}
                {order.proofSignature && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={order.proofSignature} alt="Signature" className="rounded-lg border border-slate-200 aspect-square object-contain bg-white w-full p-2" />
                )}
              </div>
            </>
          )}
          {nextStop && (
            <button onClick={goNext} className="w-full py-3.5 rounded-xl bg-brand-600 text-white font-bold">
              Next stop →
            </button>
          )}
        </div>
      )}

      {/* Notes for the office: any time, any stop */}
      {mode === "view" && (
        <div className="mt-4 bg-white rounded-xl border border-slate-200 shadow-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Notes for the office</h2>
            {!noteOpen && (
              <button onClick={() => setNoteOpen(true)} className="text-sm font-semibold text-brand-700">
                + Add note
              </button>
            )}
          </div>
          {notes.length === 0 && !noteOpen && <p className="text-sm text-slate-500 mt-1">Gate code, parking, anything the office should know.</p>}
          {notes.length > 0 && (
            <ul className="mt-3 space-y-2">
              {notes.map((n) => (
                <li key={n.id} className="bg-paper border border-slate-200 rounded-lg px-3 py-2">
                  <p className="text-sm text-slate-800 whitespace-pre-line">{n.note}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {n.author || "Team"} · {new Date(n.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {noteOpen && (
            <div className="mt-3 space-y-2">
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                rows={3}
                maxLength={1000}
                autoFocus
                placeholder="e.g. Customer asked us to call 10 minutes before"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none resize-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { setNoteOpen(false); setNoteText(""); }} className="py-3 rounded-lg border border-slate-200 font-semibold text-slate-600">
                  Cancel
                </button>
                <button onClick={saveNote} disabled={busy || !noteText.trim()} className="py-3 rounded-lg bg-ink text-white font-semibold disabled:opacity-40">
                  Save note
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
