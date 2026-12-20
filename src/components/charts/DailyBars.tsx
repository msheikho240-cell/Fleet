"use client";

import { useState } from "react";
import { niceAxis, useWidth } from "./useWidth";

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  delivered: number;
  failed: number;
  revenue: number;
}

// Status colours: these bars mean good (delivered) / bad (failed), so they use the status palette, with labels + icons in the legend
const GOOD = "#0aac23";
const CRITICAL = "#dc3c3d";
const GRID = "#e7e7e7";
const AXIS = "#c2c2c2";

function label(d: string, long = false) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-GB", long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
}

/** Stacked daily bars: delivered + failed. Hover any day for the numbers; "Table" shows them all. */
export default function DailyBars({ data }: { data: DailyPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const { ref, width } = useWidth<HTMLDivElement>();

  const W = width;
  const H = 240;
  const pad = { l: 34, r: 8, t: 12, b: 26 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const { max, ticks } = niceAxis(Math.max(4, ...data.map((d) => d.delivered + d.failed)));
  const slot = innerW / Math.max(1, data.length);
  const barW = Math.max(4, Math.min(28, slot * 0.6));
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;
  const labelEvery = Math.ceil(data.length / Math.max(3, Math.floor(W / 90)));
  const h = hover != null ? data[hover] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm" style={{ background: GOOD }} />✓ Delivered
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm" style={{ background: CRITICAL }} />✕ Failed
          </span>
        </div>
        <button onClick={() => setTable(!table)} className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg hover:bg-slate-100">
          {table ? "Chart" : "Table"}
        </button>
      </div>

      {table ? (
        <div className="max-h-64 overflow-y-auto border border-slate-100 rounded-lg">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 sticky top-0">
              <tr className="text-xs text-slate-500">
                <th className="text-left px-3 py-2 font-semibold">Day</th>
                <th className="text-right px-3 py-2 font-semibold">Delivered</th>
                <th className="text-right px-3 py-2 font-semibold">Failed</th>
                <th className="text-right px-3 py-2 font-semibold">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date} className="border-t border-slate-100">
                  <td className="px-3 py-1.5 text-slate-700">{label(d.date, true)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{d.delivered}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{d.failed}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">£{d.revenue.toLocaleString("en-GB", { maximumFractionDigits: 0 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" ref={ref}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Deliveries per day" onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
                <text x={pad.l - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="#64748b">
                  {t}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = pad.l + slot * i + slot / 2;
              const x = cx - barW / 2;
              const deliveredTop = y(d.delivered);
              const failedTop = y(d.delivered + d.failed);
              const gap = d.delivered > 0 && d.failed > 0 ? 2 : 0;
              return (
                <g key={d.date}>
                  {hover === i && <rect x={cx - slot / 2} y={pad.t} width={slot} height={innerH} fill="#f1f5f9" />}
                  {d.delivered > 0 && (
                    <path
                      d={roundedTop(x, deliveredTop, barW, y(0) - deliveredTop, d.failed > 0 ? 0 : 4)}
                      fill={GOOD}
                    />
                  )}
                  {d.failed > 0 && <path d={roundedTop(x, failedTop, barW, deliveredTop - failedTop - gap, 4)} fill={CRITICAL} />}
                  {i % labelEvery === 0 && (
                    <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">
                      {label(d.date)}
                    </text>
                  )}
                  {/* Hit area bigger than the bar */}
                  <rect x={cx - slot / 2} y={pad.t} width={slot} height={innerH} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
                </g>
              );
            })}
          </svg>
          {h && hover != null && (
            <div
              className="pointer-events-none absolute top-0 z-10 bg-slate-900 text-white rounded-lg px-3 py-2 text-xs shadow-xl whitespace-nowrap"
              style={{
                left: `${((pad.l + slot * hover + slot / 2) / W) * 100}%`,
                transform: hover > data.length * 0.7 ? "translateX(-105%)" : "translateX(8px)",
              }}
            >
              <p className="font-semibold mb-1">{label(h.date, true)}</p>
              <p>✓ Delivered: {h.delivered}</p>
              <p>✕ Failed: {h.failed}</p>
              <p className="text-slate-300">Revenue: £{h.revenue.toLocaleString("en-GB", { maximumFractionDigits: 0 })}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** A bar whose top corners are rounded (bottom stays square on the baseline). */
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}
