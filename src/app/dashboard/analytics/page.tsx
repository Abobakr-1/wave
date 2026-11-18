import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { resolveRange, type RangePreset } from "@/lib/range";
import {
  getKpis, getDailySeries, getActivityDistribution, getDepartmentStats,
  getHourlyHeat,
} from "@/lib/queries/metrics";
import { PageHeader, Card, CardHeader, CardBody, EmptyState, Badge } from "@/components/ui/Surface";
import { StatCard } from "@/components/ui/StatCard";
import { AreaChart, DonutChart, BarChart, HourHeatmap } from "@/components/ui/Charts";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { formatDuration, formatNumber, hourLabel, toHours } from "@/lib/format";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  await requirePermission("analytics:read", "/dashboard/analytics");
  const params = await searchParams;
  const range = resolveRange((params.preset as RangePreset) ?? "30d", params.from, params.to);

  const [kpis, series, distribution, departments, hourly] = await Promise.all([
    getKpis(range),
    getDailySeries(range),
    getActivityDistribution(range),
    getDepartmentStats(range),
    getHourlyHeat(range),
  ]);

  const totalRecorded = distribution.reduce((a, d) => a + d.seconds, 0);
  const daysWithData = series.filter((d) => d.events > 0).length;
  const avgPerActiveDay = daysWithData > 0 ? Math.round(kpis.eventsInRange / daysWithData) : 0;
  const busiestHour = hourly.reduce(
    (best, cur) => (cur.events > best.events ? cur : best),
    { hour: 0, events: 0 },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Insight"
        title="Analytics"
        description="Aggregations computed directly from recorded activity intervals. Change the range to recompute every panel."
        actions={<RangeFilter basePath="/dashboard/analytics" current={range} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Activities recorded"
          value={kpis.eventsInRange}
          icon="activity"
          tone="navy"
          spark={series.map((d) => d.events)}
        />
        <StatCard
          label="Active time"
          value={toHours(kpis.activeSecondsInRange)}
          unit="hrs"
          icon="clock"
          tone="emerald"
          hint={`${formatDuration(kpis.activeSecondsInRange)} total`}
        />
        <StatCard
          label="Avg per active day"
          value={avgPerActiveDay}
          icon="chart"
          tone="cyan"
          hint={`${daysWithData} day${daysWithData === 1 ? "" : "s"} with activity`}
        />
        <StatCard
          label="Peak hour"
          value={busiestHour.events > 0 ? hourLabel(busiestHour.hour) : "—"}
          icon="clock"
          tone="amber"
          hint={
            busiestHour.events > 0
              ? `${formatNumber(busiestHour.events)} events at peak`
              : "No activity recorded"
          }
        />
      </div>

      <Card>
        <CardHeader
          icon="chart"
          title="Daily activity trend"
          description={`Events per day · ${range.from} → ${range.to}`}
          action={<Badge tone="navy">{daysWithData} active days</Badge>}
        />
        <CardBody>
          {series.some((d) => d.events > 0) ? (
            <AreaChart data={series} label="Events per day" height={250} />
          ) : (
            <EmptyState
              icon="chart"
              title="No activity in this range"
              description="Widen the date range to include days with recorded events."
            />
          )}
        </CardBody>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            icon="activity"
            title="Activity distribution"
            description="Recorded time by classification"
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
              <EmptyState icon="activity" title="Nothing classified in range" compact />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon="clock"
            title="Hour-of-day concentration"
            description="When activity is recorded during the day"
          />
          <CardBody>
            {hourly.some((h) => h.events > 0) ? (
              <>
                <HourHeatmap data={hourly} />
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wide text-ink-500">Busiest</p>
                    <p className="mt-0.5 text-[12.5px] font-semibold text-navy-900">
                      {hourLabel(busiestHour.hour)} · {formatNumber(busiestHour.events)} events
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wide text-ink-500">Quietest active hour</p>
                    <p className="mt-0.5 text-[12.5px] font-semibold text-navy-900">
                      {(() => {
                        const active = hourly.filter((h) => h.events > 0);
                        if (active.length === 0) return "—";
                        const min = active.reduce((a, b) => (b.events < a.events ? b : a));
                        return `${hourLabel(min.hour)} · ${formatNumber(min.events)} events`;
                      })()}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState icon="clock" title="No hourly data" compact />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader
            icon="chart"
            title="Department comparison"
            description="Active seconds recorded per department in range"
          />
          <CardBody>
            {departments.some((d) => d.activeSeconds > 0) ? (
              <BarChart
                horizontal
                data={departments.map((d) => ({
                  label: d.department,
                  value: Math.round(d.activeSeconds / 60),
                  secondary: `${d.employees} employees`,
                }))}
                valueLabel="min"
              />
            ) : (
              <EmptyState
                icon="building"
                title="No department activity"
                description="Departments appear once their employees have recorded intervals."
                compact
              />
            )}
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            icon="building"
            title="Department detail"
            description="Employees, events and active time"
          />
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[420px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Department</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">People</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Events</th>
                  <th scope="col" className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {departments.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[12px] text-ink-500">
                      No departments defined.
                    </td>
                  </tr>
                )}
                {departments.map((d) => (
                  <tr key={d.depId} className="hover:bg-canvas/60">
                    <td className="px-4 py-2.5 text-[12px] font-medium text-navy-900">
                      {d.department}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">
                      {d.employees}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-ink-700">
                      {formatNumber(d.events)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[11.5px] tabular-nums text-navy-900">
                      {formatDuration(d.activeSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          icon="clock"
          title="Active minutes per day"
          description="Total duration classified as Active, by day"
        />
        <CardBody>
          {series.some((d) => d.activeSeconds > 0) ? (
            <BarChart
              data={series.map((d) => ({
                label: d.day.slice(5),
                value: Math.round(d.activeSeconds / 60),
              }))}
              valueLabel="min"
              height={190}
            />
          ) : (
            <EmptyState icon="clock" title="No active time recorded" compact />
          )}
        </CardBody>
      </Card>

      <p className="text-center text-[11px] leading-relaxed text-ink-500">
        All figures are computed from activity intervals recorded by the camera and
        sensors. They describe observed presence, not performance.
      </p>
    </div>
  );
}