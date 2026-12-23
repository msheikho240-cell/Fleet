/**
 * Pure route maths — safe to use on the server and in the browser.
 * Distances are straight-line (haversine) multiplied by a road factor,
 * which is a good-enough estimate for planning UK van routes without a paid routing API.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeoStop extends LatLng {
  id: string;
  /** Extra minutes on site (fitting, assembly …) on top of the base stop time. */
  extraMinutes?: number;
}

export const ROAD_FACTOR = 1.3; // roads are ~30% longer than a straight line
export const AVG_SPEED_KMH = 42; // mixed town / A-road average for a loaded van
export const BASE_STOP_MINUTES = 8; // park, unload, hand over

/** Minutes a service usually adds on site. Anything unknown gets 15. */
const SERVICE_MINUTES: Record<string, number> = {
  "assembly / fitting": 30,
  fitting: 30,
  assembly: 30,
  "removal of old item": 10,
  unpacking: 10,
  "room of choice delivery": 5,
};

export function serviceMinutes(services: { name: string }[] | undefined | null): number {
  if (!services) return 0;
  return services.reduce((sum, s) => sum + (SERVICE_MINUTES[s.name.trim().toLowerCase()] ?? 15), 0);
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function roadKm(a: LatLng, b: LatLng): number {
  return haversineKm(a, b) * ROAD_FACTOR;
}

export function driveMinutes(km: number): number {
  return (km / AVG_SPEED_KMH) * 60;
}

function toRad(d: number) {
  return (d * Math.PI) / 180;
}

/**
 * Order stops for the shortest drive starting at the depot.
 * Nearest-neighbour to get a decent first answer, then 2-opt to remove crossings.
 * `matrix` (optional) holds real driving minutes: row/column 0 is the depot, i+1 is stops[i].
 * Without it, straight-line distance is used. Returns stop ids in visiting order.
 */
export function optimiseStops(depot: LatLng, stops: GeoStop[], returnToDepot = false, matrix?: number[][] | null): string[] {
  if (stops.length <= 1) return stops.map((s) => s.id);

  const n = stops.length + 1; // 0 = depot
  const pts: LatLng[] = [depot, ...stops];
  const useMatrix = !!matrix && matrix.length === n && matrix.every((r) => r.length === n);
  const cost = (a: number, b: number): number => (useMatrix ? matrix![a][b] : haversineKm(pts[a], pts[b]));

  // Nearest neighbour from the depot
  const left = new Set<number>(stops.map((_, i) => i + 1));
  const tour: number[] = [0];
  let current = 0;
  while (left.size) {
    let best = -1;
    let bestD = Infinity;
    for (const j of Array.from(left)) {
      const d = cost(current, j);
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    if (best === -1) best = left.values().next().value as number;
    tour.push(best);
    left.delete(best);
    current = best;
  }
  if (returnToDepot) tour.push(0);

  // 2-opt (segment reversal). With a driving-time matrix A→B and B→A can differ, so compare whole path cost.
  const pathCost = (t: number[]) => {
    let c = 0;
    for (let i = 1; i < t.length; i++) c += cost(t[i - 1], t[i]);
    return c;
  };
  const last = returnToDepot ? tour.length - 2 : tour.length - 1;
  let bestCost = pathCost(tour);
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 100) {
    improved = false;
    for (let i = 1; i < last; i++) {
      for (let k = i + 1; k <= last; k++) {
        const candidate = [...tour.slice(0, i), ...tour.slice(i, k + 1).reverse(), ...tour.slice(k + 1)];
        const c = pathCost(candidate);
        if (c + 1e-9 < bestCost) {
          tour.splice(0, tour.length, ...candidate);
          bestCost = c;
          improved = true;
        }
      }
    }
  }

  const body = returnToDepot ? tour.slice(1, -1) : tour.slice(1);
  return body.map((idx) => stops[idx - 1].id);
}

export interface RouteLeg {
  id: string;
  km: number;
  driveMinutes: number;
  /** Minutes after leaving the depot that the driver should arrive here. */
  arriveAfterMinutes: number;
}

export interface RouteStats {
  distanceKm: number;
  driveMinutes: number;
  stopMinutes: number;
  totalMinutes: number;
  legs: RouteLeg[];
  located: number;
}

/** Distance and time for stops in the given order (stops without coordinates are skipped). */
export function routeStats(depot: LatLng | null, ordered: (GeoStop | null)[]): RouteStats {
  const legs: RouteLeg[] = [];
  let prev: LatLng | null = depot;
  let distanceKm = 0;
  let drive = 0;
  let stopMins = 0;
  let clock = 0;
  let located = 0;
  for (const s of ordered) {
    if (!s) continue;
    located++;
    const km = prev ? roadKm(prev, s) : 0;
    const mins = driveMinutes(km);
    distanceKm += km;
    drive += mins;
    clock += mins;
    legs.push({ id: s.id, km, driveMinutes: mins, arriveAfterMinutes: clock });
    const onSite = BASE_STOP_MINUTES + (s.extraMinutes || 0);
    stopMins += onSite;
    clock += onSite;
    prev = s;
  }
  return {
    distanceKm,
    driveMinutes: drive,
    stopMinutes: stopMins,
    totalMinutes: drive + stopMins,
    legs,
    located,
  };
}

export function formatDuration(mins: number): string {
  const m = Math.round(mins);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function kmToMiles(km: number): number {
  return km * 0.621371;
}
