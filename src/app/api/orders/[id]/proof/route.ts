import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { addNote, logEvent } from "@/lib/events";
import { advanceRoute } from "@/lib/routes";
import { saveImage, UploadError } from "@/lib/uploads";
import { formatMoney, isDone, paymentMethodLabel, PAYMENT_METHODS } from "@/lib/tracking";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";

const asFile = (v: FormDataEntryValue | null) => (v instanceof File && v.size > 0 ? v : null);

/**
 * POST /api/orders/:id/proof — complete a delivery.
 * multipart form:
 *   photo, photo2   two delivery photos (both required)
 *   signature       PNG data URL of the customer's signature
 *   safePlace       where it was left, when nobody was there to sign (replaces the signature)
 *   recipientName   who took it in (optional)
 *   paymentMethod   CASH | CARD | BANK_TRANSFER — required when the order has money to collect
 *   amountCollected what the driver took; less than due needs paymentNote
 *   paymentNote     why less was collected
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const order = await prisma.order.findFirst({ where: { id: params.id, companyId } });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (!isAdmin && order.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your order" }, { status: 403 });
  }
  if (isDone(order.status)) {
    return NextResponse.json({ error: "This stop is already finished" }, { status: 409 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form" }, { status: 400 });
  }

  const photo1 = asFile(form.get("photo"));
  const photo2 = asFile(form.get("photo2"));
  const signature = form.get("signature");
  const sigData = typeof signature === "string" && signature.startsWith("data:image/png;base64,") ? signature : null;
  const safePlace = String(form.get("safePlace") || "").trim().slice(0, 200) || null;
  const recipientName = String(form.get("recipientName") || "").trim().slice(0, 120) || null;

  if (!photo1 || !photo2) {
    return NextResponse.json({ error: "Take both delivery photos" }, { status: 400 });
  }
  if (!sigData && !safePlace) {
    return NextResponse.json({ error: "Get the customer's signature, or say where you left it" }, { status: 400 });
  }

  // Money at the door: never let a delivery close without recording it
  const due = order.amountToCollect && order.amountToCollect > 0 && !order.paymentCollectedAt ? order.amountToCollect : 0;
  let payment: { paymentMethod: string; amountCollected: number; paymentCollectedAt: Date; paymentNote: string | null } | null = null;
  if (due > 0) {
    const method = String(form.get("paymentMethod") || "");
    const amount = parseFloat(String(form.get("amountCollected") ?? ""));
    const note = String(form.get("paymentNote") || "").trim().slice(0, 300) || null;
    if (!PAYMENT_METHODS.some((m) => m.id === method)) {
      return NextResponse.json({ error: `Collect ${formatMoney(due)} and choose how it was paid` }, { status: 400 });
    }
    if (!isFinite(amount) || amount < 0 || amount > due * 10) {
      return NextResponse.json({ error: "Enter the amount you collected" }, { status: 400 });
    }
    if (amount + 0.005 < due && !note) {
      return NextResponse.json({ error: `You collected less than ${formatMoney(due)}. Say why` }, { status: 400 });
    }
    payment = { paymentMethod: method, amountCollected: Math.round(amount * 100) / 100, paymentCollectedAt: new Date(), paymentNote: note };
  }

  try {
    const base = `${order.trackingNumber}`;
    const proofPhoto = await saveImage(photo1, "proofs", `${base}-1`);
    const proofPhoto2 = await saveImage(photo2, "proofs", `${base}-2`);

    let proofSignature: string | null = null;
    if (sigData) {
      const buf = Buffer.from(sigData.slice("data:image/png;base64,".length), "base64");
      if (buf.length > 2 * 1024 * 1024) {
        return NextResponse.json({ error: "Signature too large" }, { status: 400 });
      }
      const dir = path.join(process.cwd(), "public", "uploads", "proofs");
      await mkdir(dir, { recursive: true });
      const filename = `${base.replace(/[^A-Za-z0-9-]/g, "")}-${Date.now()}-${randomBytes(8).toString("hex")}-signature.png`;
      await writeFile(path.join(dir, filename), buf);
      proofSignature = `/uploads/proofs/${filename}`;
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        proofPhoto,
        proofPhoto2,
        proofSignature,
        safePlace: sigData ? null : safePlace,
        recipientName,
        ...(payment || {}),
        status: "DELIVERED",
        deliveredAt: new Date(),
      },
    });

    const note = recipientName
      ? `Received by ${recipientName}`
      : !sigData && safePlace
        ? `Left in a safe place: ${safePlace}`
        : "Delivered and signed for";
    await logEvent(order.id, "DELIVERED", note, session.name);
    if (payment) {
      const short = payment.amountCollected + 0.005 < due;
      await addNote(
        order.id,
        "DELIVERED",
        `Collected ${formatMoney(payment.amountCollected)} by ${paymentMethodLabel(payment.paymentMethod).toLowerCase()}` +
          (short ? ` (${formatMoney(due - payment.amountCollected)} short: ${payment.paymentNote})` : ""),
        session.name
      );
    }
    if (order.routeId) await advanceRoute(order.routeId);

    return NextResponse.json({ order: updated });
  } catch (err) {
    if (err instanceof UploadError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
