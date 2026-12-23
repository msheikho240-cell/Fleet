import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { ORDER_STATUSES } from "@/lib/tracking";
import { backfillCompanyCoordinates, geocodePostcode, normalisePostcode } from "@/lib/geo";
import { logEvent } from "@/lib/events";
import { checkOrderAllowance, companyPrefixes, uniqueTrackingNumber } from "@/lib/company";
import { dayRange, parseLocalDate } from "@/lib/dates";
import { CLOSED_STATUSES, SOON_DAYS, UNPLANNED_STATUSES } from "@/lib/due";
import { duplicateMessage, findDuplicate } from "@/lib/duplicates";
import { collectAmount, normaliseServiceName } from "@/lib/tracking";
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
  // Delivered list: newest delivery first, optional delivery-date range (YYYY-MM-DD)
  const sort = searchParams.get("sort");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  // Delivery-date filters: soon (3 days or less to go, or past), soonunplanned, late, nodate
  const due = searchParams.get("due") || "";

  const where: Prisma.OrderWhereInput = { companyId };

  // Older orders may not have map coordinates yet
  await backfillCompanyCoordinates(companyId);
  if (status === "OPEN") {
    // Still to deliver: everything except delivered and cancelled
    where.status = { notIn: [...CLOSED_STATUSES] };
  } else if (status === "MISSED") {
    // Waiting in Pending after a failed delivery attempt
    where.status = "PENDING";
    where.attempts = { gt: 0 };
  } else if (status && (ORDER_STATUSES as readonly string[]).includes(status)) {
    where.status = status as Prisma.OrderWhereInput["status"];
  }

  // Drivers see only their own orders
  if (!isAdmin) {
    where.driverId = session.userId;
  } else if (driverId) {
    where.driverId = driverId;
  }

  if (from || to) {
    const range: Prisma.DateTimeNullableFilter = {};
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) range.gte = dayRange(from).start;
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) range.lte = dayRange(to).end;
    where.deliveredAt = range;
  }

  let dueCounts: DueCounts | undefined;
  if (isAdmin && sort !== "delivered") {
    const d = await dueBuckets(companyId);
    dueCounts = d.counts;
    const pick: Record<string, Prisma.OrderWhereInput> = {
      soon: d.where.soon,
      soonunplanned: d.where.soonUnplanned,
      late: d.where.late,
      nodate: d.where.noDate,
    };
    if (pick[due]) where.AND = [pick[due]];
  }

  if (q) {
    where.OR = [
      { trackingNumber: { contains: q, mode: "insensitive" } },
      { customerName: { contains: q, mode: "insensitive" } },
      { postcode: { contains: q.replace(/\s+/g, ""), mode: "insensitive" } },
      { postcode: { contains: q, mode: "insensitive" } },
      { deliveryAddress: { contains: q, mode: "insensitive" } },
      { customerPhone: { contains: q } },
      { externalRef: { contains: q, mode: "insensitive" } },
      { customerEmail: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  const [orders, total, grouped, missed, money] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        driver: { select: { name: true } },
        route: { select: { name: true, date: true } },
        services: { select: { id: true, name: true, price: true, notes: true } },
      },
      orderBy:
        sort === "delivered"
          ? [{ deliveredAt: "desc" }, { createdAt: "desc" }]
          : sort === "due" || where.AND
            ? [{ scheduledFor: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }]
            : { createdAt: "desc" },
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
    prisma.order.count({ where: { ...where, status: "PENDING", attempts: { gt: 0 } } }),
    // Money collected across the whole filtered list (Delivered page totals)
    prisma.order.aggregate({ where, _sum: { amountCollected: true } }),
  ]);

  const counts: Record<string, number> = {};
  for (const g of grouped) counts[g.status] = g._count._all;
  counts.MISSED = missed;
  counts.OPEN = Object.entries(counts)
    .filter(([k]) => !["DELIVERED", "CANCELLED", "MISSED", "OPEN"].includes(k))
    .reduce((t, [, n]) => t + n, 0);

  return NextResponse.json({
    orders,
    total,
    page,
    pages: Math.ceil(total / limit),
    counts,
    dueCounts,
    collected: money._sum.amountCollected || 0,
  });
}

type DueCounts = { soon: number; soonUnplanned: number; late: number; noDate: number };

/**
 * Orders coming up, company-wide (search and status filters don't change these).
 * soon: not delivered, delivery date within the next 3 days or already passed.
 * soonUnplanned: the same, but not on a route yet.
 * late: the date has passed. noDate: waiting to plan with no date.
 */
async function dueBuckets(companyId: string) {
  const open = { notIn: [...CLOSED_STATUSES] } as Prisma.EnumOrderStatusFilter;
  const unplanned = { in: [...UNPLANNED_STATUSES] } as Prisma.EnumOrderStatusFilter;
  const today = dayRange();
  const last = new Date();
  last.setDate(last.getDate() + SOON_DAYS);
  const until = dayRange(last).end;

  const where = {
    soon: { companyId, status: open, scheduledFor: { lte: until } },
    soonUnplanned: { companyId, status: unplanned, scheduledFor: { lte: until } },
    late: { companyId, status: open, scheduledFor: { lt: today.start } },
    noDate: { companyId, status: unplanned, scheduledFor: null },
  } satisfies Record<string, Prisma.OrderWhereInput>;

  const [soon, soonUnplanned, late, noDate] = await Promise.all([
    prisma.order.count({ where: where.soon }),
    prisma.order.count({ where: where.soonUnplanned }),
    prisma.order.count({ where: where.late }),
    prisma.order.count({ where: where.noDate }),
  ]);
  return { where, counts: { soon, soonUnplanned, late, noDate } as DueCounts };
}

/** A delivery date from a form or API: YYYY-MM-DD. */
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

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
  /** The day the customer expects it (YYYY-MM-DD) */
  scheduledFor: dateField.nullable().optional(),
  /** Create even though an open order exists at the same postcode */
  allowDuplicate: z.boolean().optional(),
});

// POST /api/orders — create single order (admin)
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  try {
    const body = await req.json();
    const data = createOrderSchema.parse(body);
    data.services = data.services?.map((s) => ({ ...s, name: normaliseServiceName(s.name) }));

    const blocked = await checkOrderAllowance(companyId);
    if (blocked) return blocked;

    // Same order number: never twice. Same postcode with an open order: ask first.
    const dup = await findDuplicate(companyId, data);
    if (dup && (dup.kind === "ref" || !data.allowDuplicate)) {
      return NextResponse.json(
        { error: duplicateMessage(dup), duplicate: { ...dup, canOverride: dup.kind !== "ref" } },
        { status: 409 }
      );
    }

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
        scheduledFor: data.scheduledFor ? parseLocalDate(data.scheduledFor) : null,
        // Item price + service fees = what the driver collects
        amountToCollect: collectAmount(data.sellingPrice, data.services),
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
