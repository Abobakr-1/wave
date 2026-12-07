import type { ReactNode } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./Icon";
import { formatNumber } from "@/lib/format";

/**
 * KPI values arrive either as a ready-made string or as a raw number. A
 * computed figure such as "2416.4 hrs" still needs grouping, so plain numeric
 * strings are formatted too while every other string (dates, "—", labels) is
 * passed through untouched.
 */
function formatStatValue(value: number | string): string {
  if (typeof value === "number") return formatNumber(value);
  const numeric = /^-?\d+(\.\d+)?$/.test(value);
  if (!numeric) return value;
  const [whole, fraction] = value.split(".");
  const grouped = new Intl.NumberFormat("en-US").format(Number(whole));
  return fraction ? `${grouped}.${fraction}` : grouped;
}

/**
 * KPI tile. The sparkline is drawn from real per-day values passed by the
 * server component — no invented motion or placeholder data.
 */
export function StatCard({
  label,
  value,
  unit,
  hint,
  icon,
  trend,
  spark,
  tone = "navy",
  unavailable,
}: {
  label: string;
  value: number | string;
  unit?: string;
  hint?: ReactNode;
  icon: IconName;
  trend?: { direction: "up" | "down" | "flat"; text: string };
  spark?: number[];
  tone?: "navy" | "cyan" | "emerald" | "amber";
  unavailable?: string;
}) {
  const accent: Record<string, string> = {
    navy: "bg-tint text-secondary",
    cyan: "bg-cyan-50 text-cyan-700",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
  };

  return (
    <div className="card card-hover relative flex flex-col overflow-hidden p-5">
      <div className="flex flex-1 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-medium text-ink-500">{label}</p>
          {unavailable ? (
            <p className="mt-2 text-[13px] text-ink-500">{unavailable}</p>
          ) : (
            <p className="stat-value mt-1.5 flex items-baseline gap-1 text-[28px] font-semibold leading-none text-primary">
              {formatStatValue(value)}
              {unit && (
                <span className="text-[13px] font-medium text-ink-500">{unit}</span>
              )}
            </p>
          )}
        </div>
        <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", accent[tone])}>
          <Icon name={icon} size={17} />
        </span>
      </div>

      {spark && spark.some((v) => v > 0) && (
        <Sparkline values={spark} className="mt-4" tone={tone} />
      )}

      <div className="mt-3 flex items-center gap-2 pt-1">
        {trend && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-[11.5px] font-semibold",
              trend.direction === "up" && "text-emerald-600",
              trend.direction === "down" && "text-red-600",
              trend.direction === "flat" && "text-ink-500",
            )}
          >
            {trend.direction !== "flat" && (
              <Icon
                name={trend.direction === "up" ? "arrow-up" : "arrow-down"}
                size={12}
                strokeWidth={2.2}
              />
            )}
            {trend.text}
          </span>
        )}
        {hint && <span className="truncate text-[11.5px] text-ink-500">{hint}</span>}
      </div>
    </div>
  );
}

/** Area sparkline from a real numeric series. */
export function Sparkline({
  values,
  className,
  tone = "navy",
  height = 34,
}: {
  values: number[];
  className?: string;
  tone?: "navy" | "cyan" | "emerald" | "amber";
  height?: number;
}) {
  if (values.length < 2) return null;
  const width = 120;
  const max = Math.max(...values, 1);
  const step = width / (values.length - 1);
  const points = values.map((v, i) => {
    const x = i * step;
    const y = height - (v / max) * (height - 4) - 2;
    return [x, y] as const;
  });

  const line = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${width} ${height} L0 ${height} Z`;
  const stroke = {
    navy: "var(--chart-bar)", cyan: "var(--chart-line)", emerald: "#10b981", amber: "#f59e0b",
  }[tone];
  const fill = {
    navy: "var(--stat-fill-navy)", cyan: "var(--stat-fill-cyan)", emerald: "var(--stat-fill-emerald)", amber: "var(--stat-fill-amber)",
  }[tone];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn("h-[34px] w-full", className)}
      aria-hidden="true"
    >
      <path d={area} fill={fill} opacity="0.7" />
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
