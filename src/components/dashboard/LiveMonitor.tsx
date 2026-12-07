"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/Toast";
import { formatTime } from "@/lib/format";

type LiveEvent = {
  eventId: number;
  employee: string;
  employeeId: number;
  activity: string;
  camera: string;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
};

/**
 * Polls the monitoring summary endpoint every 20 seconds while the tab is
 * visible, and surfaces newly recorded events as a toast. Purely additive:
 * the server-rendered timeline below always remains the source of truth.
 */
export function LiveMonitor({
  initialEventCount,
  canSeeIdentity,
}: {
  initialEventCount: number;
  canSeeIdentity: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [enabled, setEnabled] = useState(true);
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [present, setPresent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const knownCount = useRef(initialEventCount);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/monitoring/live", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message ?? "Live check failed.");
        return;
      }
      const json = await res.json();
      const data = json.data as {
        present: number;
        openSessions: LiveEvent[];
        totalToday: number;
      };

      setError(null);
      setPresent(data.present);
      setLastCheck(new Date().toISOString());

      if (data.totalToday > knownCount.current) {
        const delta = data.totalToday - knownCount.current;
        knownCount.current = data.totalToday;
        toast.info(
          `${delta} new activit${delta === 1 ? "y" : "ies"} recorded`,
          "The timeline has been refreshed.",
        );
        router.refresh();
      } else {
        knownCount.current = data.totalToday;
      }
    } catch {
      setError("Live connection unavailable.");
    }
  }, [router, toast]);

  useEffect(() => {
    if (!enabled) return;
    poll();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") poll();
    }, 20_000);
    return () => clearInterval(timer);
  }, [enabled, poll]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "grid h-9 w-9 place-items-center rounded-lg",
            enabled && !error ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500",
          )}
        >
          <Icon name="activity" size={16} />
        </span>
        <div>
          <p className="flex items-center gap-2 text-[12.5px] font-semibold text-primary">
            {enabled ? "Live monitoring" : "Live monitoring paused"}
            {enabled && !error && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />
                polling
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-500">
            {error
              ? error
              : present === null
                ? "Checking for open sessions…"
                : canSeeIdentity
                  ? `${present} employee${present === 1 ? "" : "s"} currently detected`
                  : `${present} open session${present === 1 ? "" : "s"} detected`}
            {lastCheck && !error && (
              <span className="text-slate-400">
                {" "}· checked {formatTime(lastCheck)}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            poll();
            router.refresh();
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink-700 hover:border-ink-300 hover:text-primary"
        >
          <Icon name="refresh" size={13} />
          Refresh
        </button>
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          aria-pressed={enabled}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium transition-colors",
            enabled
              ? "bg-navy-900 text-white hover:bg-navy-800"
              : "border border-line bg-surface text-ink-700 hover:border-ink-300",
          )}
        >
          {enabled ? "Pause" : "Resume"}
        </button>
      </div>
    </div>
  );
}