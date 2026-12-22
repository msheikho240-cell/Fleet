import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authenticateApiKey } from "@/lib/apikeys";
import { baseUrlFrom, publicOrder } from "@/lib/public-order";

type Ctx = { params: { trackingNumber: string } };

/** GET /api/v1/orders/:trackingNumber — status, history and proof of delivery. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const caller = await authenticateApiKey(req);
  if (caller instanceof Response) return caller;

  const order = await prisma.order.findFirst({
    where: { trackingNumber: params.trackingNumber.toUpperCase(), companyId: caller.companyId },
    include: {
      services: { select: { name: true, price: true } },
      route: { select: { date: true } },
      events: { where: { kind: "STATUS" }, select: { status: true, note: true, createdAt: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  return NextResponse.json({ order: publicOrder(order, baseUrlFrom(req)) });
}

/** DELETE /api/v1/orders/:trackingNumber — cancel an order that hasn't been put on a van yet. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const caller = await authenticateApiKey(req);
  if (caller instanceof Response) return caller;

  const order = await prisma.order.findFirst({
    where: { trackingNumber: params.trackingNumber.toUpperCase(), companyId: caller.companyId },
    select: { id: true, status: true },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.status !== "PENDING") {
    return NextResponse.json({ error: "Only orders that are still pending can be cancelled" }, { status: 409 });
  }
  await prisma.order.delete({ where: { id: order.id } });
  return NextResponse.json({ cancelled: true });
}
