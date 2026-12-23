import { publicFailureReason } from "@/lib/tracking";
import { STATUS_LABELS, trackingUrl } from "@/lib/tracking";

/** The shape third-party systems get back from /api/v1. Keep this stable — integrations depend on it. */
export function publicOrder(
  o: {
    trackingNumber: string;
    externalRef: string | null;
    status: string;
    customerName: string;
    deliveryAddress: string;
    postcode: string;
    description: string | null;
    sellingPrice: number | null;
    amountToCollect?: number | null;
    amountCollected?: number | null;
    paymentMethod?: string | null;
    paymentCollectedAt?: Date | null;
    deliverySequence: number | null;
    recipientName: string | null;
    proofPhoto: string | null;
    proofPhoto2?: string | null;
    safePlace?: string | null;
    proofSignature: string | null;
    deliveredAt: Date | null;
    failureReason: string | null;
    createdAt: Date;
    updatedAt: Date;
    services?: { name: string; price: number }[];
    events?: { status: string; note: string | null; createdAt: Date }[];
    route?: { date: Date } | null;
    scheduledFor?: Date | null;
  },
  baseUrl: string
) {
  const abs = (p: string | null) => (p ? `${baseUrl}${p}` : null);
  return {
    trackingNumber: o.trackingNumber,
    reference: o.externalRef,
    status: o.status,
    statusLabel: STATUS_LABELS[o.status] || o.status,
    trackingUrl: `${baseUrl}/track?tracking=${encodeURIComponent(o.trackingNumber)}&postcode=${encodeURIComponent(o.postcode)}`,
    customerName: o.customerName,
    deliveryAddress: o.deliveryAddress,
    postcode: o.postcode,
    description: o.description,
    sellingPrice: o.sellingPrice,
    payment: o.amountToCollect
      ? {
          toCollect: o.amountToCollect,
          collected: o.amountCollected ?? null,
          method: o.paymentMethod ?? null,
          collectedAt: o.paymentCollectedAt ?? null,
        }
      : null,
    services: o.services?.map((s) => ({ name: s.name, price: s.price })) || [],
    // The customer's delivery date (YYYY-MM-DD), and the day it's actually planned on a route
    deliveryDate: o.scheduledFor ? o.scheduledFor.toISOString().slice(0, 10) : null,
    scheduledDate: o.route?.date ?? null,
    stopNumber: o.deliverySequence,
    proof: o.deliveredAt
      ? {
          recipientName: o.recipientName,
          photoUrl: abs(o.proofPhoto),
          photoUrls: [o.proofPhoto, o.proofPhoto2].filter(Boolean).map((p) => abs(p as string)),
          signatureUrl: abs(o.proofSignature),
          safePlace: o.safePlace ?? null,
          deliveredAt: o.deliveredAt,
        }
      : null,
    failureReason: publicFailureReason(o.failureReason),
    history: o.events?.map((e) => ({ status: e.status, note: e.note, at: e.createdAt })),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

export function baseUrlFrom(req: { nextUrl: { origin: string } }): string {
  return (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
}

// re-exported so API routes need one import
export { trackingUrl };
