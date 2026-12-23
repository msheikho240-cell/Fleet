import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { addNote, logEvent } from "@/lib/events";
import { advanceRoute } from "@/lib/routes";
import { localDateKey, parseLocalDate } from "@/lib/dates";
import { saveImage, UploadError } from "@/lib/uploads";
import { attemptCustomerMessage, attemptCustomerNote, CANT_DELIVER_OPTIONS, isDone, type AttemptOutcome } from "@/lib/tracking";

const OUTCOMES: AttemptOutcome[] = ["RETRY_TODAY", "RESCHEDULE", "RETURN", "CANCEL"];

/**
 * POST /api/orders/:id/attempt — the driver couldn't deliver this stop.
 * multipart form:
 *   reason   why it failed (required)
 *   outcome  RETRY_TODAY | RESCHEDULE | RETURN | CANCEL (required)
 *   date     YYYY-MM-DD, required for RESCHEDULE
 *   comment  internal note for the office (optional, never shown to the customer)
 *   photo    picture of the door etc. (optional)
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const order = await prisma.order.findFirst({
    where: { id: params.id, companyId },
    include: { company: { select: { name: true } } },
  });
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

  const reason = String(form.get("reason") || "").trim().slice(0, 80);
  const outcome = String(form.get("outcome") || "") as AttemptOutcome;
  const comment = String(form.get("comment") || "").trim().slice(0, 1000);
  const dateKey = String(form.get("date") || "").trim();
  const file = form.get("photo");
  const photo = file instanceof File && file.size > 0 ? file : null;

  if (!reason) return NextResponse.json({ error: "Pick a reason" }, { status: 400 });
  const option = CANT_DELIVER_OPTIONS.find((o) => o.reason === reason);
  if (option && !option.outcomes.includes(outcome)) {
    return NextResponse.json({ error: "That next step doesn't fit this reason" }, { status: 400 });
  }
  const isOther = reason === "Other";
  if (isOther && comment.length < 3) {
    return NextResponse.json({ error: "Write the reason" }, { status: 400 });
  }
  // The office sees the driver's own words for "Other"; the customer only ever sees the standard reasons
  const officeReason = isOther ? `Other: ${comment}`.slice(0, 120) : reason;
  if (!OUTCOMES.includes(outcome)) return NextResponse.json({ error: "Pick what happens next" }, { status: 400 });

  let scheduledFor: Date | null = null;
  if (outcome === "RESCHEDULE") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return NextResponse.json({ error: "Pick a new delivery day" }, { status: 400 });
    }
    const today = localDateKey();
    const max = localDateKey(new Date(Date.now() + 90 * 86400000));
    if (dateKey < today || dateKey > max) {
      return NextResponse.json({ error: "Pick a day in the next 3 months" }, { status: 400 });
    }
    scheduledFor = parseLocalDate(dateKey);
  }

  let attemptPhoto: string | undefined;
  if (photo) {
    try {
      attemptPhoto = await saveImage(photo, "attempts", order.trackingNumber);
    } catch (err) {
      const msg = err instanceof UploadError ? err.message : "Photo upload failed";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }

  const base = {
    attempts: { increment: 1 },
    failureReason: officeReason,
    lastAttemptAt: new Date(),
    lastAttemptBy: session.name,
    outForDeliveryAt: null,
    ...(attemptPhoto ? { attemptPhoto } : {}),
  };

  let data: Record<string, unknown>;
  let newStatus: "IN_TRANSIT" | "ASSIGNED" | "PENDING" | "FAILED" | "CANCELLED";

  switch (outcome) {
    case "RETRY_TODAY": {
      // Keep it on the route, as the last stop
      let lastSeq = order.deliverySequence ?? 0;
      let started = false;
      if (order.routeId) {
        const route = await prisma.route.findUnique({
          where: { id: order.routeId },
          select: { startedAt: true, orders: { select: { deliverySequence: true } } },
        });
        started = !!route?.startedAt;
        lastSeq = Math.max(lastSeq, ...(route?.orders.map((o) => o.deliverySequence ?? 0) || [0]));
      }
      newStatus = started ? "IN_TRANSIT" : "ASSIGNED";
      data = { ...base, status: newStatus, deliverySequence: lastSeq + 1 };
      break;
    }
    case "RESCHEDULE":
      // Back to the office's pending list, with the new day on it
      newStatus = "PENDING";
      data = { ...base, status: newStatus, scheduledFor, routeId: null, driverId: null, deliverySequence: null };
      break;
    case "RETURN":
      // Back to the office's Pending list (with the attempt details) to be planned again
      newStatus = "PENDING";
      data = { ...base, status: newStatus, routeId: null, driverId: null, deliverySequence: null };
      break;
    case "CANCEL":
      newStatus = "CANCELLED";
      data = { ...base, status: newStatus, cancelledAt: new Date() };
      break;
  }

  const updated = await prisma.order.update({ where: { id: order.id }, data });

  await logEvent(order.id, newStatus, attemptCustomerNote(outcome, reason, dateKey || undefined), session.name);
  if (comment) await addNote(order.id, newStatus, isOther ? `Reason: ${comment}` : comment, session.name);
  if (order.routeId) await advanceRoute(order.routeId);

  const firstName = order.customerName.split(" ")[0] || order.customerName;
  return NextResponse.json({
    order: updated,
    outcome,
    customerMessage: attemptCustomerMessage(outcome, firstName, order.company?.name || "delivery", dateKey || undefined),
  });
}
