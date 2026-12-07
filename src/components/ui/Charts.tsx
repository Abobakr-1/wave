"use client";

import { useId, useMemo, useState } from "react";
import { cn } from "./cn";
import { colorAt, formatDuration, formatNumber, shortDay } from "@/lib/format";

/* ============================================================
   Charts are dependency-free SVG. Every value rendered comes
   from the server; nothing is generated client-side.
   ============================================================ */

type SeriesPoint = { day: string; events: number; activeSeconds: number };

/**
 * Multi-series area chart for daily activity volume.
 * Keyboard accessible: arrow keys move the focus readout.
 */
export function AreaChart({
  data,
  metric = "events",
  height = 220,
  label,
}: {
  data: SeriesPoint[];
  metric?: "events" | "activeSeconds";
  height?: number;
  label: string;
}) {
  const gradId = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);

  const padL = 40;
  const padR = 12;
  const padT = 12;
  const padB = 26;
  const W = 720;
  const H = height;

  const values = data.map((d) => (metric === "events" ? d.events : d.activeSeconds / 60));
  const max = Math.max(...values, 1);
  const niceMax = max <= 4 ? 4 : Math.ceil(max / 4) * 4;

  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const pts = values.map((v, i) => {
    const x = padL + i * stepX;
    const y = padT + innerH - (v / niceMax) * innerH;
    return { x, y, v, point: data[i] };
  });

  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${(padL + innerW).toFixed(1)} ${padT + innerH} L${padL} ${padT + innerH} Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    y: padT + innerH - t * innerH,
    value: Math.round(niceMax * t),
  }));

  const xTickIdx = useMemo(() => {
    const n = data.length;
    if (n <= 1) return [0];
    // Reserve ~64px per label so ticks can never collide at the right edge.
    const perLabel = Math.max(1, Math.floor((W - padL - padR) / 64));
    const count = Math.max(2, Math.min(7, perLabel, n));
    const every = Math.max(1, Math.ceil((n - 1) / (count - 1)));
    const idx: number[] = [];
    for (let i = 0; i < n; i += every) idx.push(i);
    // Only append the final day if it clears the previous label.
    const last = idx[idx.length - 1];
    if (last !== n - 1 && n - 1 - last >= every * 0.6) idx.push(n - 1);
    return idx;
  }, [data.length, W, padL, padR]);

  const unit = metric === "events" ? "events" : "min active";
  const active = hover != null ? pts[hover] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[12px] font-medium text-ink-500">{label}</p>
        {active ? (
          <p className="text-[12px] font-semibold text-primary">
            {shortDay(active.point.day)} — {formatNumber(active.v)} {unit}
          </p>
        ) : (
          <p className="text-[12px] text-ink-500">
            Peak {formatNumber(Math.max(...values))} {unit}
          </p>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none"
        role="img"
        aria-label={`${label}. Peak ${Math.max(...values)} ${unit}.`}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`fill-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-line)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--chart-line)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {ticks.map((t) => (
          <g key={t.y}>
            <line
              x1={padL} x2={W - padR} y1={t.y} y2={t.y}
              stroke="var(--chart-grid)" strokeWidth="1"
            />
            <text
              x={padL - 8} y={t.y + 3.5}
              textAnchor="end" className="fill-slate-400" fontSize="10"
            >
              {t.value}
            </text>
          </g>
        ))}

        <path d={area} fill={`url(#fill-${gradId})`} />
        <path d={line} fill="none" stroke="var(--chart-line)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {xTickIdx.map((i) => (
          <text
            key={i} x={padL + i * stepX} y={H - 6}
            textAnchor="middle" className="fill-slate-400" fontSize="10"
          >
            {shortDay(data[i].day)}
          </text>
        ))}

        {hover != null && (
          <>
            <line
              x1={pts[hover].x} x2={pts[hover].x} y1={padT} y2={padT + innerH}
              stroke="var(--chart-axis)" strokeWidth="1" strokeDasharray="3 3"
            />
            <circle cx={pts[hover].x} cy={pts[hover].y} r="4" fill="var(--chart-line)" stroke="var(--chart-marker-ring)" strokeWidth="2" />
          </>
        )}

        {pts.map((p, i) => (
          <rect
            key={p.point.day}
            x={p.x - Math.max(stepX / 2, 4)} y={padT}
            width={Math.max(stepX, 8)} height={innerH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
          />
        ))}
      </svg>

      <table className="sr-only !block h-px w-px overflow-hidden">
        <caption>{label}</caption>
        <thead>
          <tr><th>Day</th><th>{unit}</th></tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <td>{d.day}</td>
              <td>{metric === "events" ? d.events : Math.round(d.activeSeconds / 60)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------ Donut */

export function DonutChart({
  data,
  total,
  centerLabel,
  centerValue,
}: {
  data: Array<{ name: string; seconds: number; events: number }>;
  total: number;
  centerLabel: string;
  centerValue: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const size = 168;
  const stroke = 20;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sum = data.reduce((acc, d) => acc + d.seconds, 0);

  let offset = 0;
  const segments = data.map((d, i) => {
    const share = sum > 0 ? d.seconds / sum : 0;
    const seg = { ...d, share, dash: share * c, offset, color: colorAt(i) };
    offset += share * c;
    return seg;
  });

  const activeSeg = hover != null ? segments[hover] : null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg width={size} height={size} role="img" aria-label={`${centerLabel}: ${centerValue}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chart-grid)" strokeWidth={stroke} />
          {segments.map((s, i) => (
            <circle
              key={s.name}
              cx={size / 2} cy={size / 2} r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? stroke + 3 : stroke}
              strokeDasharray={`${s.dash} ${c - s.dash}`}
              strokeDashoffset={-s.offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              strokeLinecap="butt"
              className="cursor-pointer transition-[stroke-width] duration-150"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="stat-value text-[22px] font-semibold leading-none text-primary">
              {activeSeg ? `${Math.round(activeSeg.share * 100)}%` : centerValue}
            </p>
            <p className="mt-1 max-w-[92px] text-[10.5px] leading-tight text-ink-500">
              {activeSeg ? activeSeg.name : centerLabel}
            </p>
          </div>
        </div>
      </div>

      <ul className="w-full space-y-1.5">
        {data.length === 0 && (
          <li className="text-[13px] text-ink-500">No recorded activity in this range.</li>
        )}
        {segments.map((s, i) => (
          <li
            key={s.name}
            className={cn(
              "flex items-center justify-between gap-2 rounded-md px-2 py-1 text-[12.5px] transition-colors",
              hover === i && "bg-tint",
            )}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="text-ink-700 leading-snug">{s.name}</span>
            </span>
            <span className="stat-value shrink-0 font-medium tabular-nums text-primary">
              {Math.round(s.share * 100)}%
              <span className="ml-1.5 font-normal text-ink-500">{formatDuration(s.seconds)}</span>
            </span>
          </li>
        ))}
        {data.length > 0 && total > 0 && (
          <li className="mt-1 flex justify-between border-t border-line px-2 pt-2 text-[11.5px] text-ink-500">
            <span>Total recorded</span>
            <span className="font-medium text-primary">{formatDuration(sum)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------- Bars */

export function BarChart({
  data,
  height = 210,
  valueLabel = "events",
  horizontal = false,
}: {
  data: Array<{ label: string; value: number; secondary?: string }>;
  height?: number;
  valueLabel?: string;
  horizontal?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);

  if (data.length === 0) {
    return <p className="py-8 text-center text-[13px] text-ink-500">No data for this range.</p>;
  }

  if (horizontal) {
    return (
      <ul className="space-y-3">
        {data.map((d, i) => (
          <li key={d.label} className="group">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="truncate text-[12.5px] font-medium text-ink-700">{d.label}</span>
              <span className="stat-value shrink-0 text-[12px] tabular-nums text-ink-500">
                {formatNumber(d.value)} {valueLabel}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-tint">
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${Math.max((d.value / max) * 100, d.value > 0 ? 2 : 0)}%`,
                  background: colorAt(i),
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const W = 720;
  const padL = 34, padR = 10, padT = 10, padB = 26;
  const innerW = W - padL - padR;
  const innerH = height - padT - padB;
  const slot = innerW / data.length;
  const barW = Math.max(3, Math.min(26, slot * 0.58));

  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label={valueLabel}>
      {[0, 0.5, 1].map((t) => (
        <line
          key={t} x1={padL} x2={W - padR}
          y1={padT + innerH - t * innerH} y2={padT + innerH - t * innerH}
          stroke="var(--chart-grid)"
        />
      ))}
      {data.map((d, i) => {
        const h = (d.value / max) * innerH;
        const x = padL + i * slot + (slot - barW) / 2;
        return (
          <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect
              x={x} y={padT + innerH - h} width={barW} height={Math.max(h, 1)}
              rx={3}
              fill={hover === i ? "var(--chart-bar-active)" : "var(--chart-bar)"}
              opacity={hover === null || hover === i ? 1 : 0.55}
            />
            <rect x={padL + i * slot} y={padT} width={slot} height={innerH} fill="transparent" />
          </g>
        );
      })}
      {data.map((d, i) =>
        i % Math.ceil(data.length / 8) === 0 ? (
          <text
            key={`l-${d.label}`}
            x={padL + i * slot + slot / 2} y={height - 7}
            textAnchor="middle" className="fill-slate-400" fontSize="9.5"
          >
            {d.label}
          </text>
        ) : null,
      )}
      {hover != null && (
        <text
          x={padL + hover * slot + slot / 2} y={padT + 10}
          textAnchor="middle" className="fill-navy-900" fontSize="10.5" fontWeight="600"
        >
          {formatNumber(data[hover].value)}
        </text>
      )}
    </svg>
  );
}

/* --------------------------------------------------- Hour heatmap */

export function HourHeatmap({ data }: { data: Array<{ hour: number; events: number }> }) {
  const max = Math.max(...data.map((d) => d.events), 1);
  const [hover, setHover] = useState<number | null>(null);

  return (
    <div>
      <div className="grid grid-cols-12 gap-1">
        {data.map((d) => {
          const intensity = d.events / max;
          return (
            <button
              key={d.hour}
              type="button"
              onMouseEnter={() => setHover(d.hour)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(d.hour)}
              onBlur={() => setHover(null)}
              className="group relative h-8 rounded-[5px] transition-transform hover:scale-[1.06]"
              style={{
                background:
                  intensity === 0
                    ? "var(--chart-empty)"
                    : `rgba(8, 145, 178, ${0.14 + intensity * 0.72})`,
              }}
              aria-label={`${String(d.hour).padStart(2, "0")}:00 — ${d.events} events`}
            >
              <span className="sr-only">{d.events} events</span>
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-slate-400">
        <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
      </div>
      <p className="mt-2 h-4 text-[11.5px] text-ink-500">
        {hover != null
          ? `${String(hover).padStart(2, "0")}:00 — ${formatNumber(data[hover].events)} events recorded`
          : "Hover an hour to inspect activity concentration"}
      </p>
    </div>
  );
}
