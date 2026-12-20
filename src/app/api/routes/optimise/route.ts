import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { authorize } from "@/lib/auth";
import { ensureOrderCoordinates } from "@/lib/geo";
import { getCompanyDepot } from "@/lib/company";
import { roadDurations, roadRoute } from "@/lib/roads";
import { optimiseStops, routeStats, serviceMinutes, type GeoStop } from "@/lib/route-math";
import { z } from "zod";

const schema = z.object({
  orderIds: z.array(z.string()).min(1).max(150),
  /** false = just locate the stops and return stats for the given order */
  optimise: z.boolean().default(true),
  returnToDepot: z.boolean().default(false),
});

/**
 * POST /api/routes/optimise
 * Finds coordinates for the stops (from their postcodes) and the shortest order starting at the depot.
 */
export async function POST(req: NextRequest) {
  const auth = await authorize(req, "ADMIN");
  if (auth instanceof Response) return auth;
  const { companyId } = auth;

  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const owned = await prisma.order.findMany({ where: { id: { in: body.orderIds }, companyId }, select: { id: true } });
  const ownedIds = new Set(owned.map((o) => o.id));
  body.orderIds = body.orderIds.filter((id) => ownedIds.has(id));

  await ensureOrderCoordinates(body.orderIds);
  const [orders, { depot, postcode }] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: body.orderIds }, companyId },
      select: { id: true, latitude: true, longitude: true, services: { select: { name: true } } },
    }),
    getCompanyDepot(companyId),
  ]);

  const byId = new Map(orders.map((o) => [o.id, o]));
  const stops: GeoStop[] = [];
  const missing: string[] = [];
  for (const id of body.orderIds) {
    const o = byId.get(id);
    if (o && o.latitude != null && o.longitude != null) {
      stops.push({ id, lat: o.latitude, lng: o.longitude, extraMinutes: serviceMinutes(o.services) });
    } else {
      missing.push(id);
    }
  }

  const stopById = new Map(stops.map((s) => [s.id, s]));
  const before = routeStats(depot, stops);

  let order = body.orderIds;
  let usedRoads = false;
  if (body.optimise && depot && stops.length > 1) {
    // Real driving times between every stop when the routing service answers, straight lines otherwise
    const matrix = await roadDurations([depot, ...stops]);
    usedRoads = !!matrix;
    // Located stops in the best order; stops we couldn't find stay at the end
    order = [...optimiseStops(depot, stops, body.returnToDepot, matrix), ...missing];
  }
  const after = routeStats(depot, order.map((id) => stopById.get(id) || null));

  // Distance/time along the actual roads for the final order
  const located = order.map((id) => stopById.get(id)).filter((s): s is GeoStop => !!s);
  const road = depot && located.length ? await roadRoute([depot, ...located]) : null;
  const roadBefore =
    body.optimise && depot && stops.length > 1 && road ? await roadRoute([depot, ...body.orderIds.map((id) => stopById.get(id)).filter((s): s is GeoStop => !!s)]) : null;

  return NextResponse.json({
    depot,
    depotPostcode: postcode,
    stops,
    order,
    missing,
    usedRoads,
    before: roadBefore ? { distanceKm: roadBefore.distanceKm, totalMinutes: roadBefore.minutes } : { distanceKm: before.distanceKm, totalMinutes: before.totalMinutes },
    after,
    road: road ? { distanceKm: road.distanceKm, minutes: road.minutes, legs: road.legs } : null,
  });
}
