import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { resolveRange, type RangePreset } from "@/lib/range";
import { getActivityHistory, getOpenSessions } from "@/lib/queries/monitoring";
import { listEmployees, listDepartments, listActivityTypes } from "@/lib/queries/employees";
import { PageHeader, Card, CardHeader, Badge, EmptyState } from "@/components/ui/Surface";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { LiveMonitor } from "@/components/dashboard/LiveMonitor";
import { MonitoringFilters } from "@/components/dashboard/MonitoringFilters";
import { AreaChart } from "@/components/ui/Charts";
import { Icon } from "@/components/ui/Icon";
import { activityTone, formatDateTime, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Activity monitoring" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export default async function MonitoringPage({
  searchParams,
}: {
  searchParams: Promise<{
    emp?: string;
    dept?: string;
    activity?: string;
    open?: string;
    page?: string;
    preset?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const user = await requirePermission("monitoring:read", "/dashboard/monitoring");
  const params = await searchParams;

  const range = resolveRange((params.preset as RangePreset) ?? "7d", params.from, params.to);
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const employeeId = params.emp ? Number(params.emp) : null;
  const departmentId = params.dept ? Number(params.dept) : null;
  const activityTypeId = params.activity ? Number(params.activity) : null;
  const openOnly = params.open === "1";

  const [history, openSessions, employees, departments, activities] = await Promise.all([
    getActivityHistory({
      range,
      employeeId,
      departmentId,
      activityTypeId,
      openOnly,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    getOpenSessions(),
    listEmployees(range, { sort: "name" }),
    listDepartments(),
    listActivityTypes(),
  ]);

  const canSeeIdentity = can(user.role, "identity:read");
  const totalPages = Math.max(1, Math.ceil(history.total / PAGE_SIZE));
  const baseQuery = new URLSearchParams(
    Object.entries(params).filter(([, v]) => typeof v === "string") as [string, string][],
  );

  function pageHref(target: number) {
    const q = new URLSearchParams(baseQuery.toString());
    q.set("page", String(target));
    return `/dashboard/monitoring?${q.toString()}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Timeline"
        title="Activity monitoring"
        description="Every recorded interval, filterable by person, department, classification and date. Times are shown in the organisation timezone."
        actions={<RangeFilter basePath="/dashboard/monitoring" current={range} />}
      />

      <LiveMonitor
        initialEventCount={history.total}
        canSeeIdentity={canSeeIdentity}
      />

      {/* Open sessions */}
      {openSessions.length > 0 && (
        <Card>
          <CardHeader
            icon="eye"
            title="Open sessions"
            description="Intervals that have started but not yet closed"
            action={<Badge tone="info" dot>{openSessions.length} active</Badge>}
          />
          <ul className="divide-y divide-line">
            {openSessions.map((session) => {
              const tone = activityTone(session.activity);
              return (
                <li key={session.eventId} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="live-dot h-2 w-2 rounded-full bg-cyan-500" />
                  <span className="text-[12.5px] font-semibold text-navy-900">
                    {canSeeIdentity ? (
                      <Link
                        href={`/dashboard/employees/${session.employeeId}`}
                        className="hover:text-cyan-700 hover:underline"
                      >
                        {session.employee}
                      </Link>
                    ) : (
                      `Employee #${session.employeeId}`
                    )}
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${tone.badge}`}>
                    {session.activity}
                  </span>
                  <span className="text-[11px] text-ink-500">
                    since {formatDateTime(session.startTime)}
                  </span>
                  <span className="ml-auto text-[11px] text-ink-500">{session.camera}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Volume chart */}
      <Card>
        <CardHeader
          icon="chart"
          title="Recorded volume"
          description="Events per day across the filtered selection"
        />
        <div className="px-5 pb-5 pt-4">
          {history.daily.some((d) => d.events > 0) ? (
            <AreaChart data={history.daily} label="Events per day" height={170} />
          ) : (
            <EmptyState icon="chart" title="No activity in this range" compact />
          )}
        </div>
      </Card>

      {/* Timeline */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Icon name="list" size={16} className="text-navy-700" />
            <h2 className="text-[13.5px] font-semibold text-navy-900">Activity timeline</h2>
            <Badge tone="navy">{history.total}</Badge>
          </div>
          <MonitoringFilters
            employees={employees.map((e) => ({
              value: String(e.employeeId),
              label: canSeeIdentity ? e.fullName : `Employee #${e.employeeId}`,
            }))}
            departments={departments.map((d) => ({
              value: String(d.departmentId),
              label: d.name,
            }))}
            activities={activities.map((a) => ({
              value: String(a.activityTypeId),
              label: a.name,
            }))}
            current={{
              employee: params.emp ?? "",
              department: params.dept ?? "",
              activity: params.activity ?? "",
              openOnly,
            }}
          />
        </div>

        {history.events.length === 0 ? (
          <EmptyState
            icon="activity"
            title="No events match these filters"
            description="Try a wider date range or clear the employee and classification filters."
          />
        ) : (
          <>
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas">
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Classification</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Started</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Ended</th>
                    <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Device</th>
                    <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.events.map((event) => {
                    const tone = activityTone(event.activity);
                    return (
                      <tr key={event.eventId} className="hover:bg-canvas/60">
                        <td className="px-4 py-2.5">
                          {canSeeIdentity ? (
                            <Link
                              href={`/dashboard/employees/${event.employeeId}`}
                              className="text-[12px] font-medium text-navy-900 hover:text-cyan-700 hover:underline"
                            >
                              {event.employee}
                            </Link>
                          ) : (
                            <span className="text-[12px] text-ink-500">#{event.employeeId}</span>
                          )}
                          {event.department && (
                            <p className="mt-0.5 text-[10px] text-ink-500">{event.department}</p>
                          )}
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
                        <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-ink-500">
                          {event.camera}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-[11px] tabular-nums text-navy-900">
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
                Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, history.total)} of {history.total}
              </p>
              <div className="flex items-center gap-1">
                {page > 1 ? (
                  <Link
                    href={pageHref(page - 1)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] font-medium text-ink-700 hover:border-navy-300"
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
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11px] font-medium text-ink-700 hover:border-navy-300"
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

      <p className="text-center text-[11px] text-ink-500">
        Classifications are informational observations recorded by the vision service.
      </p>
    </div>
  );
}