import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { authenticateApiKey } from "@/lib/apikeys";
import { checkOrderAllowance, companyPrefixes, uniqueTrackingNumber } from "@/lib/company";
import { geocodePostcodes, normalisePostcode } from "@/lib/geo";
import { logEvents } from "@/lib/events";
import { collectAmount, normaliseServiceName, ORDER_STATUSES } from "@/lib/tracking";
import { baseUrlFrom, publicOrder } from "@/lib/public-order";
import { z } from "zod";
import { parseLocalDate } from "@/lib/dates";

const orderSchema = z.object({
  customerName: z.string().trim().min(1).max(120),
  deliveryAddress: z.string().trim().min(1).max(300),
  postcode: z.string().trim().min(3).max(10),
  customerEmail: z.string().trim().email().optional(),
  customerPhone: z.string().trim().max(30).optional(),
  description: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
  /** What the driver collects at the door; leave out or 0 if the customer already paid */
  sellingPrice: z.number().min(0).max(100000).optional(),
  weight: z.number().min(0).optional(),
  /** Your own order number — sending the same reference twice returns the existing order */
  reference: z.string().trim().max(100).optional(),
  prefix: z.string().trim().max(5).optional(),
  services: z.array(z.object({ name: z.string().trim().min(1).max(60), price: z.number().min(0).default(0) })).max(10).optional(),
  /** The day the customer expects it: YYYY-MM-DD */
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").optional(),
});

const bodySchema = z.union([orderSchema, z.object({ orders: z.array(orderSchema).min(1).max(100) })]);

const INCLUDE = { services: { select: { name: true, price: true } }, route: { select: { date: true } } } as const;

/**
 * POST /api/v1/orders — create one order, or up to 100 with { "orders": [...] }.
 * GET  /api/v1/orders?status=DELIVERED&reference=1234&limit=50&page=1
 * Auth: Authorization: Bearer fd_live_…
 */
export async function POST(req: NextRequest) {
  const caller = await authenticateApiKey(req);
  if (caller instanceof Response) return caller;
  const { companyId } = caller;

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid order", details: err instanceof z.ZodError ? err.errors.map((e) => `${e.path.join(".")}: ${e.message}`) : undefined },
      { status: 400 }
    );
  }
  const items = "orders" in parsed ? parsed.orders : [parsed];
  const base = baseUrlFrom(req);

  // Orders that were already sent (same reference) are returned as they are
  const refs = items.map((i) => i.reference).filter((r): r is string => !!r);
  const existing = refs.length
    ? await prisma.order.findMany({ where: { companyId, externalRef: { in: refs } }, include: INCLUDE })
    : [];
  const byRef = new Map(existing.map((o) => [o.externalRef!, o]));
  const fresh = items.filter((i) => !i.reference || !byRef.has(i.reference));

  if (fresh.length) {
    const blocked = await checkOrderAllowance(companyId, fresh.length);
    if (blocked) return blocked;
  }

  const prefixes = await companyPrefixes(companyId);
  const coords = await geocodePostcodes(fresh.map((i) => i.postcode));
  const results: ReturnType<typeof publicOrder>[] = [];
  const createdIds: string[] = [];

  for (const item of items) {
    const already = item.reference ? byRef.get(item.reference) : undefined;
    if (already) {
      results.push(publicOrder(already, base));
      continue;
    }
    const postcode = normalisePostcode(item.postcode);
    const ll = coords.get(postcode);
    const prefix = item.prefix && prefixes.includes(item.prefix.toUpperCase()) ? item.prefix.toUpperCase() : prefixes[0];
    const order = await prisma.order.create({
      data: {
        companyId,
        source: "api",
        externalRef: item.reference || null,
        trackingNumber: await uniqueTrackingNumber(prefix),
        customerName: item.customerName,
        customerEmail: item.customerEmail || null,
        customerPhone: item.customerPhone || null,
        deliveryAddress: item.deliveryAddress,
        postcode,
        latitude: ll?.lat ?? null,
        longitude: ll?.lng ?? null,
        description: item.description || null,
        notes: item.notes || null,
        sellingPrice: item.sellingPrice ?? null,
        // Item price + service fees = what the driver collects
        amountToCollect: collectAmount(item.sellingPrice, item.services),
        weight: item.weight ?? null,
        scheduledFor: item.deliveryDate ? parseLocalDate(item.deliveryDate) : null,
        services: item.services?.length ? { create: item.services.map((s) => ({ ...s, name: normaliseServiceName(s.name) })) } : undefined,
      },
      include: INCLUDE,
    });
    if (item.reference) byRef.set(item.reference, order);
    createdIds.push(order.id);
    results.push(publicOrder(order, base));
  }

  await logEvents(createdIds, "PENDING", "Order received");

  const status = createdIds.length ? 201 : 200;
  return NextResponse.json("orders" in parsed ? { orders: results, created: createdIds.length } : { order: results[0], created: createdIds.length > 0 }, { status });
}

export async function GET(req: NextRequest) {
  const caller = await authenticateApiKey(req);
  if (caller instanceof Response) return caller;

  const sp = req.nextUrl.searchParams;
  const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") || "50") || 50));
  const page = Math.max(1, parseInt(sp.get("page") || "1") || 1);
  const where: Prisma.OrderWhereInput = { companyId: caller.companyId };
  const status = sp.get("status")?.toUpperCase();
  if (status && (ORDER_STATUSES as readonly string[]).includes(status)) where.status = status as Prisma.OrderWhereInput["status"];
  if (sp.get("reference")) where.externalRef = sp.get("reference")!;
  const since = sp.get("updatedSince");
  if (since && !isNaN(Date.parse(since))) where.updatedAt = { gte: new Date(since) };

  const [orders, total] = await Promise.all([
    prisma.order.findMany({ where, include: INCLUDE, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.order.count({ where }),
  ]);
  const base = baseUrlFrom(req);
  return NextResponse.json({ orders: orders.map((o) => publicOrder(o, base)), total, page, pages: Math.ceil(total / limit) });
}
