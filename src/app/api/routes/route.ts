import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSessionFromRequest, requireRole } from "@/lib/auth";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "DRIVER");
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");

  const where: Record<string, unknown> = {};
  if (date) {
    const d = new Date(date);
    const start = new Date(d.setHours(0, 0, 0, 0));
    const end = new Date(d.setHours(23, 59, 59, 999));
    where.date = { gte: start, lte: end };
  }
  if (session!.role === "DRIVER") {
    where.driverId = session!.userId;
  }

  const routes = await prisma.route.findMany({
    where,
    include: {
      driver: { select: { name: true } },
      vehicle: { select: { registration: true, make: true, model: true } },
      orders: {
        select: {
          id: true,
          status: true,
          customerName: true,
          postcode: true,
          deliveryAddress: true,
          deliverySequence: true,
          sellingPrice: true,
          services: { select: { name: true, price: true } },
        },
        orderBy: { deliverySequence: "asc" },
      },
    },
    orderBy: { date: "desc" },
  });

  return NextResponse.json({ routes });
}

const orderSequenceSchema = z.object({
  id: z.string(),
  deliverySequence: z.number().int().min(1),
});

const createRouteSchema = z.object({
  name: z.string().min(1),
  date: z.string(),
  driverId: z.string(),
  vehicleId: z.string().optional(),
  orderIds: z.array(z.string()).optional(),
  orderSequence: z.array(orderSequenceSchema).optional(),
});

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = requireRole(session, "ADMIN");
  if (denied) return denied;

  try {
    const body = await req.json();
    const data = createRouteSchema.parse(body);

    const route = await prisma.route.create({
      data: {
        name: data.name,
        date: new Date(data.date),
        driverId: data.driverId,
        vehicleId: data.vehicleId,
      },
    });

    // Assign orders with sequence
    if (data.orderSequence && data.orderSequence.length > 0) {
      // Update each order with its sequence position
      await Promise.all(
        data.orderSequence.map((item) =>
          prisma.order.update({
            where: { id: item.id },
            data: {
              routeId: route.id,
              driverId: data.driverId,
              status: "ASSIGNED",
              deliverySequence: item.deliverySequence,
            },
          })
        )
      );
    } else if (data.orderIds && data.orderIds.length > 0) {
      // Fallback: assign with auto-sequence
      await Promise.all(
        data.orderIds.map((id, index) =>
          prisma.order.update({
            where: { id },
            data: {
              routeId: route.id,
              driverId: data.driverId,
              status: "ASSIGNED",
              deliverySequence: index + 1,
            },
          })
        )
      );
    }

    return NextResponse.json({ route }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
