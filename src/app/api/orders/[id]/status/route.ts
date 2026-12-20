import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSessionFromRequest, requireRole } from "@/lib/auth";
import { z } from "zod";

const updateStatusSchema = z.object({
  status: z.enum(["PENDING", "ASSIGNED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"]),
  failureReason: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "DRIVER");
  if (denied) return denied;

  const { id } = await params;

  try {
    const body = await req.json();
    const { status, failureReason } = updateStatusSchema.parse(body);

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Drivers can only update their own orders
    if (session!.role === "DRIVER" && order.driverId !== session!.userId) {
      return NextResponse.json({ error: "Not your order" }, { status: 403 });
    }

    const updateData: Record<string, unknown> = { status };
    if (status === "DELIVERED") {
      updateData.deliveredAt = new Date();
    }
    if (status === "FAILED" && failureReason) {
      updateData.failureReason = failureReason;
    }

    const updated = await prisma.order.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ order: updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
