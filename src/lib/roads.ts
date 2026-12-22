import type { LatLng } from "@/lib/route-math";

/**
 * Real road routing (the line follows the roads, distance/time come from the road network).
 * Uses OpenRouteService when ORS_API_KEY is set, otherwise the free OSRM server (OSRM_URL to self-host).
 * Every function fails soft and returns null, so callers fall back to straight-line estimates.
 */

const OSRM_URL = (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/$/, "");
const ORS_KEY = process.env.ORS_API_KEY || "";
/** Vans are slower than the car times routing engines give. */
const VAN_FACTOR = 1.12;

export interface RoadRoute {
  /** [lat, lng] points along the roads */
  path: [number, number][];
  distanceKm: number;
  minutes: number;
  legs: { km: number; minutes: number }[];
}

const routeCache = new Map<string, { at: number; value: RoadRoute | null }>();
const tableCache = new Map<string, { at: number; value: number[][] | null }>();
const TTL = 6 * 60 * 60 * 1000;

function key(points: LatLng[]) {
  return points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";");
}

async function getJson(url: string, init: RequestInit = {}, ms = 9000): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store", headers: { "User-Agent": "JOCourier/1.0", ...(init.headers || {}) } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Ramer–Douglas–Peucker: fewer points, same shape (keeps responses small). */
function simplify(points: [number, number][], tolerance = 0.00008): [number, number][] {
  if (points.length <= 2) return points;
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    let maxD = 0;
    let index = 0;
    const [ax, ay] = points[first];
    const [bx, by] = points[last];
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i];
      let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + t * dx - px;
      const cy = ay + t * dy - py;
      const d = cx * cx + cy * cy;
      if (d > maxD) {
        maxD = d;
        index = i;
      }
    }
    if (maxD > sqTol) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Road route through the points in order (2–60 points). */
export async function roadRoute(points: LatLng[]): Promise<RoadRoute | null> {
  const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).slice(0, 60);
  if (pts.length < 2) return null;
  const k = key(pts);
  const hit = routeCache.get(k);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  let value: RoadRoute | null = null;
  if (ORS_KEY) {
    const data = (await getJson("https://api.openrouteservice.org/v2/directions/driving-car/geojson", {
      method: "POST",
      headers: { Authorization: ORS_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ coordinates: pts.map((p) => [p.lng, p.lat]) }),
    })) as {
      features?: { geometry: { coordinates: [number, number][] }; properties: { summary: { distance: number; duration: number }; segments: { distance: number; duration: number }[] } }[];
    } | null;
    const f = data?.features?.[0];
    if (f) {
      value = {
        path: simplify(f.geometry.coordinates.map(([lng, lat]) => [lat, lng])),
        distanceKm: f.properties.summary.distance / 1000,
        minutes: f.properties.summary.duration / 60,
        legs: f.properties.segments.map((s) => ({ km: s.distance / 1000, minutes: s.duration / 60 })),
      };
    }
  }
  if (!value) {
    const coords = pts.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const data = (await getJson(`${OSRM_URL}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`)) as {
      code?: string;
      routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] }; legs: { distance: number; duration: number }[] }[];
    } | null;
    const r = data?.code === "Ok" ? data.routes?.[0] : undefined;
    if (r) {
      value = {
        path: simplify(r.geometry.coordinates.map(([lng, lat]) => [lat, lng])),
        distanceKm: r.distance / 1000,
        minutes: (r.duration / 60) * VAN_FACTOR,
        legs: r.legs.map((l) => ({ km: l.distance / 1000, minutes: (l.duration / 60) * VAN_FACTOR })),
      };
    }
  }

  routeCache.set(k, { at: Date.now(), value });
  if (routeCache.size > 500) routeCache.delete(routeCache.keys().next().value as string);
  return value;
}

/**
 * Driving times (minutes) between every pair of points, for the optimiser.
 * Returns null if the routing service can't be reached.
 */
export async function roadDurations(points: LatLng[]): Promise<number[][] | null> {
  if (points.length < 2 || points.length > 80) return null;
  const k = key(points);
  const hit = tableCache.get(k);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  let value: number[][] | null = null;
  if (ORS_KEY) {
    const data = (await getJson("https://api.openrouteservice.org/v2/matrix/driving-car", {
      method: "POST",
      headers: { Authorization: ORS_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ locations: points.map((p) => [p.lng, p.lat]), metrics: ["duration"] }),
    })) as { durations?: (number | null)[][] } | null;
    if (data?.durations) value = data.durations.map((row) => row.map((v) => (v == null ? Infinity : v / 60)));
  }
  if (!value) {
    const coords = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const data = (await getJson(`${OSRM_URL}/table/v1/driving/${coords}?annotations=duration`)) as { code?: string; durations?: (number | null)[][] } | null;
    if (data?.code === "Ok" && data.durations) value = data.durations.map((row) => row.map((v) => (v == null ? Infinity : v / 60)));
  }

  tableCache.set(k, { at: Date.now(), value });
  if (tableCache.size > 200) tableCache.delete(tableCache.keys().next().value as string);
  return value;
}
