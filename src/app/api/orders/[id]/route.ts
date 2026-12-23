import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { geocodePostcode, normalisePostcode } from "@/lib/geo";
import { addNote, logEvent } from "@/lib/events";
import { dayKeyOf } from "@/lib/due";
import { parseLocalDate } from "@/lib/dates";
import { duplicateMessage, findDuplicate } from "@/lib/duplicates";
import { collectAmount, formatDay, normaliseServiceName } from "@/lib/tracking";
import { z } from "zod";

type Ctx = { params: { id: string } };

// GET /api/orders/:id — full order with history (admin, or the driver it is assigned to)
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const order = await prisma.order.findFirst({
    where: { id: params.id, companyId },
    include: {
      driver: { select: { id: true, name: true, phone: true } },
      route: {
        select: {
          id: true,
          name: true,
          date: true,
          orders: {
            select: { id: true, deliverySequence: true, status: true },
            orderBy: { deliverySequence: "asc" },
          },
        },
      },
      services: { select: { id: true, name: true, price: true, notes: true } },
      events: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (!isAdmin && order.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your order" }, { status: 403 });
  }

  return NextResponse.json({ order });
}

const updateSchema = z.object({
  customerName: z.string().min(1).optional(),
  customerEmail: z.string().email().nullable().optional(),
  customerPhone: z.string().nullable().optional(),
  deliveryAddress: z.string().min(1).optional(),
  postcode: z.string().min(3).optional(),
  description: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  /** What the driver collects at the door; null/0 = already paid */
  sellingPrice: z.number().min(0).max(100000).nullable().optional(),
  externalRef: z.string().max(100).nullable().optional(),
  /** Replaces the order's services */
  services: z.array(z.object({ name: z.string().trim().min(1).max(60), price: z.number().min(0).default(0) })).max(20).optional(),
  /** Take the order off its route and put it back in the pending pool. */
  unassign: z.boolean().optional(),
  /** Bring a failed or cancelled order back for a new delivery. */
  reopen: z.boolean().optional(),
  /** The customer's delivery date, YYYY-MM-DD, or null for none. */
  scheduledFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

// PATCH /api/orders/:id — edit details or unassign (admin)
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  try {
    const body = updateSchema.parse(await req.json());
    const existing = await prisma.order.findFirst({ where: { id: params.id, companyId } });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });

    // services are saved separately below (they're their own table), never as an order column
    const { unassign, reopen, scheduledFor, services: rawServices, ...fields } = body;
    const services = rawServices?.map((s) => ({ ...s, name: normaliseServiceName(s.name) }));
    const data: Record<string, unknown> = { ...fields };
    if (scheduledFor !== undefined) data.scheduledFor = scheduledFor ? parseLocalDate(scheduledFor) : null;
    // Item price + service fees = what the driver collects
    if (fields.sellingPrice !== undefined || services) {
      const currentServices = services ?? (await prisma.orderService.findMany({ where: { orderId: existing.id }, select: { price: true } }));
      const price = fields.sellingPrice !== undefined ? fields.sellingPrice : existing.sellingPrice;
      const amount = collectAmount(price, currentServices);
      if ((amount ?? 0) !== (existing.amountToCollect ?? 0)) {
        if (existing.paymentCollectedAt) {
          return NextResponse.json({ error: "The driver already collected payment, so prices can't change" }, { status: 400 });
        }
        data.amountToCollect = amount;
      }
    }
    if (fields.externalRef !== undefined) {
      data.externalRef = fields.externalRef?.trim() || null;
      if (data.externalRef && data.externalRef !== existing.externalRef) {
        const dup = await findDuplicate(companyId, { externalRef: data.externalRef as string }, existing.id);
        if (dup?.kind === "ref") return NextResponse.json({ error: duplicateMessage(dup) }, { status: 409 });
      }
    }

    if (fields.postcode) {
      const pc = normalisePostcode(fields.postcode);
      data.postcode = pc;
      if (pc !== existing.postcode) {
        const ll = await geocodePostcode(pc);
        data.latitude = ll?.lat ?? null;
        data.longitude = ll?.lng ?? null;
      }
    }

    if (reopen && !["FAILED", "CANCELLED"].includes(existing.status)) {
      return NextResponse.json({ error: "Only failed or cancelled orders can be reopened" }, { status: 400 });
    }

    if (unassign || reopen) {
      data.routeId = null;
      data.driverId = null;
      data.deliverySequence = null;
      data.status = "PENDING";
      data.outForDeliveryAt = null;
    }
    if (reopen) data.cancelledAt = null;

    const order = await prisma.$transaction(async (tx) => {
      if (services) {
        await tx.orderService.deleteMany({ where: { orderId: params.id } });
        if (services.length) {
          await tx.orderService.createMany({ data: services.map((s) => ({ orderId: params.id, name: s.name, price: s.price })) });
        }
      }
      return tx.order.update({ where: { id: params.id }, data });
    });
    // Office-only history line when the delivery date moves
    const before = dayKeyOf(existing.scheduledFor);
    if (scheduledFor !== undefined && (scheduledFor || null) !== before) {
      await addNote(
        order.id,
        order.status,
        scheduledFor ? `Delivery date ${before ? `changed from ${formatDay(before)} ` : "set "}to ${formatDay(scheduledFor)}` : "Delivery date removed",
        auth.session.name
      );
    }
    if (reopen) await logEvent(order.id, "PENDING", "We're arranging a new delivery for you", auth.session.name);
    else if (unassign) await logEvent(order.id, "PENDING", "Removed from route", auth.session.name);

    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    console.error("Update order error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// DELETE /api/orders/:id (admin)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const { count } = await prisma.order.deleteMany({ where: { id: params.id, companyId: auth.companyId } });
  if (count === 0) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  return NextResponse.json({ success: true });
}
