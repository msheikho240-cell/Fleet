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
  /** Draw a darker outline under the line (road-map style). Default true for solid lines. */
  casing?: boolean;
  /** Fainter line, e.g. the part of the route already driven */
  muted?: boolean;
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
  const color = (m.color || "#0b7a5c").replace(/[^#\w(),.% ]/g, "");
  const label = (m.label || "").replace(/[^\w\d+-]/g, "").slice(0, 3);
  switch (m.kind) {
    case "depot":
      return `<div class="fd-depot"><span>D</span></div>`;
    case "van":
      return `<div class="fd-van"><span class="fd-van-ring"></span><div class="fd-van-body"><svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M2 6.5A1.5 1.5 0 013.5 5h10A1.5 1.5 0 0115 6.5V8h3.2a1.5 1.5 0 011.2.6l2.3 3.1c.2.3.3.6.3.9V16a1 1 0 01-1 1h-1.2a2.8 2.8 0 01-5.6 0H9.8a2.8 2.8 0 01-5.6 0H3a1 1 0 01-1-1V6.5zM15 10v2.5h4.6L17.8 10H15z"/></svg></div></div>`;
    case "home":
      return `<div class="fd-drop" style="--pin:${color}"><svg viewBox="0 0 24 24" width="16" height="16" fill="white"><path d="M12 3.2l8.5 7.4a.8.8 0 01-.5 1.4H19v7.2a.8.8 0 01-.8.8H14.5v-5h-5v5H5.8a.8.8 0 01-.8-.8V12h-1a.8.8 0 01-.5-1.4L12 3.2z"/></svg></div>`;
    default:
      return `<div class="fd-pin" style="--pin:${color}">${label}</div>`;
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
      const color = line.color || "#0b7a5c";
      // Road-map style: a dark casing under a bright line
      if (!line.dashed && line.casing !== false && !line.muted) {
        L.polyline(line.points, { color: "#0e1b2a", weight: 9, opacity: 0.22, lineCap: "round", lineJoin: "round", interactive: false }).addTo(layer);
        L.polyline(line.points, { color: "#ffffff", weight: 7, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false }).addTo(layer);
      }
      L.polyline(line.points, {
        color: line.muted ? "#94a3b8" : color,
        weight: line.dashed ? 3.5 : line.muted ? 4 : 5,
        opacity: line.muted ? 0.7 : 0.95,
        dashArray: line.dashed ? "2 9" : undefined,
        lineCap: "round",
        lineJoin: "round",
        interactive: false,
      }).addTo(layer);
    }

    for (const m of markers) {
      const size = m.kind === "van" ? 46 : m.kind === "depot" ? 30 : m.kind === "home" ? 34 : 28;
      const icon = L.divIcon({
        className: "fd-marker",
        html: pinHtml(m),
        iconSize: [size, size],
        // The home pin is a teardrop: its tip sits on the address
        iconAnchor: m.kind === "home" ? [size / 2, size] : [size / 2, size / 2],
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
        marker.bindTooltip(box, { direction: "top", offset: [0, m.kind === "home" ? -size : -size / 2], opacity: 1 });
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
