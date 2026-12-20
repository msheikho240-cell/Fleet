import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { logEvents } from "@/lib/events";

/**
 * POST /api/routes/:id/start — driver loads the van and sets off.
 * Every ASSIGNED stop on the route becomes IN_TRANSIT and the first open stop becomes OUT_FOR_DELIVERY.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const route = await prisma.route.findFirst({
    where: { id: params.id, companyId },
    include: { orders: { select: { id: true, status: true, deliverySequence: true }, orderBy: { deliverySequence: "asc" } } },
  });
  if (!route) return NextResponse.json({ error: "Route not found" }, { status: 404 });
  if (!isAdmin && route.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your route" }, { status: 403 });
  }

  const assigned = route.orders.filter((o) => o.status === "ASSIGNED").map((o) => o.id);
  const firstOpen = route.orders.find((o) => ["ASSIGNED", "IN_TRANSIT"].includes(o.status));
  const now = new Date();

  await prisma.$transaction([
    prisma.order.updateMany({ where: { id: { in: assigned } }, data: { status: "IN_TRANSIT" } }),
    ...(firstOpen
      ? [prisma.order.update({ where: { id: firstOpen.id }, data: { status: "OUT_FOR_DELIVERY", outForDeliveryAt: now } })]
      : []),
    prisma.route.update({ where: { id: route.id }, data: { startedAt: route.startedAt ?? now } }),
  ]);

  await logEvents(assigned, "IN_TRANSIT", "Loaded on the van — driver has set off");
  if (firstOpen) await logEvents([firstOpen.id], "OUT_FOR_DELIVERY", "You're the next stop");

  return NextResponse.json({ success: true, started: assigned.length });
}
