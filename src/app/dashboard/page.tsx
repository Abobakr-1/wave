import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { can, ROLE_LABEL } from "@/lib/roles";
import { parsePreset, resolveRange } from "@/lib/range";
import {
  getKpis, getDailySeries, getActivityDistribution, getRecentEvents,
} from "@/lib/queries/metrics";
import { getDeviceStatuses } from "@/lib/queries/devices";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusDot } from "@/components/ui/Surface";
import { DonutChart, AreaChart } from "@/components/ui/Charts";
import { Icon } from "@/components/ui/Icon";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { EventList } from "@/components/dashboard/EventList";
import { formatDate, formatDuration, formatNumber, greetingTitle, relativeTime, toHours } from "@/lib/format";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const user = await requirePermission("overview:read", "/dashboard");
  const params = await searchParams;
  const range = resolveRange(
    parsePreset(params.preset) ?? "30d",
    params.from,
    params.to,
  );

  const [kpis, series, distribution, events, devices] = await Promise.all([
    getKpis(range),
    getDailySeries(range),
    getActivityDistribution(range),
    getRecentEvents(7),
    getDeviceStatuses(),
  ]);

  const canSeeIdentity = can(user.role, "identity:read");
  const totalRecorded = distribution.reduce((acc, d) => acc + d.seconds, 0);

  // Real day-over-day comparison from adjacent slices of the daily series.
  const last7 = series.slice(-7);
  const prev7 = series.slice(-14, -7);
  const sum = (arr: typeof series) => arr.reduce((a, d) => a + d.events, 0);
  const recentWeek = sum(last7);
  const priorWeek = sum(prev7);
  const trendText =
    priorWeek === 0
      ? recentWeek > 0
        ? "new activity"
        : "no change"
      : `${Math.abs(Math.round(((recentWeek - priorWeek) / priorWeek) * 100))}% vs prior 7 days`;
  const trendDirection =
    priorWeek === 0
      ? "flat"
      : recentWeek > priorWeek
        ? "up"
        : recentWeek < priorWeek
          ? "down"
          : "flat";

  const offlineDevices = devices.filter((d) => !d.online);

  // Plain-language answers derived from the same recorded data as the charts.
  const activeShare = totalRecorded > 0 ? kpis.activeSecondsInRange / totalRecorded : 0;
  const daysWithData = series.filter((d) => d.events > 0).length;
  const avgActivePerEmployeeDay =
    daysWithData > 0 && kpis.totalEmployees > 0
      ? kpis.activeSecondsInRange / daysWithData / kpis.totalEmployees
      : 0;
  const activeDays = series.filter((d) => d.events > 0);
  const busiest = activeDays.reduce<typeof series[number] | null>(
    (best, day) => (best === null || day.activeSeconds > best.activeSeconds ? day : best),
    null,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace overview"
        title={greetingTitle(user.fullName)}
        description="A live snapshot of workplace activity for the selected period."
        actions={<RangeFilter basePath="/dashboard" current={range} />}
      />

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total employees"
          value={kpis.totalEmployees}
          icon="users"
          hint={`${kpis.activeEmployees} active`}
          tone="navy"
        />
        <StatCard
          label="Currently detected"
          value={kpis.presentNow}
          icon="eye"
          tone="cyan"
          hint={
            kpis.presentNow === 0
              ? "No one detected right now"
              : `of ${kpis.totalEmployees} enrolled`
          }
        />
        <StatCard
          label="Activities recorded"
          value={kpis.eventsInRange}
          icon="activity"
          tone="emerald"
          spark={series.map((d) => d.events)}
          trend={series.length >= 7 ? { direction: trendDirection, text: trendText } : undefined}
          hint={`${formatNumber(kpis.totalEvents)} all time`}
        />
        <StatCard
          label="Active time in range"
          value={toHours(kpis.activeSecondsInRange)}
          unit="hrs"
          icon="clock"
          tone="amber"
          hint={`avg session ${formatDuration(kpis.avgSessionSeconds)}`}
        />
      </div>

      {/* Plain-language summary — the same numbers, said in words */}
      <Card>
        <CardHeader
          icon="sparkles"
          title="What this range says"
          description="A plain reading of the recorded activity above"
        />
        <dl className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Recorded active time",
              value: `${toHours(kpis.activeSecondsInRange)} hrs`,
              hint:
                daysWithData > 0
                  ? `across ${daysWithData} day${daysWithData === 1 ? "" : "s"} with activity`
                  : "no days with activity yet",
            },
            {
              label: "Share of time active",
              value: totalRecorded > 0 ? `${Math.round(activeShare * 100)}%` : "—",
              hint: totalRecorded > 0 ? `of ${formatDuration(totalRecorded)} recorded` : "nothing recorded yet",
            },
            {
              label: "Per employee, per active day",
              value:
                avgActivePerEmployeeDay > 0
                  ? `${toHours(avgActivePerEmployeeDay)} hrs`
                  : "—",
              hint: `${kpis.totalEmployees} employee${kpis.totalEmployees === 1 ? "" : "s"} in scope`,
            },
            {
              label: "Busiest day",
              value: busiest ? formatDate(busiest.day) : "—",
              hint: busiest ? `${toHours(busiest.activeSeconds)} hrs active` : "no activity in range",
            },
          ].map((item) => (
            <div key={item.label} className="bg-surface px-5 py-4">
              <dt className="text-[11.5px] font-medium text-ink-500">{item.label}</dt>
              <dd className="stat-value mt-1 text-[20px] font-semibold leading-none text-primary">
                {item.value}
              </dd>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">{item.hint}</p>
            </div>
          ))}
        </dl>
      </Card>

      {/* Charts */}
      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader
            icon="chart"
            title="Daily activity volume"
            description={`Events per day · ${range.from} to ${range.to}`}
            action={
              <Link
                href="/dashboard/analytics"
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-cyan-700 hover:text-cyan-800"
              >
                Analytics
                <Icon name="chevron-right" size={12} />
              </Link>
            }
          />
          <CardBody>
            {series.some((d) => d.events > 0) ? (
              <AreaChart data={series} label="Events per day" height={232} />
            ) : (
              <EmptyState
                icon="chart"
                title="No activity in this range"
                description="Try a wider date range, or check that your workstations are reporting."
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon="activity"
            title="Activity distribution"
            description="How recorded time splits across activity states"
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
              <EmptyState
                icon="activity"
                title="No activity recorded yet"
                description="Activity appears here once a workstation records its first interval."
                compact
              />
            )}
          </CardBody>
        </Card>
      </div>

      {/* Events + device health */}
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader
            icon="list"
            title="Recent activity"
            description="The latest recorded activity across all workstations"
            action={
              <Link
                href="/dashboard/monitoring"
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-cyan-700 hover:text-cyan-800"
              >
                View timeline
                <Icon name="chevron-right" size={12} />
              </Link>
            }
          />
          <EventList
            events={events}
            canSeeIdentity={canSeeIdentity}
            emptyDescription="Recorded activity appears here as your workstations begin reporting."
          />
        </Card>

        <Card>
          <CardHeader
            icon="device"
            title="Workstation status"
            description={`${kpis.onlineCameras} of ${kpis.totalCameras} workstations online`}
            action={
              can(user.role, "devices:read") ? (
                <Link
                  href="/dashboard/devices"
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-cyan-700 hover:text-cyan-800"
                >
                  Devices
                  <Icon name="chevron-right" size={12} />
                </Link>
              ) : undefined
            }
          />
          {devices.length === 0 ? (
            <EmptyState
              icon="camera"
              title="No devices registered"
              description="Add a workstation before activity can be recorded."
              compact
            />
          ) : (
            <ul className="divide-y divide-line">
              {devices.slice(0, 5).map((device) => (
                <li key={device.cameraId} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium text-primary">
                      {device.name}
                    </p>
                    <p className="mt-0.5 truncate text-[10.5px] text-ink-500">
                      {device.location ?? "Unassigned location"} · seen{" "}
                      {relativeTime(device.lastSeenAt)}
                    </p>
                  </div>
                  <StatusDot
                    online={device.online}
                    label={device.online ? "Online" : "Offline"}
                    pulse={device.online}
                  />
                </li>
              ))}
            </ul>
          )}

          {offlineDevices.length > 0 && (
            <div className="border-t border-line bg-amber-50/60 px-5 py-3">
              <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-amber-900">
                <Icon name="alert" size={13} className="mt-0.5 shrink-0" />
                {offlineDevices.length} workstation{offlineDevices.length === 1 ? " has" : "s have"}{" "}
                not reported recently. Activity may be under-recorded.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Workstation and activity detail */}
      <div className="grid gap-5 md:grid-cols-3">
        {[
          {
            title: "Workstations reporting",
            icon: "camera" as const,
            value: `${kpis.onlineCameras}/${kpis.totalCameras}`,
            label: "workstations reporting",
            detail: "Workstations that reported within the last 15 minutes.",
          },
          {
            title: "Last recorded event",
            icon: "clock" as const,
            value: kpis.lastEventAt ? relativeTime(kpis.lastEventAt) : "none",
            label: "most recent activity",
            detail: kpis.lastEventAt
              ? "When the most recent activity was recorded."
              : "No activity has been recorded yet.",
          },
          {
            title: "Away time in range",
            icon: "eye" as const,
            value: `${toHours(kpis.awaySecondsInRange)}h`,
            label: "classified as away",
            detail: "Total time recorded as Away in this period.",
          },
        ].map((tile) => (
          <Card key={tile.title} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-ink-500">{tile.title}</p>
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-tint text-secondary">
                <Icon name={tile.icon} size={15} />
              </span>
            </div>
            <p className="stat-value mt-2 text-[22px] font-semibold text-primary">
              {tile.value}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-500">{tile.label}</p>
            <p className="mt-2.5 border-t border-line pt-2.5 text-[11px] leading-relaxed text-ink-500">
              {tile.detail}
            </p>
          </Card>
        ))}
      </div>

      {/* Role note */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-5 py-4">
        <Badge tone="navy" dot>
          {ROLE_LABEL[user.role]} view
        </Badge>
        <p className="flex-1 text-[12px] leading-relaxed text-ink-500">
          {canSeeIdentity
            ? "You can view employee identities in activity records."
            : "Employee names are hidden for your role; records are shown without them."}
        </p>
        {can(user.role, "reports:read") && (
          <ButtonLink href="/dashboard/reports" variant="secondary" size="sm" icon="download">
            Reports
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
