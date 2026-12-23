import { isDone } from "@/lib/tracking";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { parseLocalDate } from "@/lib/dates";
import { planStats } from "@/lib/route-plan";
import { advanceRoute, completeRouteIfDone } from "@/lib/routes";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { getCompanyDepot } from "@/lib/company";
import { ROUTE_ORDER_SELECT } from "@/lib/routes";
import { logEvents } from "@/lib/events";

type Ctx = { params: { id: string } };

// GET /api/routes/:id — one route with its stops (admin, or the route's driver)
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const route = await prisma.route.findFirst({
    where: { id: params.id, companyId },
    include: {
      driver: { select: { id: true, name: true, phone: true } },
      vehicle: { select: { registration: true, make: true, model: true } },
      orders: { select: ROUTE_ORDER_SELECT, orderBy: { deliverySequence: "asc" } },
    },
  });
  if (!route) return NextResponse.json({ error: "Route not found" }, { status: 404 });
  if (!isAdmin && route.driverId !== session.userId) {
    return NextResponse.json({ error: "Not your route" }, { status: 403 });
  }

  const { depot, postcode } = await getCompanyDepot(companyId);
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, phone: true } });
  return NextResponse.json({ route, depot, depotPostcode: postcode, company });
}

// DELETE /api/routes/:id — cancel a route; undelivered stops go back to Pending (admin)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;

  const route = await prisma.route.findFirst({
    where: { id: params.id, companyId: auth.companyId },
    include: { orders: { select: { id: true, status: true } } },
  });
  if (!route) return NextResponse.json({ error: "Route not found" }, { status: 404 });

  const open = route.orders.filter((o) => !isDone(o.status)).map((o) => o.id);

  await prisma.$transaction([
    prisma.order.updateMany({
      where: { id: { in: open } },
      data: { status: "PENDING", routeId: null, driverId: null, deliverySequence: null, outForDeliveryAt: null },
    }),
    // Finished stops keep their history but are detached from the deleted route
    prisma.order.updateMany({ where: { routeId: route.id }, data: { routeId: null } }),
    prisma.route.delete({ where: { id: route.id } }),
  ]);

  await logEvents(open, "PENDING", "Route cancelled — waiting for a new slot");

  return NextResponse.json({ success: true, returnedToPending: open.length });
}

const editSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  driverId: z.string().optional(),
  vehicleId: z.string().nullable().optional(),
  /** The open (not finished) stops, in the order the driver should do them. Leaving one out takes it off the route. */
  stops: z.array(z.string()).max(150).optional(),
  /** Shortcuts: put these orders at the end / take these off */
  add: z.array(z.string()).max(150).optional(),
  remove: z.array(z.string()).max(150).optional(),
});

const PLANNABLE: OrderStatus[] = ["PENDING", "FAILED"];

