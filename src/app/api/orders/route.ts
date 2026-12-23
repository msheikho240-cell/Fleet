import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { ORDER_STATUSES } from "@/lib/tracking";
import { backfillCompanyCoordinates, geocodePostcode, normalisePostcode } from "@/lib/geo";
import { logEvent } from "@/lib/events";
import { checkOrderAllowance, companyPrefixes, uniqueTrackingNumber } from "@/lib/company";
import { z } from "zod";

// GET /api/orders — list orders (admin & driver)
export async function GET(req: NextRequest) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const driverId = searchParams.get("driverId") || undefined;
  const q = searchParams.get("q")?.trim() || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "100") || 100));

  const where: Prisma.OrderWhereInput = { companyId };

  // Older orders may not have map coordinates yet
  await backfillCompanyCoordinates(companyId);
  if (status && (ORDER_STATUSES as readonly string[]).includes(status)) {
    where.status = status as Prisma.OrderWhereInput["status"];
  }

  // Drivers see only their own orders
  if (!isAdmin) {
    where.driverId = session.userId;
  } else if (driverId) {
    where.driverId = driverId;
  }

  if (q) {
    where.OR = [
      { trackingNumber: { contains: q, mode: "insensitive" } },
      { customerName: { contains: q, mode: "insensitive" } },
      { postcode: { contains: q.replace(/\s+/g, ""), mode: "insensitive" } },
      { postcode: { contains: q, mode: "insensitive" } },
      { deliveryAddress: { contains: q, mode: "insensitive" } },
      { customerPhone: { contains: q } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  const [orders, total, grouped] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        driver: { select: { name: true } },
        route: { select: { name: true } },
        services: { select: { id: true, name: true, price: true, notes: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
    // Counts per status for the stat cards (ignores the status filter so the cards stay meaningful)
    prisma.order.groupBy({
      by: ["status"],
      where: { ...where, status: undefined },
      _count: { _all: true },
    }),
  ]);

  const counts: Record<string, number> = {};
  for (const g of grouped) counts[g.status] = g._count._all;

  return NextResponse.json({ orders, total, page, pages: Math.ceil(total / limit), counts });
}

const serviceSchema = z.object({
  name: z.string().min(1),
  price: z.number().min(0).default(0),
  notes: z.string().optional(),
});

const createOrderSchema = z.object({
  customerName: z.string().min(1),
  customerEmail: z.string().email().optional(),
  customerPhone: z.string().optional(),
  deliveryAddress: z.string().min(1),
  postcode: z.string().min(3),
  description: z.string().optional(),
  weight: z.number().optional(),
  notes: z.string().optional(),
  prefix: z.string().optional(),
  externalRef: z.string().max(100).optional(),
  /** What the driver collects at the door. 0 or missing = already paid */
  sellingPrice: z.number().min(0).max(100000).optional(),
  services: z.array(serviceSchema).optional(),
});

// POST /api/orders — create single order (admin)
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  try {
    const body = await req.json();
    const data = createOrderSchema.parse(body);

    const blocked = await checkOrderAllowance(companyId);
    if (blocked) return blocked;

    const prefixes = await companyPrefixes(companyId);
    const prefix = data.prefix && prefixes.includes(data.prefix.toUpperCase()) ? data.prefix.toUpperCase() : prefixes[0];
    const postcode = normalisePostcode(data.postcode);
    const coords = await geocodePostcode(postcode);

    const order = await prisma.order.create({
      data: {
        trackingNumber: await uniqueTrackingNumber(prefix),
        companyId,
        source: "dashboard",
        externalRef: data.externalRef,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        deliveryAddress: data.deliveryAddress,
        postcode,
        latitude: coords?.lat,
        longitude: coords?.lng,
        description: data.description,
        weight: data.weight,
        notes: data.notes,
        sellingPrice: data.sellingPrice,
        amountToCollect: data.sellingPrice && data.sellingPrice > 0 ? data.sellingPrice : null,
        services:
          data.services && data.services.length > 0
            ? { create: data.services.map((s) => ({ name: s.name, price: s.price, notes: s.notes })) }
            : undefined,
      },
      include: { services: true },
    });

    await logEvent(order.id, "PENDING", "Order received");

    return NextResponse.json({ order, located: !!coords }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    console.error("Create order error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
