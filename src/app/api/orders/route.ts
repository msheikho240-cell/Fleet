import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSessionFromRequest, requireRole } from "@/lib/auth";
import { generateTrackingNumber } from "@/lib/tracking";
import { z } from "zod";

// GET /api/orders — list orders (admin & driver)
export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "DRIVER");
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const driverId = searchParams.get("driverId") || undefined;
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");

  const where: Record<string, unknown> = {};
  if (status) where.status = status;

  // Drivers see only their own orders
  if (session!.role === "DRIVER") {
    where.driverId = session!.userId;
  } else if (driverId) {
    where.driverId = driverId;
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: { driver: { select: { name: true } }, route: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return NextResponse.json({ orders, total, page, pages: Math.ceil(total / limit) });
}

const createOrderSchema = z.object({
  customerName: z.string().min(1),
  customerEmail: z.string().email().optional(),
  customerPhone: z.string().optional(),
  deliveryAddress: z.string().min(1),
  postcode: z.string().min(3),
  description: z.string().optional(),
  weight: z.number().optional(),
  notes: z.string().optional(),
  prefix: z.enum(["DXP", "FH"]).default("DXP"),
});

// POST /api/orders — create single order (admin)
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "ADMIN");
  if (denied) return denied;

  try {
    const body = await req.json();
    const data = createOrderSchema.parse(body);

    const order = await prisma.order.create({
      data: {
        trackingNumber: generateTrackingNumber(data.prefix),
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        deliveryAddress: data.deliveryAddress,
        postcode: data.postcode.toUpperCase(),
        description: data.description,
        weight: data.weight,
        notes: data.notes,
      },
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    console.error("Create order error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