/**
 * PATCH /api/routes/:id — change a planned route (admin):
 * rename, move day, change driver or van, add Pending orders, take orders off (back to Pending), reorder.
 * Finished stops (delivered, failed, cancelled) are never moved.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId, session } = auth;

  let body: z.infer<typeof editSchema>;
  try {
    body = editSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const route = await prisma.route.findFirst({
    where: { id: params.id, companyId },
    include: {
      driver: { select: { id: true, name: true } },
      orders: { select: { id: true, status: true, deliverySequence: true }, orderBy: { deliverySequence: "asc" } },
    },
  });
  if (!route) return NextResponse.json({ error: "Route not found" }, { status: 404 });

  const doneStops = route.orders.filter((o) => isDone(o.status));
  const openNow = route.orders.filter((o) => !isDone(o.status)).map((o) => o.id);

  // The open stops we want, in order
  let wanted: string[];
  if (body.stops) wanted = body.stops;
  else wanted = [...openNow.filter((id) => !body.remove?.includes(id)), ...(body.add || []).filter((id) => !openNow.includes(id))];
  wanted = Array.from(new Set(wanted));

  const toAdd = wanted.filter((id) => !openNow.includes(id));
  const toRemove = openNow.filter((id) => !wanted.includes(id));
  if (wanted.some((id) => doneStops.some((d) => d.id === id))) {
    return NextResponse.json({ error: "Finished stops can't be moved" }, { status: 400 });
  }

  // Orders being added must be waiting in Pending — one driver per order
  if (toAdd.length) {
    const adding = await prisma.order.findMany({
      where: { id: { in: toAdd }, companyId },
      select: { id: true, trackingNumber: true, status: true, driver: { select: { name: true } } },
    });
    if (adding.length !== toAdd.length) return NextResponse.json({ error: "Some orders were not found" }, { status: 400 });
    const taken = adding.find((o) => !PLANNABLE.includes(o.status));
    if (taken) {
      const why =
        taken.status === "DELIVERED" ? "is already delivered" : taken.status === "CANCELLED" ? "is cancelled" : `is already with ${taken.driver?.name || "another driver"}`;
      return NextResponse.json({ error: `${taken.trackingNumber} ${why}. Take it off that route first.` }, { status: 409 });
    }
  }

  // Driver / van
  let driver = route.driver;
  if (body.driverId && body.driverId !== route.driverId) {
    const d = await prisma.user.findFirst({ where: { id: body.driverId, companyId, role: "DRIVER", active: true }, select: { id: true, name: true } });
    if (!d) return NextResponse.json({ error: "Driver not found" }, { status: 400 });
    driver = d;
  }
  if (body.vehicleId) {
    const v = await prisma.vehicle.findFirst({ where: { id: body.vehicleId, companyId } });
    if (!v) return NextResponse.json({ error: "Vehicle not found" }, { status: 400 });
  }
  const driverChanged = driver.id !== route.driverId;

  // Nothing left at all: the route goes
  if (!wanted.length && !doneStops.length) {
    await prisma.$transaction([
      prisma.order.updateMany({
        where: { id: { in: toRemove } },
        data: { status: "PENDING", routeId: null, driverId: null, deliverySequence: null, outForDeliveryAt: null },
      }),
      prisma.route.delete({ where: { id: route.id } }),
    ]);
    await logEvents(toRemove, "PENDING", "Removed from route", session.name);
    return NextResponse.json({ deleted: true, removed: toRemove.length });
  }

  const newStatus: OrderStatus = route.startedAt ? "IN_TRANSIT" : "ASSIGNED";
  try {
    await prisma.$transaction(async (tx) => {
      if (toAdd.length) {
        const claimed = await tx.order.updateMany({
          where: { id: { in: toAdd }, companyId, status: { in: PLANNABLE } },
          data: { status: newStatus, routeId: route.id, driverId: driver.id, scheduledFor: null, outForDeliveryAt: null },
        });
        if (claimed.count !== toAdd.length) throw new Error("ORDERS_TAKEN");
      }
      if (toRemove.length) {
        await tx.order.updateMany({
          where: { id: { in: toRemove }, routeId: route.id },
          data: { status: "PENDING", routeId: null, driverId: null, deliverySequence: null, outForDeliveryAt: null },
        });
      }
      // Finished stops first (as they happened), then the open ones in the new order
      const sequence = [...doneStops.map((o) => o.id), ...wanted];
      for (let i = 0; i < sequence.length; i++) {
        await tx.order.update({ where: { id: sequence[i] }, data: { deliverySequence: i + 1 } });
      }
      if (driverChanged && wanted.length) {
        await tx.order.updateMany({ where: { id: { in: wanted } }, data: { driverId: driver.id } });
      }
      await tx.route.update({
        where: { id: route.id },
        data: {
          ...(body.name ? { name: body.name } : {}),
          ...(body.date ? { date: parseLocalDate(body.date) } : {}),
          ...(body.vehicleId !== undefined ? { vehicleId: body.vehicleId } : {}),
          driverId: driver.id,
          ...(wanted.length && route.completedAt ? { completedAt: null } : {}),
        },
      });
    });
  } catch (e) {
    if (e instanceof Error && e.message === "ORDERS_TAKEN") {
      return NextResponse.json({ error: "Some of these orders were just planned by someone else. Refresh and try again." }, { status: 409 });
    }
    throw e;
  }

  const first = driver.name.split(" ")[0];
  await logEvents(toAdd, "ASSIGNED", `Booked onto a delivery route with ${first}`, session.name);
  await logEvents(toRemove, "PENDING", "Removed from route", session.name);
  const kept = wanted.filter((id) => !toAdd.includes(id));
  if (driverChanged && kept.length) await logEvents(kept, "ASSIGNED", `Your delivery is now with ${first}`, session.name);

  // Fresh distance/time for the new order of stops
  const stats = await planStats(companyId, [...doneStops.map((o) => o.id), ...wanted]);
  await prisma.route.update({ where: { id: route.id }, data: stats });
  if (route.startedAt) await advanceRoute(route.id);
  else await completeRouteIfDone(route.id);

  return NextResponse.json({ ok: true, added: toAdd.length, removed: toRemove.length, driverChanged, ...stats });
}
