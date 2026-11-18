"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/Toast";

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "month", label: "This month" },
] as const;

/**
 * Date-range control. Writes to the URL so every server component re-queries
 * with the same parameters — the range is shareable and server-rendered.
 */
export function RangeFilter({
  basePath,
  current,
  extraParams,
}: {
  basePath: string;
  current: { from: string; to: string; preset: string };
  extraParams?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const navigate = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      if (extraParams) {
        for (const [key, value] of Object.entries(extraParams)) {
          if (value) params.set(key, value);
        }
      }
      startTransition(() => {
        router.push(`${basePath}?${params.toString()}`);
      });
    },
    [basePath, extraParams, router, searchParams],
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Date range"
        className="flex items-center gap-0.5 rounded-lg border border-line bg-white p-0.5"
      >
        {PRESETS.map((preset) => {
          const active = current.preset === preset.value;
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => navigate({ preset: preset.value, from: null, to: null })}
              aria-pressed={active}
              className={cn(
                "rounded-[6px] px-2.5 py-1.5 text-[11.5px] font-medium transition-colors",
                active
                  ? "bg-navy-900 text-white"
                  : "text-ink-500 hover:bg-navy-50 hover:text-navy-900",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 rounded-lg border border-line bg-white px-2 py-1">
        <Icon name="clock" size={13} className="shrink-0 text-ink-500" />
        <label htmlFor="range-from" className="sr-only">
          From date
        </label>
        <input
          id="range-from"
          type="date"
          value={current.from}
          max={current.to}
          onChange={(e) => navigate({ preset: "custom", from: e.target.value })}
          className="w-[112px] bg-transparent text-[11.5px] text-navy-900 focus:outline-none"
        />
        <span className="text-ink-500">–</span>
        <label htmlFor="range-to" className="sr-only">
          To date
        </label>
        <input
          id="range-to"
          type="date"
          value={current.to}
          min={current.from}
          onChange={(e) => navigate({ preset: "custom", to: e.target.value })}
          className="w-[112px] bg-transparent text-[11.5px] text-navy-900 focus:outline-none"
        />
      </div>

      <button
        type="button"
        onClick={() => {
          startTransition(() => router.refresh());
          toast.info("Refreshing", "Re-reading records from the database.");
        }}
        disabled={pending}
        aria-label="Refresh data"
        className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-white text-ink-500 transition-colors hover:border-navy-300 hover:text-navy-900 disabled:opacity-50"
      >
        <Icon name="refresh" size={14} className={pending ? "animate-spin" : ""} />
      </button>
    </div>
  );
}