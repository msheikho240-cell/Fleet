import prisma from "@/lib/db";
import { getCompanyDepot } from "@/lib/company";
import { ensureOrderCoordinates } from "@/lib/geo";
import { roadRoute } from "@/lib/roads";
import { routeStats, serviceMinutes } from "@/lib/route-math";

/**
 * Planned distance and time for stops in this order, from the depot.
 * Road distance when the road service answers, straight-line estimate otherwise.
 */
export async function planStats(companyId: string, orderedIds: string[]): Promise<{ distanceKm: number | null; estimatedMinutes: number | null }> {
  if (!orderedIds.length) return { distanceKm: null, estimatedMinutes: null };
  await ensureOrderCoordinates(orderedIds);
  const [orders, { depot }] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: orderedIds }, companyId },
      select: { id: true, latitude: true, longitude: true, services: { select: { name: true } } },
    }),
    getCompanyDepot(companyId),
  ]);
  const byId = new Map(orders.map((o) => [o.id, o]));
  const stats = routeStats(
    depot,
    orderedIds.map((id) => {
      const o = byId.get(id);
      if (!o || o.latitude == null || o.longitude == null) return null;
      return { id: o.id, lat: o.latitude, lng: o.longitude, extraMinutes: serviceMinutes(o.services) };
    })
  );
  const pts = orderedIds
    .map((id) => byId.get(id))
    .filter((o): o is NonNullable<typeof o> => !!o && o.latitude != null && o.longitude != null)
    .map((o) => ({ lat: o.latitude!, lng: o.longitude! }));
  const road = depot && pts.length ? await roadRoute([depot, ...pts]) : null;
  const distanceKm = road ? road.distanceKm : stats.located ? stats.distanceKm : null;
  const minutes = road ? road.minutes + stats.stopMinutes : stats.located ? stats.totalMinutes : null;
  return {
    distanceKm: distanceKm != null ? Math.round(distanceKm * 10) / 10 : null,
    estimatedMinutes: minutes != null ? Math.round(minutes) : null,
  };
}
