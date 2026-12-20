"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FAILURE_REASONS, formatMoney, trackingUrl } from "@/lib/tracking";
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
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [recipient, setRecipient] = useState("");
  const [hasSignature, setHasSignature] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const sig = useRef<SignaturePadHandle>(null);
  useLocationSharing(true);

  const load = useCallback(() => {
    api<{ order: Order }>(`/api/orders/${id}`)
      .then((d) => setOrder(d.order))
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(load, [load]);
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
    if (nextStop) router.replace(`/driver/route/${nextStop.id}`);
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

  const fail = async () => {
    const text = [reason, reasonNote.trim()].filter(Boolean).join(" — ");
    if (!text) return toast("Pick a reason", "error");
    if (await setStatus("FAILED", text)) {
      toast("Marked as failed");
      goNext();
    }
  };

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

      {/* Actions */}
      {active && mode === "view" && (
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
              Cancel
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

      {active && mode === "fail" && (
        <div className="bg-white rounded-xl border border-red-200 shadow-card p-5 space-y-4 animate-slide-up">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-slate-900">Why couldn&apos;t you deliver?</h2>
            <button onClick={() => setMode("view")} className="text-sm text-slate-500">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {FAILURE_REASONS.map((r) => (
              <button
                key={r}
                onClick={() => setReason(r)}
                className={`py-3 px-3 rounded-lg text-sm font-semibold border-2 text-left ${reason === r ? "border-red-500 bg-red-50 text-red-700" : "border-slate-200 text-slate-700"}`}
              >
                {r}
              </button>
            ))}
          </div>
          <input
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
            placeholder="Anything else? (optional)"
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-red-400 outline-none"
          />
          <button onClick={fail} disabled={busy || (!reason && !reasonNote.trim())} className="w-full py-4 rounded-xl bg-red-600 text-white font-bold disabled:opacity-40">
            {busy ? "Saving…" : "Mark as failed"}
          </button>
        </div>
      )}

      {!active && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-3">
          {order.status === "FAILED" ? (
            <p className="text-red-700 font-semibold">Not delivered: {order.failureReason}</p>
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
    </div>
  );
}
