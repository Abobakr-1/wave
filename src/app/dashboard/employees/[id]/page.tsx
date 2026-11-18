import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { resolveRange, type RangePreset } from "@/lib/range";
import { getEmployee } from "@/lib/queries/employees";
import { getActivityHistory, getEmployeeActivitySummary } from "@/lib/queries/monitoring";
import { Card, CardHeader, CardBody, Badge, EmptyState, StatusDot } from "@/components/ui/Surface";
import { StatCard } from "@/components/ui/StatCard";
import { DonutChart, AreaChart } from "@/components/ui/Charts";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { Icon } from "@/components/ui/Icon";
import {
  activityTone, formatDate, formatDateTime, formatDuration, relativeTime, toHours,
} from "@/lib/format";

export const metadata: Metadata = { title: "Employee profile" };
export const dynamic = "force-dynamic";

export default async function EmployeeProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const user = await requirePermission("employees:read", "/dashboard/employees");
  const { id } = await params;
  const employeeId = Number(id);
  if (!Number.isInteger(employeeId) || employeeId <= 0) notFound();

  const query = await searchParams;
  const range = resolveRange((query.preset as RangePreset) ?? "30d", query.from, query.to);

  const employee = await getEmployee(employeeId);
  if (!employee) notFound();

  const [summary, history, series] = await Promise.all([
    getEmployeeActivitySummary(employeeId, range),
    getActivityHistory({ employeeId, range, limit: 40 }),
    getActivityHistory({ employeeId, range, limit: 1000, daily: true }),
  ]);

  const canSeeIdentity = can(user.role, "identity:read");
  const displayName = canSeeIdentity ? employee.fullName : `Employee #${employee.employeeId}`;
  const totalRecorded = summary.distribution.reduce((a, d) => a + d.seconds, 0);

  return (
    <div className="space-y-6">
      {/* Breadcrumb + header */}
      <div>
        <Link
          href="/dashboard/employees"
          className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-500 hover:text-navy-900"
        >
          <Icon name="arrow-right" size={12} className="rotate-180" />
          Employee directory
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-navy-900 text-[17px] font-semibold text-cyan-300">
              {displayName
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0])
                .join("")
                .toUpperCase()
                .slice(0, 2)}
            </span>
            <div>
              <h1 className="font-display text-[24px] font-semibold leading-tight text-navy-900">
                {displayName}
              </h1>
              <p className="mt-1 text-[13px] text-ink-500">
                {canSeeIdentity
                  ? `${employee.jobTitle ?? "No job title"} · ${employee.department}`
                  : employee.department}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={employee.status === "active" ? "success" : "neutral"} dot>
                  {employee.status}
                </Badge>
                <Badge tone="navy">ID #{employee.employeeId}</Badge>
                {employee.hiredOn && (
                  <Badge tone="neutral">Hired {formatDate(employee.hiredOn)}</Badge>
                )}
              </div>
            </div>
          </div>
          <RangeFilter basePath={`/dashboard/employees/${employeeId}`} current={range} />
        </div>
      </div>

      {/* Detail grid */}
      <div className="grid gap-5 lg:grid-cols-[1fr_1.6fr]">
        <Card>
          <CardHeader icon="user" title="Record details" description="Directory information" />
          <CardBody className="space-y-3">
            {[
              { label: "Department", value: employee.department },
              { label: "Job title", value: employee.jobTitle ?? "—" },
              { label: "Email", value: canSeeIdentity ? employee.email ?? "—" : "Restricted" },
              { label: "Phone", value: canSeeIdentity ? employee.phone ?? "—" : "Restricted" },
              { label: "Last activity", value: relativeTime(employee.lastSeenAt) },
              { label: "Recorded events", value: String(employee.totalEvents) },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-3 border-b border-line pb-2.5 last:border-0 last:pb-0"
              >
                <span className="text-[11.5px] text-ink-500">{row.label}</span>
                <span className="max-w-[60%] truncate text-right text-[12px] font-medium text-navy-900">
                  {row.value}
                </span>
              </div>
            ))}

            {employee.departmentDescription && (
              <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] leading-relaxed text-ink-500">
                {employee.departmentDescription}
              </p>
            )}
          </CardBody>
        </Card>

        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Activities in range"
              value={summary.events}
              icon="activity"
              tone="navy"
            />
            <StatCard
              label="Active time"
              value={toHours(summary.activeSeconds)}
              unit="hrs"
              icon="clock"
              tone="emerald"
            />
            <StatCard
              label="Avg interval"
              value={formatDuration(summary.avgSeconds)}
              icon="chart"
              tone="cyan"
            />
          </div>

          <Card>
            <CardHeader
              icon="activity"
              title="Activity distribution"
              description={`${range.from} to ${range.to}`}
            />
            <CardBody>
              {summary.distribution.length > 0 ? (
                <DonutChart
                  data={summary.distribution}
                  total={totalRecorded}
                  centerLabel="recorded"
                  centerValue={formatDuration(totalRecorded)}
                />
              ) : (
                <EmptyState
                  icon="activity"
                  title="No activity in this range"
                  description="This employee has no recorded intervals for the selected dates."
                  compact
                />
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Daily trend */}
      <Card>
        <CardHeader
          icon="chart"
          title="Daily activity trend"
          description="Events recorded per day for this employee"
        />
        <CardBody>
          {series.daily.some((d) => d.events > 0) ? (
            <AreaChart data={series.daily} label="Events per day" height={200} />
          ) : (
            <EmptyState icon="chart" title="No daily activity" compact />
          )}
        </CardBody>
      </Card>

      {/* Devices */}
      <Card>
        <CardHeader
          icon="camera"
          title="Assigned devices"
          description="Capture units linked to this employee"
        />
        {employee.cameras.length === 0 ? (
          <EmptyState
            icon="camera"
            title="No devices assigned"
            description="Assign an ESP32-CAM to this employee from the Devices section."
            compact
          />
        ) : (
          <ul className="divide-y divide-line">
            {employee.cameras.map((camera) => (
              <li key={camera.cameraId} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-medium text-navy-900">{camera.name}</p>
                  <p className="mt-0.5 truncate text-[10.5px] text-ink-500">
                    {camera.location ?? "No location"} · seen {relativeTime(camera.lastSeenAt)}
                  </p>
                </div>
                <StatusDot
                  online={camera.online}
                  label={camera.online ? "Online" : "Offline"}
                  pulse={camera.online}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* History */}
      <Card className="overflow-hidden">
        <CardHeader
          icon="list"
          title="Activity history"
          description={`${history.events.length} most recent intervals in range`}
        />
        {history.events.length === 0 ? (
          <EmptyState
            icon="activity"
            title="No recorded intervals"
            description="Adjust the date range to see earlier activity."
            compact
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[600px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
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
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${tone.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                          {event.activity}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-700">
                        {formatDateTime(event.startTime)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-500">
                        {event.endTime ? formatDateTime(event.endTime) : <span className="text-cyan-700">in progress</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-500">
                        {event.camera}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-[11.5px] tabular-nums text-navy-900">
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

      <p className="text-center text-[11px] leading-relaxed text-ink-500">
        Classifications describe what the camera observed. They are informational
        signals and must not be used as the sole basis for a personnel decision.
      </p>
    </div>
  );
}