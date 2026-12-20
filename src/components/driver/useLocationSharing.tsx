"use client";

import { useEffect, useRef, useState } from "react";
import { haversineKm } from "@/lib/route-math";

export type ShareState = "starting" | "on" | "denied" | "unavailable" | "off";

/**
 * While the driver app is open, send the van's position to the office every ~30s
 * (or sooner after moving 150 m). Customers see "X stops away" and the van on the map.
 */
export function useLocationSharing(enabled: boolean) {
  const [state, setState] = useState<ShareState>(enabled ? "starting" : "off");
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const last = useRef<{ lat: number; lng: number; t: number } | null>(null);

  useEffect(() => {
    if (!enabled) {
      setState("off");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("unavailable");
      return;
    }
    setState("starting");
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPosition(p);
        setState("on");
        const prev = last.current;
        const now = Date.now();
        const moved = prev ? haversineKm(prev, p) * 1000 : Infinity;
        if (!prev || now - prev.t > 30000 || moved > 150) {
          last.current = { ...p, t: now };
          fetch("/api/me/location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(p),
            keepalive: true,
          }).catch(() => {});
        }
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  return { state, position };
}

export function LocationChip({ state }: { state: ShareState }) {
  const map: Record<ShareState, { text: string; cls: string }> = {
    on: { text: "Sharing location", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    starting: { text: "Finding GPS…", cls: "bg-slate-50 text-slate-600 border-slate-200" },
    denied: { text: "Location blocked — allow it in browser settings", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    unavailable: { text: "GPS unavailable", cls: "bg-slate-50 text-slate-500 border-slate-200" },
    off: { text: "Location off", cls: "bg-slate-50 text-slate-500 border-slate-200" },
  };
  const s = map[state];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${s.cls}`}>
      <span className={`w-2 h-2 rounded-full ${state === "on" ? "bg-emerald-500 animate-pulse" : "bg-current opacity-40"}`} />
      {s.text}
    </span>
  );
}
