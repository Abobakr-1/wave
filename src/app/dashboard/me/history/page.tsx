import type { Metadata } from "next";
import Link from "next/link";
import { requireScope } from "@/lib/guard";
import { parsePreset, resolveRange } from "@/lib/range";
import { getActivityHistory } from "@/lib/queries/monitoring";
import { Card, CardHeader, EmptyState, PageHeader, Badge } from "@/components/ui/Surface";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { Icon } from "@/components/ui/Icon";
import { activityTone, formatDate, formatDateTime, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "My activity" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

/**
 * The signed-in employee's own activity history. The employee id comes from the
 * session scope, so no URL parameter can widen the result to another person.
 */
export default async function MyActivityHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; preset?: string; from?: string; to?: string; activity?: string }>;
}) {
  const { scope } = await requireScope("self:read", "/dashboard/me/history");
  if (scope.kind !== "self") return null;

  const params = await searchParams;
  const range = resolveRange(parsePreset(params.preset) ?? "30d", params.from, params.to);
  const page = Math.max(1, Number(params.page ?? 1) || 1);

  // employeeId is fixed to the session scope; only the range and page are user-driven.
  const history = await getActivityHistory({
    employeeId: scope.employeeId,
    scope,
    range,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  const totalPages = Math.max(1, Math.ceil(history.total / PAGE_SIZE));
  const spanDays = new Set(history.events.map((e) => e.startTime.slice(0, 10))).size;

  function pageHref(target: number) {
    const q = new URLSearchParams();
    q.set("preset", range.preset);
    if (range.preset === "custom") {
      q.set("from", range.from);
      q.set("to", range.to);
    }
    q.set("page", String(target));
    return `/dashboard/me/history?${q.toString()}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My records"
        title="My activity"
        description="Every interval a workstation recorded for you. Times use your organisation timezone."
        actions={<RangeFilter basePath="/dashboard/me/history" current={range} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/dashboard/me"
          className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-500 hover:text-primary"
        >
          <Icon name="arrow-right" size={12} className="rotate-180" />
          My dashboard
        </Link>
        <Badge tone="navy">{history.total} records</Badge>
        <span className="text-[11.5px] text-ink-500">
          across {spanDays} day{spanDays === 1 ? "" : "s"} on this page
        </span>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          icon="list"
          title="Activity history"
          description={`${range.from} → ${range.to}`}
        />
        {history.events.length === 0 ? (
          <EmptyState
            title="No activity recorded"
            description="Adjust the date range to see earlier activity."
            compact
          />
        ) : (
          <>
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full min-w-[620px] text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas">
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Date</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Classification</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Started</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Ended</th>
                    <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.events.map((event) => {
                    const tone = activityTone(event.activity);
                    return (
                      <tr key={event.eventId} className="hover:bg-canvas/60">
                        <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-700">
                          {formatDate(event.startTime)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${tone.badge}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                            {event.activity}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-ink-700">
                          {formatDateTime(event.startTime)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-ink-500">
                          {event.endTime ? (
                            formatDateTime(event.endTime)
                          ) : (
                            <span className="inline-flex items-center gap-1 text-cyan-700">
                              <span className="live-dot h-1.5 w-1.5 rounded-full bg-cyan-500" />
                              open
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-[11px] tabular-nums text-primary">
                          {event.endTime ? formatDuration(event.durationSeconds) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <p className="text-[11px] text-ink-500">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, history.total)} of{" "}
                {history.total}
              </p>
              <div className="flex items-center gap-1">
                {page > 1 ? (
                  <Link
                    href={pageHref(page - 1)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] font-medium text-ink-700 hover:border-ink-300"
                  >
                    <Icon name="chevron-right" size={11} className="rotate-180" />
                    Prev
                  </Link>
                ) : (
                  <span className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] text-slate-400">
                    <Icon name="chevron-right" size={11} className="rotate-180" />
                    Prev
                  </span>
                )}
                <span className="px-1 text-[11px] tabular-nums text-ink-500">
                  {page} / {totalPages}
                </span>
                {page < totalPages ? (
                  <Link
                    href={pageHref(page + 1)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] font-medium text-ink-700 hover:border-ink-300"
                  >
                    Next
                    <Icon name="chevron-right" size={11} />
                  </Link>
                ) : (
                  <span className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] text-slate-400">
                    Next
                    <Icon name="chevron-right" size={11} />
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
