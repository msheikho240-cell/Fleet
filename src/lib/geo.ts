import prisma from "@/lib/db";
import type { LatLng } from "@/lib/route-math";

/**
 * Geocoding for UK postcodes using postcodes.io (free, no API key).
 * Every call fails soft: if the service is unreachable we simply return fewer results.
 */

export const DEPOT_POSTCODE = process.env.DEPOT_POSTCODE || "HP18 9QQ";

export function normalisePostcode(pc: string): string {
  const clean = pc.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length < 5) return clean;
  return `${clean.slice(0, -3)} ${clean.slice(-3)}`;
}

const cache = new Map<string, LatLng | null>();

async function fetchWithTimeout(url: string, init: RequestInit, ms = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(t);
  }
}

/** Look up many postcodes at once (batches of 100). Keys in the result are normalised postcodes. */
export async function geocodePostcodes(postcodes: string[]): Promise<Map<string, LatLng>> {
  const out = new Map<string, LatLng>();
  const wanted = Array.from(new Set(postcodes.map(normalisePostcode).filter(Boolean)));
  const toFetch: string[] = [];

  for (const pc of wanted) {
    if (cache.has(pc)) {
      const hit = cache.get(pc);
      if (hit) out.set(pc, hit);
    } else {
      toFetch.push(pc);
    }
  }

  for (let i = 0; i < toFetch.length; i += 100) {
    const batch = toFetch.slice(i, i + 100);
    try {
      const res = await fetchWithTimeout("https://api.postcodes.io/postcodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postcodes: batch }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        result?: { query: string; result: { latitude: number; longitude: number } | null }[];
      };
      for (const row of data.result || []) {
        const key = normalisePostcode(row.query);
        if (row.result && typeof row.result.latitude === "number") {
          const ll = { lat: row.result.latitude, lng: row.result.longitude };
          cache.set(key, ll);
          out.set(key, ll);
        } else {
          cache.set(key, null); // unknown postcode: falls back to its outward code below
        }
      }
    } catch (err) {
      console.warn("Postcode lookup failed:", err instanceof Error ? err.message : err);
    }
  }

  // Fallback for any that failed: outcode centroid
  const missing = wanted.filter((pc) => !out.has(pc) && cache.get(pc) === null);
  for (const pc of missing) {
    const outcode = pc.split(" ")[0];
    const ll = await geocodeOutcode(outcode);
    if (ll) out.set(pc, ll);
  }

  return out;
}

const outcodeCache = new Map<string, LatLng | null>();

async function geocodeOutcode(outcode: string): Promise<LatLng | null> {
  if (outcodeCache.has(outcode)) return outcodeCache.get(outcode) || null;
  try {
    const res = await fetchWithTimeout(`https://api.postcodes.io/outcodes/${encodeURIComponent(outcode)}`, {});
    if (!res.ok) {
      outcodeCache.set(outcode, null);
      return null;
    }
    const data = (await res.json()) as { result?: { latitude: number; longitude: number } };
    const ll = data.result ? { lat: data.result.latitude, lng: data.result.longitude } : null;
    outcodeCache.set(outcode, ll);
    return ll;
  } catch {
    return null;
  }
}

export async function geocodePostcode(pc: string): Promise<LatLng | null> {
  const map = await geocodePostcodes([pc]);
  return map.get(normalisePostcode(pc)) || null;
}

let depotCache: LatLng | null = null;

export async function getDepot(): Promise<LatLng | null> {
  const envLat = parseFloat(process.env.DEPOT_LAT || "");
  const envLng = parseFloat(process.env.DEPOT_LNG || "");
  if (!isNaN(envLat) && !isNaN(envLng)) return { lat: envLat, lng: envLng };
  if (depotCache) return depotCache;
  depotCache = await geocodePostcode(DEPOT_POSTCODE);
  return depotCache;
}

/** Fill in latitude/longitude for any of these orders that don't have it yet. */
export async function ensureOrderCoordinates(orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  const missing = await prisma.order.findMany({
    where: { id: { in: orderIds }, OR: [{ latitude: null }, { longitude: null }] },
    select: { id: true, postcode: true },
  });
  if (missing.length === 0) return;
  const found = await geocodePostcodes(missing.map((o) => o.postcode));
  await Promise.all(
    missing.map((o) => {
      const ll = found.get(normalisePostcode(o.postcode));
      if (!ll) return null;
      return prisma.order.update({ where: { id: o.id }, data: { latitude: ll.lat, longitude: ll.lng } });
    })
  );
}

/**
 * Orders created before coordinates were saved (or whose lookup failed once) get located here.
 * Cheap when there is nothing to do: one small query. Up to 100 orders per call.
 */
export async function backfillCompanyCoordinates(companyId: string): Promise<void> {
  try {
    const missing = await prisma.order.findMany({
      where: { companyId, latitude: null, status: { notIn: ["DELIVERED", "FAILED", "CANCELLED"] } },
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    if (missing.length) await ensureOrderCoordinates(missing.map((o) => o.id));
  } catch (err) {
    console.warn("Coordinate backfill skipped:", err instanceof Error ? err.message : err);
  }
}
