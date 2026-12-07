import type { Metadata } from "next";
import Link from "next/link";
import { requireScope } from "@/lib/guard";
import { parsePreset, resolveRange } from "@/lib/range";
import { getEmployee } from "@/lib/queries/employees";
import {
  getScopedKpis, getScopedDaily, getScopedDistribution, getScopedRecentEvents,
} from "@/lib/queries/scope-metrics";
import { StatCard } from "@/components/ui/StatCard";
import {
  Card, CardBody, CardHeader, EmptyState, PageHeader, StatusDot,
} from "@/components/ui/Surface";
import { AreaChart, DonutChart } from "@/components/ui/Charts";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { EventList } from "@/components/dashboard/EventList";
import { Icon } from "@/components/ui/Icon";
import { formatDuration, greetingTitle, relativeTime, toHours } from "@/lib/format";

export const metadata: Metadata = { title: "My dashboard" };
export const dynamic = "force-dynamic";

/**
 * The signed-in employee's own dashboard. Every query is constrained to the
 * session's own employee id, resolved on the server — the page never reads an
 * employee id from the URL.
 */
export default async function MyDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string }>;
}) {
  const { user, scope } = await requireScope("self:read", "/dashboard/me");
  const params = await searchParams;
  const range = resolveRange(parsePreset(params.preset) ?? "30d", params.from, params.to);
  if (scope.kind !== "self") return null; // guard guarantees "self"

  const [me, kpis, series, distribution, events] = await Promise.all([
    getEmployee(scope.employeeId),
    getScopedKpis(scope, range),
    getScopedDaily(scope, range),
    getScopedDistribution(scope, range),
    getScopedRecentEvents(scope, 6),
  ]);

  const totalRecorded = distribution.reduce((a, d) => a + d.seconds, 0);
  const activeShare = totalRecorded > 0 ? kpis.activeSeconds / totalRecorded : 0;
  const workstations = me?.cameras ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My workspace"
        title={greetingTitle(user.fullName)}
        description="Your personal activity summary. Only your own records are shown here."
        actions={<RangeFilter basePath="/dashboard/me" current={range} />}
      />

      {/* Status banner */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-5 py-4">
        <StatusDot
          online={kpis.presentNow > 0}
          label={kpis.presentNow > 0 ? "You are currently detected" : "No open session right now"}
          pulse={kpis.presentNow > 0}
        />
        <span className="text-[12px] text-ink-500">
          {me?.jobTitle ? `${me.jobTitle} · ` : ""}
          {me?.department ?? "—"}
        </span>
        {me?.lastSeenAt && (
          <span className="ml-auto text-[11.5px] text-ink-500">
            Last recorded activity {relativeTime(me.lastSeenAt)}
          </span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active time in range"
          value={toHours(kpis.activeSeconds)}
          unit="hrs"
          icon="clock"
          tone="emerald"
          hint={`avg interval ${formatDuration(kpis.avgSessionSeconds)}`}
        />
        <StatCard
          label="Activity records"
          value={kpis.eventsInRange}
          icon="activity"
          tone="navy"
          spark={series.map((d) => d.events)}
        />
        <StatCard
          label="Active share"
          value={`${Math.round(activeShare * 100)}%`}
          icon="chart"
          tone="cyan"
          hint={`of ${formatDuration(totalRecorded)} recorded`}
        />
        <StatCard
          label="My workstation"
          value={workstations.length}
          icon="camera"
          tone="amber"
          hint={workstations[0]?.name ?? "None assigned"}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            icon="chart"
            title="My activity by day"
            description={`Records per day · ${range.from} → ${range.to}`}
          />
          <CardBody>
            {series.some((d) => d.events > 0) ? (
              <AreaChart data={series} label="My records per day" height={232} />
            ) : (
              <EmptyState
                title="No activity in this range"
                description="Your activity appears here once a workstation records an interval."
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon="activity"
            title="How my time was classified"
            description="Recorded time by activity state"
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

      <Card className="overflow-hidden">
        <CardHeader
          icon="list"
          title="My recent activity"
          description="Your latest recorded intervals"
          action={
            <Link
              href="/dashboard/me/history"
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-cyan-700 hover:text-cyan-800"
            >
              Full history
              <Icon name="chevron-right" size={12} />
            </Link>
          }
        />
        <EventList
          events={events.map((e) => ({ ...e, employee: me?.fullName ?? "Me" }))}
          canSeeIdentity
          showEmployeeLink={false}
          emptyTitle="No activity recorded yet"
          emptyDescription="Your recorded activity will appear here."
        />
      </Card>

      <p className="text-center text-[11px] leading-relaxed text-ink-500">
        These figures describe what a workstation observed. They are
        informational and are not a performance assessment.
      </p>
    </div>
  );
}
