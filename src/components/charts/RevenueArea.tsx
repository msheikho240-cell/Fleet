"use client";

import { useState } from "react";
import { niceAxis, useWidth } from "./useWidth";

const SERIES = "#0b7a5c"; // single series: the brand colour
const GRID = "#e7e7e7";
const AXIS = "#c2c2c2";

function label(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function money(v: number) {
  return v >= 1000 ? `£${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `£${Math.round(v)}`;
}

/** Revenue per day as a line + soft area, with a crosshair tooltip. */
export default function RevenueArea({ data }: { data: { date: string; revenue: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, width } = useWidth<HTMLDivElement>();
  const W = width;
  const H = 200;
  const pad = { l: 44, r: 10, t: 12, b: 24 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const { max, ticks } = niceAxis(Math.max(10, ...data.map((d) => d.revenue)), 3);
  const x = (i: number) => pad.l + (data.length <= 1 ? innerW / 2 : (innerW * i) / (data.length - 1));
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.revenue)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const labelEvery = Math.ceil(data.length / Math.max(3, Math.floor(W / 90)));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / innerW) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  const h = hover != null ? data[hover] : null;

  return (
    <div className="relative" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Revenue per day" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={SERIES} stopOpacity="0.18" />
            <stop offset="1" stopColor={SERIES} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} />
            <text x={pad.l - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="#64748b">
              {money(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#64748b">
              {label(d.date)}
            </text>
          ) : null
        )}
        <path d={area} fill="url(#rev-fill)" />
        <path d={line} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {h && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} stroke="#94a3b8" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(h.revenue)} r={5} fill={SERIES} stroke="#fff" strokeWidth={2} />
          </g>
        )}
      </svg>
      {h && hover != null && (
        <div
          className="pointer-events-none absolute top-0 bg-slate-900 text-white rounded-lg px-3 py-2 text-xs shadow-xl whitespace-nowrap"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > data.length * 0.7 ? "translateX(-108%)" : "translateX(10px)" }}
        >
          <p className="font-semibold">{label(h.date)}</p>
          <p>£{h.revenue.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>
      )}
    </div>
  );
}
