"use client";

import { formatNairaShort } from "@/lib/inventory/format";

export interface BarDatum {
  label: string;
  value: number;
  tone?: "brand" | "sun" | "leaf" | "ghost" | "red";
  note?: string;
}

const toneFill: Record<NonNullable<BarDatum["tone"]>, string> = {
  brand: "#1565c0",
  sun: "#f59e0b",
  leaf: "#3fa34d",
  ghost: "#b9d3f2",
  red: "#dc2626",
};

/** Vertical bar chart (monthly revenue etc.). `ghost` bars are drawn striped for forecast months. */
export function BarChart({ data, format = formatNairaShort, height = 260 }: { data: BarDatum[]; format?: (n: number) => string; height?: number }) {
  const W = 720;
  const padL = 56;
  const padR = 12;
  const padT = 16;
  const padB = 34;
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  const innerW = W - padL - padR;
  const innerH = height - padT - padB;
  const slot = innerW / Math.max(1, data.length);
  const bar = Math.min(48, slot * 0.62);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => nice * t);

  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label="Bar chart">
      <defs>
        <pattern id="stripe" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#dbe9fa" />
          <rect width="3" height="6" fill="#9cc2ee" />
        </pattern>
      </defs>
      {ticks.map((t) => {
        const y = padT + innerH - (t / nice) * innerH;
        return (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#5b6b82">
              {format(t)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (d.value / nice) * innerH;
        const x = padL + slot * i + (slot - bar) / 2;
        const y = padT + innerH - h;
        const fill = d.tone === "ghost" ? "url(#stripe)" : toneFill[d.tone ?? "brand"];
        return (
          <g key={`${d.label}-${i}`}>
            <title>{`${d.label}: ${format(d.value)}${d.note ? ` (${d.note})` : ""}`}</title>
            <rect x={x} y={y} width={bar} height={Math.max(h, d.value > 0 ? 2 : 0)} rx={6} fill={fill} stroke={d.tone === "ghost" ? "#7fb0e8" : undefined} strokeDasharray={d.tone === "ghost" ? "4 3" : undefined} />
            <text x={x + bar / 2} y={height - 12} textAnchor="middle" fontSize="11" fill="#5b6b82">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Horizontal bars, for "top products". */
export function HBarChart({ data, format }: { data: BarDatum[]; format: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3.5">
      {data.map((d) => (
        <li key={d.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-ink">{d.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{format(d.value)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: toneFill[d.tone ?? "brand"] }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface SliceDatum {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({ data, format, centerLabel }: { data: SliceDatum[]; format: (n: number) => string; centerLabel: string }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <svg viewBox="0 0 180 180" className="size-44 shrink-0" role="img" aria-label="Donut chart">
        <circle cx="90" cy="90" r={r} fill="none" stroke="#eef2f7" strokeWidth="26" />
        {total > 0 &&
          data.map((d) => {
            const len = (d.value / total) * c;
            const el = (
              <circle key={d.label} cx="90" cy="90" r={r} fill="none" stroke={d.color} strokeWidth="26" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 90 90)">
                <title>{`${d.label}: ${format(d.value)} (${Math.round((d.value / total) * 100)}%)`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
        <text x="90" y="86" textAnchor="middle" fontSize="11" fill="#5b6b82">
          {centerLabel}
        </text>
        <text x="90" y="106" textAnchor="middle" fontSize="16" fontWeight="800" fill="#0a1628">
          {format(total)}
        </text>
      </svg>
      <ul className="space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2.5">
            <span className="size-3 rounded-full" style={{ background: d.color }} />
            <span className="text-ink">{d.label}</span>
            <span className="ml-auto pl-4 font-semibold tabular-nums text-muted">{total ? `${Math.round((d.value / total) * 100)}%` : "0%"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function niceMax(v: number) {
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}
