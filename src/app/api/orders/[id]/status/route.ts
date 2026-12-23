import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { advanceRoute } from "@/lib/routes";
import { z } from "zod";

const updateStatusSchema = z.object({
  status: z.enum(["PENDING", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"]),
  failureReason: z.string().max(300).optional(),
});

const NOTES: Record<string, string> = {
  IN_TRANSIT: "On the van and on its way",
  OUT_FOR_DELIVERY: "Driver is heading to you now",
  DELIVERED: "Delivered",
};

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const { id } = params;

  try {
    const body = await req.json();
    const { status, failureReason } = updateStatusSchema.parse(body);

    const order = await prisma.order.findFirst({ where: { id, companyId } });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Drivers can only update their own orders
    if (!isAdmin && order.driverId !== session.userId) {
      return NextResponse.json({ error: "Not your order" }, { status: 403 });
    }

    // Finishing a stop has its own checks: proof + payment (/proof) or a reason (/attempt)
    if (!isAdmin && (status === "DELIVERED" || status === "FAILED")) {
      return NextResponse.json(
        { error: status === "DELIVERED" ? "Use Deliver to add photos, signature and payment" : "Use Can't deliver to give a reason" },
        { status: 400 }
      );
    }
    if (status === "DELIVERED" && order.amountToCollect && order.amountToCollect > 0 && !order.paymentCollectedAt) {
      return NextResponse.json({ error: "This order has payment to collect. The driver must record it on delivery" }, { status: 400 });
    }

    const updateData: Record<string, unknown> = { status };
    if (status === "DELIVERED") updateData.deliveredAt = new Date();
    if (status === "OUT_FOR_DELIVERY") updateData.outForDeliveryAt = new Date();
    if (status === "FAILED") updateData.failureReason = failureReason || "Delivery attempt failed";

    const updated = await prisma.order.update({ where: { id }, data: updateData });

    if (order.status !== status) {
      await logEvent(id, status, status === "FAILED" ? (failureReason || "Delivery attempt failed") : NOTES[status]);
    }

    // Starting any stop starts the route; finishing the last stop completes it
    if (order.routeId) {
      if (["IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(status)) {
        await prisma.route.updateMany({
          where: { id: order.routeId, startedAt: null },
          data: { startedAt: new Date() },
        });
      }
      if (["DELIVERED", "FAILED"].includes(status)) await advanceRoute(order.routeId);
    }

    return NextResponse.json({ order: updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    console.error("Status update error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
