"use client";

import { useEffect, useRef, useState } from "react";

export interface RoadInfo {
  path: [number, number][];
  distanceKm: number;
  minutes: number;
  legs: { km: number; minutes: number }[];
}

const cache = new Map<string, RoadInfo | null>();
const inflight = new Map<string, Promise<RoadInfo | null>>();

function keyOf(points: [number, number][]) {
  return points.map(([a, b]) => `${a.toFixed(4)},${b.toFixed(4)}`).join(";");
}

/** Road route through the points (cached; null if routing is unavailable). */
export function fetchRoad(points: [number, number][]): Promise<RoadInfo | null> {
  const k = keyOf(points);
  if (cache.has(k)) return Promise.resolve(cache.get(k) ?? null);
  if (inflight.has(k)) return inflight.get(k)!;
  const p = fetch("/api/routes/road", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ points: points.slice(0, 60) }),
  })
    .then((r) => (r.ok ? r.json() : { road: null }))
    .then((d: { road: RoadInfo | null }) => {
      cache.set(k, d.road);
      return d.road;
    })
    .catch(() => null)
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

/**
 * The road route through these points (debounced, cached).
 * Returns null while loading or if routing is unavailable — draw the straight line then.
 */
export function useRoadPath(points: [number, number][], enabled = true): RoadInfo | null {
  const k = keyOf(points);
  const [info, setInfo] = useState<RoadInfo | null>(() => cache.get(k) ?? null);
  const latest = useRef(k);

  useEffect(() => {
    latest.current = k;
    if (!enabled || points.length < 2) {
      setInfo(null);
      return;
    }
    if (cache.has(k)) {
      setInfo(cache.get(k) ?? null);
      return;
    }
    setInfo(null);
    const t = setTimeout(() => {
      fetchRoad(points).then((r) => {
        if (latest.current === k) setInfo(r);
      });
    }, 400);
    return () => clearTimeout(t);
    // points is represented by k
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, enabled]);

  return info;
}

/** Road paths for several lines at once (e.g. every route on the live map), keyed by id. */
export function useRoadPaths(lines: { id: string; points: [number, number][] }[]): Record<string, [number, number][]> {
  const sig = lines.map((l) => `${l.id}:${keyOf(l.points)}`).join("|");
  const [paths, setPaths] = useState<Record<string, [number, number][]>>({});

  useEffect(() => {
    let cancelled = false;
    Promise.all(lines.filter((l) => l.points.length >= 2).map((l) => fetchRoad(l.points).then((r) => [l.id, r?.path] as const))).then(
      (rows) => {
        if (cancelled) return;
        const next: Record<string, [number, number][]> = {};
        for (const [id, path] of rows) if (path) next[id] = path;
        setPaths(next);
      }
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return paths;
}
