import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { addNote, logEvent } from "@/lib/events";
import { advanceRoute, completeRouteIfDone } from "@/lib/routes";
import { formatMoney, paymentMethodLabel, PAYMENT_METHODS, STATUS_LABELS } from "@/lib/tracking";
import type { OrderStatus } from "@prisma/client";
import { z } from "zod";

const schema = z.object({
  /** ON_ROUTE = not delivered after all, back on its route */
  to: z.enum(["ON_ROUTE", "PENDING", "DELIVERED", "CANCELLED"]),
  reason: z.string().trim().min(3, "Say why the status is changing").max(500),
  /** Undoing a delivery: the money recorded wasn't really collected */
  clearPayment: z.boolean().optional(),
  /** Marking delivered by hand when money was due */
  payment: z
    .object({
      method: z.string(),
      amount: z.number().min(0).max(1_000_000),
      note: z.string().trim().max(300).optional(),
    })
    .optional(),
});

/**
 * POST /api/orders/:id/correct — the office changes an order's status by hand (admin only),
 * e.g. a driver tapped Delivered at the wrong door. Every change is logged with who made it and why.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId, session } = auth;

  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.errors[0]?.message : null;
    return NextResponse.json({ error: msg || "Invalid input" }, { status: 400 });
  }

  const order = await prisma.order.findFirst({
    where: { id: params.id, companyId },
    include: { route: { select: { id: true, name: true, startedAt: true, driver: { select: { name: true } } } } },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const wasDelivered = order.status === "DELIVERED";
  const paidRecord = !!order.paymentCollectedAt;
  const clearPayment = wasDelivered && paidRecord && body.to !== "DELIVERED" && body.clearPayment === true;
  const paymentReset = clearPayment ? { amountCollected: null, paymentMethod: null, paymentCollectedAt: null, paymentNote: null } : {};

  let data: Record<string, unknown>;
  let newStatus: OrderStatus;
  let customerNote: string;

  switch (body.to) {
    case "ON_ROUTE": {
      if (!order.route) return NextResponse.json({ error: "This order isn't on a route. Use Back to Pending, then plan it." }, { status: 400 });
      if (["ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(order.status)) {
        return NextResponse.json({ error: "It's already on its route" }, { status: 400 });
      }
      newStatus = order.route.startedAt ? "IN_TRANSIT" : "ASSIGNED";
      data = { status: newStatus, deliveredAt: null, cancelledAt: null, outForDeliveryAt: null, ...paymentReset };
      customerNote = wasDelivered ? "Status corrected: your order hasn't been delivered yet and is still on its way" : "Back on the delivery route";
      break;
    }
    case "PENDING":
      if (order.status === "PENDING") return NextResponse.json({ error: "It's already in Pending" }, { status: 400 });
      newStatus = "PENDING";
      data = {
        status: newStatus,
        routeId: null,
        driverId: null,
        deliverySequence: null,
        outForDeliveryAt: null,
        deliveredAt: null,
        cancelledAt: null,
        ...paymentReset,
      };
      customerNote = wasDelivered ? "Status corrected: your order hasn't been delivered yet. We'll arrange the delivery" : "We're arranging a new delivery for you";
      break;
    case "DELIVERED": {
      if (wasDelivered) return NextResponse.json({ error: "It's already delivered" }, { status: 400 });
      newStatus = "DELIVERED";
      data = { status: newStatus, deliveredAt: new Date(), cancelledAt: null };
      // Money due at the door has to be accounted for, even when the office closes it
      const due = order.amountToCollect && order.amountToCollect > 0 && !paidRecord ? order.amountToCollect : 0;
      if (due > 0) {
        const p = body.payment;
        if (!p || !PAYMENT_METHODS.some((m) => m.id === p.method)) {
          return NextResponse.json({ error: `${formatMoney(due)} was due on delivery. Say how it was paid` }, { status: 400 });
        }
        if (p.amount + 0.005 < due && !p.note) {
          return NextResponse.json({ error: `Less than ${formatMoney(due)} was collected. Say why` }, { status: 400 });
        }
        Object.assign(data, {
          amountCollected: Math.round(p.amount * 100) / 100,
          paymentMethod: p.method,
          paymentCollectedAt: new Date(),
          paymentNote: p.note || null,
        });
      }
      customerNote = "Delivered";
      break;
    }
    case "CANCELLED":
      if (order.status === "CANCELLED") return NextResponse.json({ error: "It's already cancelled" }, { status: 400 });
      newStatus = "CANCELLED";
      data = { status: newStatus, cancelledAt: new Date(), outForDeliveryAt: null, failureReason: body.reason.slice(0, 120), ...paymentReset };
      customerNote = "Order cancelled";
      break;
  }

  await prisma.order.update({ where: { id: order.id }, data });
  if (body.to === "ON_ROUTE" && order.route) {
    await prisma.route.update({ where: { id: order.route.id }, data: { completedAt: null } });
  }

  await logEvent(order.id, newStatus, customerNote, session.name);
  const changes = [`Status changed by the office: ${STATUS_LABELS[order.status]} → ${STATUS_LABELS[newStatus]}. Reason: ${body.reason}`];
  if (clearPayment) {
    changes.push(`Payment record cleared (${formatMoney(order.amountCollected)} ${paymentMethodLabel(order.paymentMethod).toLowerCase()}): the driver must collect it again`);
  } else if (wasDelivered && paidRecord && body.to !== "DELIVERED") {
    changes.push(`Payment record kept (${formatMoney(order.amountCollected)} ${paymentMethodLabel(order.paymentMethod).toLowerCase()})`);
  }
  await addNote(order.id, newStatus, changes.join("\n"), session.name);

  // Keep the route's next stop and finished state right
  if (order.route) {
    if (order.route.startedAt) await advanceRoute(order.route.id);
    else await completeRouteIfDone(order.route.id);
  }

  return NextResponse.json({ ok: true, status: newStatus });
}
