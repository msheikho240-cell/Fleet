import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { addNote } from "@/lib/events";
import { z } from "zod";

const schema = z.object({ text: z.string().trim().min(1).max(1000) });

/** POST /api/orders/:id/notes — internal comment from the driver or the office (customers never see it). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const order = await prisma.order.findFirst({
    where: { id: params.id, companyId },
    select: { id: true, status: true, driverId: true },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (!isAdmin && order.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your order" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Write a note first" }, { status: 400 });

  const event = await addNote(order.id, order.status, parsed.data.text, session.name);
  return NextResponse.json({ event }, { status: 201 });
}
