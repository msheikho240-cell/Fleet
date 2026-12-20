import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { z } from "zod";

const schema = z.object({
  tracking: z.string().min(3),
  postcode: z.string().min(3),
  rating: z.number().int().min(1).max(5),
  feedback: z.string().max(1000).optional(),
});

/** POST /api/tracking/feedback — the customer rates a delivered order (once). */
export async function POST(req: NextRequest) {
  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Please choose a rating from 1 to 5" }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { trackingNumber: data.tracking.trim().toUpperCase() },
    select: { id: true, postcode: true, status: true, rating: true },
  });
  const pc = data.postcode.toUpperCase().replace(/\s+/g, "");
  if (!order || order.postcode.toUpperCase().replace(/\s+/g, "") !== pc) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (order.status !== "DELIVERED") {
    return NextResponse.json({ error: "You can rate your delivery once it has arrived" }, { status: 400 });
  }
  if (order.rating) {
    return NextResponse.json({ error: "Thanks — you've already rated this delivery" }, { status: 409 });
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { rating: data.rating, feedback: data.feedback?.trim() || null, feedbackAt: new Date() },
  });
  return NextResponse.json({ success: true });
}
