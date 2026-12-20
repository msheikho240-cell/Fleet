import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const trackingNumber = searchParams.get("tracking")?.trim().toUpperCase();
  const postcode = searchParams.get("postcode")?.trim().toUpperCase().replace(/\s+/g, "");

  if (!trackingNumber || !postcode) {
    return NextResponse.json(
      { error: "Tracking number and postcode are required" },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { trackingNumber },
    select: {
      trackingNumber: true,
      status: true,
      customerName: true,
      deliveryAddress: true,
      postcode: true,
      description: true,
      proofPhoto: true,
      deliveredAt: true,
      failureReason: true,
      createdAt: true,
      updatedAt: true,
      driver: { select: { name: true } },
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Verify postcode matches (security: only the recipient can track)
  const normalised = order.postcode.toUpperCase().replace(/\s+/g, "");
  if (normalised !== postcode) {
    return NextResponse.json({ error: "Postcode does not match" }, { status: 403 });
  }

  return NextResponse.json({ order });
}
