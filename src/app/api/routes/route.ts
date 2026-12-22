import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { dayRange, parseLocalDate } from "@/lib/dates";
import { backfillCompanyCoordinates, ensureOrderCoordinates } from "@/lib/geo";
import { routeStats, serviceMinutes } from "@/lib/route-math";
import { logEvents } from "@/lib/events";
import { ROUTE_ORDER_SELECT } from "@/lib/routes";
import { checkActive, getCompanyDepot } from "@/lib/company";
import { roadRoute } from "@/lib/roads";
import { z } from "zod";

export async function GET(req: NextRequest) {
  const auth = await authorize(req, "DRIVER");
  if (auth instanceof Response) return auth;
  const { session, companyId, isAdmin } = auth;

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");

  const where: Prisma.RouteWhereInput = { companyId };
  if (date) {
    const { start, end } = dayRange(date);
    where.date = { gte: start, lte: end };
  }
  if (!isAdmin) {
    where.driverId = session.userId;
  }

  // Older orders may not have map coordinates yet
  await backfillCompanyCoordinates(companyId);

  const [routes, { depot, postcode }] = await Promise.all([
    prisma.route.findMany({
      where,
      include: {
        driver: { select: { id: true, name: true, lastLat: true, lastLng: true, lastLocationAt: true } },
        vehicle: { select: { registration: true, make: true, model: true } },
        orders: { select: ROUTE_ORDER_SELECT, orderBy: { deliverySequence: "asc" } },
      },
      orderBy: { date: "desc" },
      take: 200,
    }),
    getCompanyDepot(companyId),
  ]);

  return NextResponse.json({ routes, depot, depotPostcode: postcode });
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
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  try {
    const body = await req.json();
    const data = createRouteSchema.parse(body);

    const blocked = await checkActive(companyId);
    if (blocked) return blocked;

    const sequence =
      data.orderSequence && data.orderSequence.length > 0
        ? [...data.orderSequence].sort((a, b) => a.deliverySequence - b.deliverySequence)
        : (data.orderIds || []).map((id, index) => ({ id, deliverySequence: index + 1 }));

    if (sequence.length === 0) {
      return NextResponse.json({ error: "Pick at least one order" }, { status: 400 });
    }

    const [driver, vehicle] = await Promise.all([
      prisma.user.findFirst({ where: { id: data.driverId, role: "DRIVER", companyId, active: true } }),
      data.vehicleId ? prisma.vehicle.findFirst({ where: { id: data.vehicleId, companyId } }) : Promise.resolve(null),
    ]);
    if (!driver) return NextResponse.json({ error: "Driver not found" }, { status: 400 });
    if (data.vehicleId && !vehicle) return NextResponse.json({ error: "Vehicle not found" }, { status: 400 });

    // Every stop must belong to this company
    const ids = sequence.map((s) => s.id);
    const owned = await prisma.order.count({ where: { id: { in: ids }, companyId } });
    if (owned !== ids.length) return NextResponse.json({ error: "Some orders were not found" }, { status: 400 });

    // Make sure every stop has coordinates, then work out the planned distance/time
    await ensureOrderCoordinates(ids);
    const [orders, { depot }] = await Promise.all([
      prisma.order.findMany({
        where: { id: { in: ids }, companyId },
        select: { id: true, latitude: true, longitude: true, services: { select: { name: true } } },
      }),
      getCompanyDepot(companyId),
    ]);
    const byId = new Map(orders.map((o) => [o.id, o]));
    const stats = routeStats(
      depot,
      sequence.map((s) => {
        const o = byId.get(s.id);
        if (!o || o.latitude == null || o.longitude == null) return null;
        return { id: o.id, lat: o.latitude, lng: o.longitude, extraMinutes: serviceMinutes(o.services) };
      })
    );

    // Prefer real road distance/time; on-site minutes come from the straight-line stats
    const orderedPts = sequence
      .map((s) => byId.get(s.id))
      .filter((o): o is NonNullable<typeof o> => !!o && o.latitude != null && o.longitude != null)
      .map((o) => ({ lat: o.latitude!, lng: o.longitude! }));
    const road = depot && orderedPts.length ? await roadRoute([depot, ...orderedPts]) : null;
    const distanceKm = road ? road.distanceKm : stats.located ? stats.distanceKm : null;
    const totalMinutes = road ? road.minutes + stats.stopMinutes : stats.located ? stats.totalMinutes : null;

    const route = await prisma.$transaction(async (tx) => {
      const r = await tx.route.create({
        data: {
          name: data.name,
          date: parseLocalDate(data.date),
          companyId,
          driverId: driver.id,
          vehicleId: vehicle?.id,
          distanceKm: distanceKm != null ? Math.round(distanceKm * 10) / 10 : null,
          estimatedMinutes: totalMinutes != null ? Math.round(totalMinutes) : null,
        },
      });
      for (const item of sequence) {
        await tx.order.update({
          where: { id: item.id },
          data: {
            routeId: r.id,
            driverId: driver.id,
            status: "ASSIGNED",
            deliverySequence: item.deliverySequence,
            // keep failureReason: on a second attempt the driver sees what went wrong last time
            scheduledFor: null,
            outForDeliveryAt: null,
          },
        });
      }
      return r;
    });

    await logEvents(ids, "ASSIGNED", `Booked onto a delivery route with ${driver.name.split(" ")[0]}`);

    return NextResponse.json({ route }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input", details: err.errors }, { status: 400 });
    }
    console.error("Create route error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
