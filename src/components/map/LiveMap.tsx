"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";

export type MarkerKind = "stop" | "depot" | "van" | "home" | "done" | "failed";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind?: MarkerKind;
  /** Short text inside the pin, e.g. the stop number */
  label?: string;
  /** Pin colour (any CSS colour) */
  color?: string;
  /** Plain text shown on hover/tap. Rendered as text, never HTML. */
  title?: string;
  subtitle?: string;
}

export interface MapLine {
  id: string;
  points: [number, number][];
  color?: string;
  dashed?: boolean;
}

interface Props {
  markers: MapMarker[];
  lines?: MapLine[];
  className?: string;
  /** Change this to re-fit the view (e.g. when the set of stops changes). Polling updates keep the view. */
  fitKey?: string;
  onMarkerClick?: (id: string) => void;
  /** Disable scroll-wheel zoom, nice for maps inside a scrolling page */
  scrollZoom?: boolean;
  maxZoom?: number;
}

const UK_CENTRE: [number, number] = [51.78, -0.95];

/**
 * Map background. Defaults to OpenStreetMap (free, no key — fine for normal use).
 * When traffic grows, switch to a keyed provider (e.g. MapTiler or Stadia) by setting
 * NEXT_PUBLIC_MAP_TILE_URL and NEXT_PUBLIC_MAP_ATTRIBUTION in .env.
 */
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function pinHtml(m: MapMarker): string {
  const color = m.color || "#4f46e5";
  const label = (m.label || "").replace(/[^\w\d+-]/g, "").slice(0, 3);
  switch (m.kind) {
    case "depot":
      return `<div class="fd-pin fd-depot"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="white" stroke-width="2"><path d="M3 10l9-6 9 6v10a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1V10z"/></svg></div>`;
    case "van":
      return `<div class="fd-van"><span class="fd-van-ring"></span><div class="fd-van-body"><svg viewBox="0 0 24 24" width="16" height="16" fill="white"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg></div></div>`;
    case "home":
      return `<div class="fd-pin fd-home" style="background:${color}"><svg viewBox="0 0 24 24" width="15" height="15" fill="white"><path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z"/></svg></div>`;
    default:
      return `<div class="fd-pin" style="background:${color}">${label}</div>`;
  }
}

export default function LiveMap({ markers, lines = [], className = "", fitKey, onMarkerClick, scrollZoom = true, maxZoom = 15 }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const lastFit = useRef<string | undefined>(undefined);
  const clickRef = useRef(onMarkerClick);
  const [ready, setReady] = useState(false);
  clickRef.current = onMarkerClick;

  // Create the map once (Leaflet needs the browser, so it is loaded here, not at import time)
  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((mod) => {
      const L = (mod as unknown as { default?: typeof Leaflet }).default || (mod as unknown as typeof Leaflet);
      if (cancelled || !el.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(el.current, {
        center: UK_CENTRE,
        zoom: 10,
        zoomControl: false,
        scrollWheelZoom: scrollZoom,
        attributionControl: true,
      });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw markers and lines whenever they change
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;

    layer.clearLayers();

    for (const line of lines) {
      if (line.points.length < 2) continue;
      L.polyline(line.points, {
        color: line.color || "#4f46e5",
        weight: 4,
        opacity: 0.85,
        dashArray: line.dashed ? "6 8" : undefined,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(layer);
    }

    for (const m of markers) {
      const size = m.kind === "van" ? 44 : m.kind === "depot" ? 34 : 30;
      const icon = L.divIcon({
        className: "fd-marker",
        html: pinHtml(m),
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });
      const marker = L.marker([m.lat, m.lng], {
        icon,
        zIndexOffset: m.kind === "van" ? 1000 : m.kind === "depot" ? 500 : 0,
        keyboard: false,
      }).addTo(layer);

      if (m.title) {
        // Build the tooltip from text nodes so customer names can never inject HTML
        const box = document.createElement("div");
        const t = document.createElement("div");
        t.style.fontWeight = "600";
        t.textContent = m.title;
        box.appendChild(t);
        if (m.subtitle) {
          const s = document.createElement("div");
          s.style.color = "#64748b";
          s.style.fontSize = "11px";
          s.textContent = m.subtitle;
          box.appendChild(s);
        }
        marker.bindTooltip(box, { direction: "top", offset: [0, -size / 2], opacity: 1 });
      }
      if (clickRef.current) marker.on("click", () => clickRef.current?.(m.id));
    }

    const key = fitKey ?? markers.map((m) => m.id).join(",");
    if (lastFit.current !== key && markers.length > 0) {
      lastFit.current = key;
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
      if (markers.length === 1) map.setView(bounds.getCenter(), Math.min(13, maxZoom));
      else map.fitBounds(bounds, { padding: [40, 40], maxZoom });
    }
  }, [ready, markers, lines, fitKey, maxZoom]);

  // Leaflet needs a nudge when its container changes size (modals, tabs)
  useEffect(() => {
    if (!ready || !el.current || !mapRef.current) return;
    const ro = new ResizeObserver(() => mapRef.current?.invalidateSize());
    ro.observe(el.current);
    return () => ro.disconnect();
  }, [ready]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div ref={el} className="absolute inset-0 z-0" />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-400 text-sm">
          Loading map…
        </div>
      )}
    </div>
  );
}
