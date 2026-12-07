import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { parsePreset, resolveRange } from "@/lib/range";
import {
  getDatasetProfile, getEmployeeAnalysis, getDepartmentAnalysis,
  getWeekdayPattern, getSessionBuckets, getHourlyAnalysis,
  getDailyAnalysis, getDataQuality,
} from "@/lib/queries/analysis";
import { PageHeader, Card, CardHeader, CardBody, EmptyState, Badge } from "@/components/ui/Surface";
import { StatCard } from "@/components/ui/StatCard";
import { AreaChart, BarChart, DonutChart, HourHeatmap } from "@/components/ui/Charts";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import {
  colorAt, formatDateTime, formatDuration, formatNumber,
  formatPercent, hourLabel, toHours,
} from "@/lib/format";

export const metadata: Metadata = { title: "Data analysis" };
export const dynamic = "force-dynamic";

/** Tone a data-integrity tile red when it reports a non-zero problem count. */
function integrityValueClass(flagged: boolean, value: string): string {
  const isProblem = flagged && Number(value.replace(/[^\d]/g, "")) > 0;
  return `mt-1 text-[15px] font-semibold tabular-nums ${isProblem ? "text-amber-700" : "text-primary"}`;
}

export default async function AnalysisPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const user = await requirePermission("analytics:read", "/dashboard/analysis");
  const params = await searchParams;
  const range = resolveRange(parsePreset(params.preset) ?? "30d", params.from, params.to);
  const canSeeIdentity = can(user.role, "identity:read");

  const [profile, employees, departments, weekdays, buckets, hourly, daily, quality] =
    await Promise.all([
      getDatasetProfile(range),
      getEmployeeAnalysis(range),
      getDepartmentAnalysis(range),
      getWeekdayPattern(range),
      getSessionBuckets(range),
      getHourlyAnalysis(range),
      getDailyAnalysis(range),
      getDataQuality(range),
    ]);

  const nameFor = (a: { employeeId: number; fullName: string }) =>
    canSeeIdentity ? a.fullName : `Employee #${a.employeeId}`;

  const totalRecorded =
    profile.activeSeconds + profile.notLookingSeconds + profile.awaySeconds;
  const activeShare = totalRecorded > 0 ? profile.activeSeconds / totalRecorded : 0;
  const daysWithData = daily.filter((d) => d.events > 0).length;
  const peopleActive = profile.activeEmployeesInRange || employees.length;
  const avgEventsPerActiveDay =
    daysWithData > 0 ? Math.round(profile.eventsInRange / daysWithData) : 0;
  const avgActivePerPersonPerDay =
    peopleActive > 0 && daysWithData > 0
      ? profile.activeSeconds / peopleActive / daysWithData
      : 0;

  const distribution = [
    { name: "Active", seconds: profile.activeSeconds, events: 0 },
    { name: "Not Looking at Screen", seconds: profile.notLookingSeconds, events: 0 },
    { name: "Away", seconds: profile.awaySeconds, events: 0 },
  ].filter((d) => d.seconds > 0);

  const openInRange = quality.openEvents;
  const bucketRows = [
    ...buckets.map((b) => ({ label: b.label, value: b.count })),
    ...(openInRange > 0 ? [{ label: "Open / in progress", value: openInRange }] : []),
  ];

  const qualityContaminated = quality.unmatched > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dataset"
        title="Data analysis"
        description="A profile of the employee activity recorded in the database: coverage, people, departments and time patterns. Every figure is an aggregate of stored rows — nothing is simulated."
        actions={<RangeFilter basePath="/dashboard/analysis" current={range} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Records analysed"
          value={profile.eventsInRange}
          icon="database"
          tone="navy"
          hint={`${formatNumber(profile.eventsAllTime)} in database overall`}
        />
        <StatCard
          label="People active"
          value={peopleActive}
          icon="users"
          tone="cyan"
          hint={`${profile.employeesTotal} employees on record`}
        />
        <StatCard
          label="Days covered"
          value={profile.daysCovered}
          icon="clock"
          tone="emerald"
          hint={daysWithData > 0 ? `${avgEventsPerActiveDay} records / active day` : "No activity in range"}
        />
        <StatCard
          label="Active time share"
          value={formatPercent(activeShare * 100, 1)}
          icon="activity"
          tone="amber"
          hint={`${toHours(profile.activeSeconds)} hrs classified Active`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Activity volume by day"
            description={`Records per calendar day · ${range.from} → ${range.to}`}
            icon="chart"
            action={<Badge tone="navy">{daysWithData} active days</Badge>}
          />
          <CardBody>
            {daily.some((d) => d.events > 0) ? (
              <AreaChart
                data={daily.map((d) => ({ day: d.day, events: d.events, activeSeconds: d.activeSeconds }))}
                label="Records per day"
                height={250}
              />
            ) : (
              <EmptyState
                title="No activity in this range"
                description="Widen the date range to include days with recorded events."
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="State distribution"
            description="Recorded time by activity classification"
            icon="activity"
          />
          <CardBody>
            {distribution.length > 0 ? (
              <DonutChart
                data={distribution}
                total={totalRecorded}
                centerLabel="recorded time"
                centerValue={formatDuration(totalRecorded)}
              />
            ) : (
              <EmptyState icon="activity" title="Nothing recorded in range" compact />
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Dataset coverage"
          description="People, devices and the span of records in the selected range."
          icon="database"
        />
        <CardBody>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
            {[
              { k: "Employees (total)", v: formatNumber(profile.employeesTotal) },
              { k: "Employees active (status)", v: formatNumber(profile.employeesActive) },
              { k: "People with activity in range", v: formatNumber(peopleActive) },
              { k: "Departments", v: formatNumber(profile.departments) },
              { k: "Workstations", v: formatNumber(profile.cameras) },
              { k: "Workstations online", v: formatNumber(profile.camerasOnline) },
              { k: "First record in range", v: profile.firstEventAt ? formatDateTime(profile.firstEventAt) : "—" },
              { k: "Last record in range", v: profile.lastEventAt ? formatDateTime(profile.lastEventAt) : "—" },
              { k: "Average interval", v: formatDuration(profile.avgSessionSeconds) },
              { k: "Active time / person / day", v: formatDuration(Math.round(avgActivePerPersonPerDay)) },
            ].map((item) => (
              <div key={item.k}>
                <dt className="text-[11px] uppercase tracking-wide text-ink-500">{item.k}</dt>
                <dd className="mt-1 text-[13.5px] font-medium text-primary">{item.v}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Day-of-week pattern"
            description="When activity is recorded across the working week"
            icon="chart"
          />
          <CardBody>
            {weekdays.some((d) => d.events > 0) ? (
              <BarChart
                data={weekdays.map((d) => ({
                  label: d.label,
                  value: d.events,
                  secondary: formatDuration(d.totalSeconds),
                }))}
                valueLabel="records"
                height={210}
              />
            ) : (
              <EmptyState icon="chart" title="No weekly pattern yet" compact />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Interval length"
            description="How long each recorded activity segment lasts"
            icon="clock"
          />
          <CardBody>
            {bucketRows.some((b) => b.value > 0) ? (
              <BarChart data={bucketRows} valueLabel="intervals" height={210} />
            ) : (
              <EmptyState icon="clock" title="No intervals recorded" compact />
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Hour-of-day concentration"
          description="Records by hour of day across the whole range"
          icon="clock"
        />
        <CardBody>
          {hourly.some((h) => h.events > 0) ? (
            <>
              <HourHeatmap data={hourly.map((h) => ({ hour: h.hour, events: h.events }))} />
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-3">
                {(() => {
                  const active = hourly.filter((h) => h.events > 0);
                  const busiest = active.reduce((a, b) => (b.events > a.events ? b : a), { hour: 0, events: 0, totalSeconds: 0 });
                  const quietest = active.reduce((a, b) => (b.events < a.events ? b : a), busiest);
                  return (
                    <>
                      <div>
                        <p className="text-[10.5px] uppercase tracking-wide text-ink-500">Busiest hour</p>
                        <p className="mt-0.5 text-[12.5px] font-semibold text-primary">
                          {hourLabel(busiest.hour)} · {formatNumber(busiest.events)} records
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] uppercase tracking-wide text-ink-500">Quietest active hour</p>
                        <p className="mt-0.5 text-[12.5px] font-semibold text-primary">
                          {hourLabel(quietest.hour)} · {formatNumber(quietest.events)} records
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] uppercase tracking-wide text-ink-500">Peak hour volume</p>
                        <p className="mt-0.5 text-[12.5px] font-semibold text-primary">
                          {formatDuration(busiest.totalSeconds)}
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>
            </>
          ) : (
            <EmptyState icon="clock" title="No hourly data" compact />
          )}
        </CardBody>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader
            title="Department comparison"
            description="Recorded time per department in range"
            icon="building"
          />
          <CardBody>
            {departments.some((d) => d.totalSeconds > 0) ? (
              <BarChart
                horizontal
                data={departments.map((d) => ({
                  label: d.department,
                  value: Math.round(d.totalSeconds / 60),
                  secondary: `${d.employees} employees · ${formatDuration(d.activeSeconds)} active`,
                }))}
                valueLabel="min"
              />
            ) : (
              <EmptyState
                icon="building"
                title="No department activity"
                description="Departments appear once their employees have recorded activity."
                compact
              />
            )}
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Department detail"
            description="People, records and average time per person"
            icon="building"
          />
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[460px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Department</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">People</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Records</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Recorded</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Avg / person</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {departments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-[12px] text-ink-500">
                      No departments defined.
                    </td>
                  </tr>
                )}
                {departments.map((d) => (
                  <tr key={d.department} className="hover:bg-canvas/60">
                    <td className="px-4 py-2.5 text-[12px] font-medium text-primary">{d.department}</td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">{d.employees}</td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">{formatNumber(d.events)}</td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">{formatDuration(d.totalSeconds)}</td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-primary">{formatDuration(d.avgPerEmployeeSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="Per-employee breakdown"
          description={
            canSeeIdentity
              ? "Recorded activity for every person with data in range, busiest first."
              : "Recorded activity per person. Identities are hidden for your role."
          }
          icon="users"
          action={<Badge tone="navy">{employees.length} people</Badge>}
        />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th scope="col" className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                <th scope="col" className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Department</th>
                <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Records</th>
                <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Days</th>
                <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Recorded</th>
                <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Active</th>
                <th scope="col" className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Active share</th>
                <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Last seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {employees.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[12px] text-ink-500">
                    No employee activity recorded in this range.
                  </td>
                </tr>
              )}
              {employees.map((a, i) => (
                <tr key={a.employeeId} className="hover:bg-canvas/60">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white"
                        style={{ background: colorAt(i) }}
                        aria-hidden="true"
                      >
                        {a.employeeId}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium text-primary">{nameFor(a)}</p>
                        {a.jobTitle && canSeeIdentity && (
                          <p className="truncate text-[10.5px] text-ink-500">{a.jobTitle}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-[11.5px] text-ink-700">{a.department}</td>
                  <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">{formatNumber(a.events)}</td>
                  <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">{a.daysActive}</td>
                  <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">{formatDuration(a.totalSeconds)}</td>
                  <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-emerald-700">{formatDuration(a.activeSeconds)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-2">
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-tint">
                        <span
                          className="block h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.round(a.activeShare * 100)}%` }}
                        />
                      </span>
                      <span className="w-9 text-right text-[11px] tabular-nums text-ink-500">
                        {formatPercent(a.activeShare * 100)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right text-[11px] text-ink-500">
                    {a.lastSeenAt ? formatDateTime(a.lastSeenAt) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Data integrity"
          description="Checks over the recorded intervals themselves — data-entry quality, not the people monitored."
          icon="shield"
          action={
            qualityContaminated ? (
              <Badge tone="warning" dot>{formatNumber(quality.unmatched)} to review</Badge>
            ) : (
              <Badge tone="success" dot>No issues detected</Badge>
            )
          }
        />
        <CardBody>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { k: "Records in range", v: formatNumber(quality.eventsInRange) },
              { k: "Closed intervals", v: formatNumber(quality.closedEvents) },
              { k: "Open (in progress)", v: formatNumber(quality.openEvents) },
              { k: "Inverted intervals", v: formatNumber(quality.invertedIntervals), bad: true },
              { k: "Duration mismatches", v: formatNumber(quality.durationMismatches), bad: true },
              { k: "Missing durations", v: formatNumber(quality.nullDurationClosed), bad: true },
            ].map((item) => (
              <div key={item.k} className="rounded-lg border border-line bg-canvas/50 p-3">
                <p className="text-[10.5px] uppercase tracking-wide text-ink-500">{item.k}</p>
                <p className={integrityValueClass(Boolean(item.bad), item.v)}>{item.v}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[12px] leading-relaxed text-ink-500">
            <span className="font-medium text-ink-700">Inverted intervals</span> have an end time before
            their start time. <span className="font-medium text-ink-700">Duration mismatches</span> have a
            stored duration that disagrees with <code className="rounded bg-canvas px-1 py-0.5 text-[11px]">end − start</code>.
            These are properties of how events were recorded; the dashboards use the stored duration.
          </p>
        </CardBody>
      </Card>

      <p className="text-center text-[11px] leading-relaxed text-ink-500">
        All figures are computed from recorded workplace activity. They describe
        observed presence, not performance.
      </p>
    </div>
  );
}
