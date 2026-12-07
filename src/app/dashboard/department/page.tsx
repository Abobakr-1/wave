import type { Metadata } from "next";
import Link from "next/link";
import { requireScope } from "@/lib/guard";
import { parsePreset, resolveRange } from "@/lib/range";
import { listDepartments, listEmployees } from "@/lib/queries/employees";
import {
  getScopedKpis, getScopedDaily, getScopedDistribution,
} from "@/lib/queries/scope-metrics";
import { StatCard } from "@/components/ui/StatCard";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, StatusDot } from "@/components/ui/Surface";
import { AreaChart, DonutChart } from "@/components/ui/Charts";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { Icon } from "@/components/ui/Icon";
import { formatDuration, relativeTime, toHours } from "@/lib/format";

export const metadata: Metadata = { title: "Department overview" };
export const dynamic = "force-dynamic";

/**
 * The manager's department overview. The department id is taken from the
 * session scope — never from the URL — so a manager can only ever see their own
 * department, no matter what they request.
 */
export default async function DepartmentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const { user, scope } = await requireScope("department:read", "/dashboard/department");
  if (scope.kind !== "department") return null;

  const params = await searchParams;
  const range = resolveRange(parsePreset(params.preset) ?? "30d", params.from, params.to);

  const [departments, employees, kpis, series, distribution] = await Promise.all([
    listDepartments(scope),
    listEmployees(range, { scope, sort: "activity" }),
    getScopedKpis(scope, range),
    getScopedDaily(scope, range),
    getScopedDistribution(scope, range),
  ]);

  const department = departments[0];
  const totalRecorded = distribution.reduce((a, d) => a + d.seconds, 0);
  const busiest = employees[0];
  const recentlySeen = employees
    .filter((e) => e.lastSeenAt)
    .sort((a, b) => (a.lastSeenAt! < b.lastSeenAt! ? 1 : -1))
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My department"
        title={department?.name ?? "Department"}
        description={
          department?.description ??
          "A summary of the activity recorded across your department."
        }
        actions={<RangeFilter basePath="/dashboard/department" current={range} />}
      />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-5 py-4">
        <StatusDot
          online={kpis.presentNow > 0}
          label={`${kpis.presentNow} of ${kpis.employees} currently detected`}
          pulse={kpis.presentNow > 0}
        />
        <span className="text-[12px] text-ink-500">
          Manager view · {user.fullName}
        </span>
        <Link
          href="/dashboard/department/employees"
          className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-medium text-cyan-700 hover:text-cyan-800"
        >
          Manage team
          <Icon name="chevron-right" size={12} />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My team" value={kpis.employees} icon="users" tone="navy" hint={`${kpis.activeEmployees} active`} />
        <StatCard
          label="Records in range"
          value={kpis.eventsInRange}
          icon="activity"
          tone="cyan"
          spark={series.map((d) => d.events)}
        />
        <StatCard
          label="Active time"
          value={toHours(kpis.activeSeconds)}
          unit="hrs"
          icon="clock"
          tone="emerald"
          hint={`avg interval ${formatDuration(kpis.avgSessionSeconds)}`}
        />
        <StatCard
          label="Workstations online"
          value={`${kpis.onlineCameras}/${kpis.totalCameras}`}
          icon="camera"
          tone="amber"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            icon="chart"
            title="Department activity by day"
            description={`Records per day · ${range.from} → ${range.to}`}
          />
          <CardBody>
            {series.some((d) => d.events > 0) ? (
              <AreaChart data={series} label="Department records per day" height={232} />
            ) : (
              <EmptyState title="No activity in this range" compact />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon="activity"
            title="Time by classification"
            description="Recorded time across the department"
          />
          <CardBody>
            {distribution.length > 0 ? (
              <DonutChart
                data={distribution}
                total={totalRecorded}
                centerLabel="recorded"
                centerValue={formatDuration(totalRecorded)}
              />
            ) : (
              <EmptyState icon="activity" title="Nothing recorded yet" compact />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader
            icon="users"
            title="Team activity"
            description="Each person's recorded activity in range"
            action={
              <Link
                href="/dashboard/department/employees"
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-cyan-700 hover:text-cyan-800"
              >
                All employees
                <Icon name="chevron-right" size={12} />
              </Link>
            }
          />
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Recorded</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Active</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {employees.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[12px] text-ink-500">
                      No employees in your department.
                    </td>
                  </tr>
                )}
                {employees.slice(0, 8).map((e) => (
                  <tr key={e.employeeId} className="hover:bg-canvas/60">
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/dashboard/department/employees/${e.employeeId}`}
                        className="text-[12px] font-medium text-primary hover:text-cyan-700 hover:underline"
                      >
                        {e.fullName}
                      </Link>
                      <p className="text-[10.5px] text-ink-500">{e.jobTitle ?? "—"}</p>
                    </td>
                    <td className="px-4 py-2.5 text-[11.5px] tabular-nums text-ink-700">{e.eventsInRange}</td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-primary">{formatDuration(e.activeSeconds)}</td>
                    <td className="px-4 py-2.5 text-right text-[11px] text-ink-500">{e.lastSeenAt ? relativeTime(e.lastSeenAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </Card>

        <Card>
          <CardHeader
            icon="clock"
            title="Recently seen"
            description="Most recent recorded activity in your team"
          />
          <CardBody>
            {recentlySeen.length === 0 ? (
              <EmptyState icon="clock" title="No recent activity" compact />
            ) : (
              <ul className="space-y-3">
                {recentlySeen.map((e) => (
                  <li key={e.employeeId} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/department/employees/${e.employeeId}`}
                        className="truncate text-[12.5px] font-medium text-primary hover:text-cyan-700 hover:underline"
                      >
                        {e.fullName}
                      </Link>
                      <p className="truncate text-[10.5px] text-ink-500">{e.jobTitle ?? "—"}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-ink-500">
                      {relativeTime(e.lastSeenAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {busiest && (
              <p className="mt-4 border-t border-line pt-3 text-[11.5px] text-ink-500">
                Most recorded activity:{" "}
                <span className="font-medium text-primary">{busiest.fullName}</span> (
                {formatDuration(busiest.activeSeconds)} active)
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
