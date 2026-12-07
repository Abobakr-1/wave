import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireScope } from "@/lib/guard";
import { canAccessEmployee } from "@/lib/scope";
import { parsePreset, resolveRange } from "@/lib/range";
import { getEmployee } from "@/lib/queries/employees";
import { getActivityHistory, getEmployeeActivitySummary } from "@/lib/queries/monitoring";
import { Card, CardHeader, CardBody, Badge, EmptyState } from "@/components/ui/Surface";
import { StatCard } from "@/components/ui/StatCard";
import { DonutChart } from "@/components/ui/Charts";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { Icon } from "@/components/ui/Icon";
import { activityTone, formatDate, formatDateTime, formatDuration, relativeTime, toHours } from "@/lib/format";

export const metadata: Metadata = { title: "Team member" };
export const dynamic = "force-dynamic";

/**
 * A single employee's profile, viewed by their department manager.
 * The employee must belong to the manager's department; any other id is
 * treated as not found, so the endpoint reveals nothing about other teams.
 */
export default async function DepartmentEmployeePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const { scope } = await requireScope("department:read", "/dashboard/department/employees");
  if (scope.kind !== "department") return null;

  const { id } = await params;
  const employeeId = Number(id);
  if (!Number.isInteger(employeeId) || employeeId <= 0) notFound();

  const employee = await getEmployee(employeeId);
  if (!employee) notFound();
  // Department-level authorization: reject anyone outside the manager's team.
  if (!canAccessEmployee(scope, { employeeId: employee.employeeId, departmentId: employee.departmentId })) {
    notFound();
  }

  const query = await searchParams;
  const range = resolveRange(parsePreset(query.preset) ?? "30d", query.from, query.to);

  const [summary, history] = await Promise.all([
    getEmployeeActivitySummary(employeeId, range),
    getActivityHistory({ employeeId, scope, range, limit: 40 }),
  ]);

  const totalRecorded = summary.distribution.reduce((a, d) => a + d.seconds, 0);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/department/employees"
          className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-500 hover:text-primary"
        >
          <Icon name="arrow-right" size={12} className="rotate-180" />
          Team directory
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold leading-tight text-primary">
              {employee.fullName}
            </h1>
            <p className="mt-1 text-[13px] text-ink-500">
              {employee.jobTitle ?? "No job title"} · {employee.department}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone={employee.status === "active" ? "success" : "neutral"} dot>
                {employee.status}
              </Badge>
              {employee.hiredOn && <Badge tone="neutral">Hired {formatDate(employee.hiredOn)}</Badge>}
              <Badge tone="navy">Your team</Badge>
            </div>
          </div>
          <RangeFilter basePath={`/dashboard/department/employees/${employeeId}`} current={range} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Activities in range" value={summary.events} icon="activity" tone="navy" />
        <StatCard label="Active time" value={toHours(summary.activeSeconds)} unit="hrs" icon="clock" tone="emerald" />
        <StatCard label="Avg interval" value={formatDuration(summary.avgSeconds)} icon="chart" tone="cyan" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader icon="user" title="Contact" description="Directory information" />
          <CardBody className="space-y-3">
            {[
              { label: "Job title", value: employee.jobTitle ?? "—" },
              { label: "Email", value: employee.email ?? "—" },
              { label: "Phone", value: employee.phone ?? "—" },
              { label: "Last activity", value: relativeTime(employee.lastSeenAt) },
              { label: "Workstations", value: String(employee.cameras.length) },
            ].map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-3 border-b border-line pb-2.5 last:border-0 last:pb-0">
                <span className="text-[11.5px] text-ink-500">{row.label}</span>
                <span className="max-w-[60%] truncate text-right text-[12px] font-medium text-primary">{row.value}</span>
              </div>
            ))}
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader icon="activity" title="Activity distribution" description={`${range.from} → ${range.to}`} />
            <CardBody>
              {summary.distribution.length > 0 ? (
                <DonutChart
                  data={summary.distribution}
                  total={totalRecorded}
                  centerLabel="recorded"
                  centerValue={formatDuration(totalRecorded)}
                />
              ) : (
                <EmptyState icon="activity" title="No activity in this range" compact />
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader icon="list" title="Recent activity" description="The most recent records from this team member" />
        {history.events.length === 0 ? (
          <EmptyState title="No recorded activity" description="Adjust the date range to see earlier activity." compact />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[560px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Classification</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Started</th>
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
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${tone.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                          {event.activity}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-700">{formatDateTime(event.startTime)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-500">{event.camera}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-[11.5px] tabular-nums text-primary">
                        {event.endTime ? formatDuration(event.durationSeconds) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
