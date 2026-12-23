import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { logEvent } from "@/lib/events";
import { DONE_STATUSES, isDone } from "@/lib/tracking";
import type { OrderStatus } from "@prisma/client";

export { dayRange, parseLocalDate, isLive, LIVE_LOCATION_MS } from "@/lib/dates";

/**
 * After a stop is finished: the next stop on a started route becomes "Out for delivery"
 * (so that customer sees "you're next"), and the route is closed once every stop is done.
 */
export async function advanceRoute(routeId: string): Promise<void> {
  const route = await prisma.route.findUnique({
    where: { id: routeId },
    select: {
      startedAt: true,
      orders: { select: { id: true, status: true }, orderBy: { deliverySequence: "asc" } },
    },
  });
  if (!route) return;
  const open = route.orders.filter((o) => !isDone(o.status));
  if (open.length === 0) {
    await completeRouteIfDone(routeId);
    return;
  }
  const alreadyOut = open.some((o) => o.status === "OUT_FOR_DELIVERY");
  const next = open.find((o) => o.status === "IN_TRANSIT");
  if (route.startedAt && !alreadyOut && next) {
    await prisma.order.update({
      where: { id: next.id },
      data: { status: "OUT_FOR_DELIVERY", outForDeliveryAt: new Date() },
    });
    await logEvent(next.id, "OUT_FOR_DELIVERY", "You're the next stop");
  }
}

/** Mark a route completed once every stop is delivered, failed or cancelled. */
export async function completeRouteIfDone(routeId: string): Promise<void> {
  const open = await prisma.order.count({
    where: { routeId, status: { notIn: DONE_STATUSES as OrderStatus[] } },
  });
  if (open === 0) {
    await prisma.route.updateMany({
      where: { id: routeId, completedAt: null },
      data: { completedAt: new Date() },
    });
  }
}

/** Fields the planner, maps and driver app need for each stop. */
export const ROUTE_ORDER_SELECT = {
  id: true,
  trackingNumber: true,
  status: true,
  customerName: true,
  customerPhone: true,
  postcode: true,
  deliveryAddress: true,
  description: true,
  notes: true,
  deliverySequence: true,
  sellingPrice: true,
  latitude: true,
  longitude: true,
  deliveredAt: true,
  attempts: true,
  scheduledFor: true,
  failureReason: true,
  externalRef: true,
  amountToCollect: true,
  amountCollected: true,
  paymentMethod: true,
  paymentCollectedAt: true,
  services: { select: { name: true, price: true } },
} satisfies Prisma.OrderSelect;
