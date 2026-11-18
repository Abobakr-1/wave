import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { resolveRange, type RangePreset } from "@/lib/range";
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
import { formatDuration, formatNumber, greetingTitle, relativeTime, toHours } from "@/lib/format";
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
    (params.preset as RangePreset) ?? "30d",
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace overview"
        title={greetingTitle(user.fullName)}
        description="Every figure below is aggregated from the activity event table for the selected range."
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
              ? "No open activity session"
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
                description="Adjust the date range, or verify that the capture service is running and writing events."
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon="activity"
            title="Activity distribution"
            description="Share of recorded time by classification"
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
                title="Nothing classified yet"
                description="Classifications appear once the vision service commits its first interval."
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
            description="Latest recorded intervals across all devices"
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
            emptyDescription="Once the ESP32-CAM and sensors record a presence session, the intervals appear here."
          />
        </Card>

        <Card>
          <CardHeader
            icon="device"
            title="Device health"
            description={`${kpis.onlineCameras} of ${kpis.totalCameras} cameras online`}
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
              description="Register an ESP32-CAM to begin recording activity."
              compact
            />
          ) : (
            <ul className="divide-y divide-line">
              {devices.slice(0, 5).map((device) => (
                <li key={device.cameraId} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium text-navy-900">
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
                {offlineDevices.length} device{offlineDevices.length === 1 ? " has" : "s have"}{" "}
                not reported recently. Activity may be under-recorded.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Sensor + camera status detail */}
      <div className="grid gap-5 md:grid-cols-3">
        {[
          {
            title: "Camera capture",
            icon: "camera" as const,
            value: `${kpis.onlineCameras}/${kpis.totalCameras}`,
            label: "cameras reporting",
            detail: "Derived from device status and last heartbeat within 15 minutes.",
          },
          {
            title: "Last recorded event",
            icon: "clock" as const,
            value: kpis.lastEventAt ? relativeTime(kpis.lastEventAt) : "none",
            label: "most recent interval",
            detail: kpis.lastEventAt
              ? "Timestamp of the newest row in activity_event."
              : "No activity has ever been recorded in this database.",
          },
          {
            title: "Away time in range",
            icon: "eye" as const,
            value: `${toHours(kpis.awaySecondsInRange)}h`,
            label: "classified as away",
            detail: "Sum of durations where the classification was Away.",
          },
        ].map((tile) => (
          <Card key={tile.title} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-ink-500">{tile.title}</p>
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-navy-50 text-navy-700">
                <Icon name={tile.icon} size={15} />
              </span>
            </div>
            <p className="stat-value mt-2 text-[22px] font-semibold text-navy-900">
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
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-5 py-4">
        <Badge tone="navy" dot>
          {user.role === "admin" ? "Administrator view" : user.role === "analyst" ? "Analyst view" : "Viewer view"}
        </Badge>
        <p className="flex-1 text-[12px] leading-relaxed text-ink-500">
          {canSeeIdentity
            ? "You can view employee identities in activity records."
            : "Employee identities are withheld for your role; records are shown by internal ID."}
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