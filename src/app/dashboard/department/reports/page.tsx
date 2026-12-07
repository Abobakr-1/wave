import type { Metadata } from "next";
import Link from "next/link";
import { requireScope } from "@/lib/guard";
import { parsePreset, resolveRange } from "@/lib/range";
import { getReportRows, getReportSummary } from "@/lib/queries/reports";
import { listEmployees, listActivityTypes } from "@/lib/queries/employees";
import { Card, CardHeader, CardBody, EmptyState, PageHeader, Badge } from "@/components/ui/Surface";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { ReportExportButtons } from "@/components/dashboard/ReportExportButtons";
import { Icon } from "@/components/ui/Icon";
import { activityTone, formatDateTime, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Department reports" };
export const dynamic = "force-dynamic";

const PREVIEW_LIMIT = 50;

/**
 * The manager's department report. The scope constrains both the summary and the
 * detail to the manager's own department; an employee filter is only accepted
 * when it belongs to that department.
 */
export default async function DepartmentReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string; emp?: string; activity?: string }>;
}) {
  const { scope } = await requireScope("department:read", "/dashboard/department/reports");
  if (scope.kind !== "department") return null;

  const params = await searchParams;
  const range = resolveRange(parsePreset(params.preset) ?? "30d", params.from, params.to);
  const activityTypeId = params.activity ? Number(params.activity) : null;

  const employees = await listEmployees(range, { scope, sort: "name" });
  const candidate = params.emp ? Number(params.emp) : null;
  const employeeId = candidate && employees.some((e) => e.employeeId === candidate) ? candidate : null;

  const filters = { range, scope, employeeId, activityTypeId };
  const [{ rows }, summary, activities] = await Promise.all([
    getReportRows(filters),
    getReportSummary(filters),
    listActivityTypes(),
  ]);

  const preview = rows.slice(0, PREVIEW_LIMIT);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My team"
        title="Department reports"
        description="A summary of recorded activity across your department for the selected period."
        actions={<RangeFilter basePath="/dashboard/department/reports" current={range} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/dashboard/department"
          className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-500 hover:text-primary"
        >
          <Icon name="arrow-right" size={12} className="rotate-180" />
          Department overview
        </Link>
        <Badge tone="navy">{range.from} → {range.to}</Badge>
        <div className="ml-auto">
          <ReportExportButtons disabled={rows.length === 0} />
        </div>
      </div>

      <Card>
        <CardHeader
          icon="filter"
          title="Report scope"
          description="Filters always stay within your department."
        />
        <div className="p-4">
          <form className="flex flex-wrap items-end gap-3" action="/dashboard/department/reports">
            <input type="hidden" name="preset" value={range.preset} />
            <div>
              <label htmlFor="emp" className="mb-1 block text-[11px] font-medium text-ink-500">Employee</label>
              <select id="emp" name="emp" defaultValue={params.emp ?? ""} className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[12px] text-primary">
                <option value="">Everyone in my department</option>
                {employees.map((e) => (
                  <option key={e.employeeId} value={e.employeeId}>{e.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="activity" className="mb-1 block text-[11px] font-medium text-ink-500">Classification</label>
              <select id="activity" name="activity" defaultValue={params.activity ?? ""} className="h-9 rounded-lg border border-line bg-surface px-2.5 text-[12px] text-primary">
                <option value="">All classifications</option>
                {activities.map((a) => (
                  <option key={a.activityTypeId} value={a.activityTypeId}>{a.name}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="inline-flex h-9 items-center rounded-lg bg-navy-900 px-4 text-[12.5px] font-medium text-white hover:bg-navy-800">
              Apply
            </button>
          </form>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Records", value: String(summary.totals.events), icon: "activity" as const },
          { label: "Recorded time", value: formatDuration(summary.totals.seconds), icon: "clock" as const },
          { label: "People with activity", value: String(summary.totals.employees), icon: "users" as const },
        ].map((tile) => (
          <Card key={tile.label} className="flex items-center gap-3 p-4">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-tint text-secondary">
              <Icon name={tile.icon} size={16} />
            </span>
            <div>
              <p className="stat-value text-[19px] font-semibold leading-none text-primary">{tile.value}</p>
              <p className="mt-1 text-[11px] text-ink-500">{tile.label}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader icon="chart" title="Time by classification" description="Recorded time across your department" />
        <CardBody>
          {summary.byActivity.length === 0 ? (
            <EmptyState icon="activity" title="No activity in this range" compact />
          ) : (
            <ul className="space-y-2">
              {summary.byActivity.map((a) => {
                const total = summary.totals.seconds || 1;
                const pct = Math.round((a.seconds / total) * 100);
                return (
                  <li key={a.name}>
                    <div className="mb-1 flex items-baseline justify-between gap-3">
                      <span className="text-[12.5px] font-medium text-ink-700">{a.name}</span>
                      <span className="text-[11.5px] tabular-nums text-ink-500">{formatDuration(a.seconds)} · {pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-tint">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(pct, a.seconds > 0 ? 2 : 0)}%`, background: "var(--chart-line)" }} aria-hidden="true" />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          icon="list"
          title="Record detail"
          description={`${rows.length} records${rows.length > PREVIEW_LIMIT ? ` · showing first ${PREVIEW_LIMIT}` : ""}`}
        />
        {preview.length === 0 ? (
          <EmptyState icon="file" title="Nothing to report" compact />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Classification</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Started</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.map((row) => {
                  const tone = activityTone(row.activity);
                  return (
                    <tr key={row.eventId} className="hover:bg-canvas/60">
                      <td className="px-4 py-2.5 text-[12px] font-medium text-primary">{row.employee}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${tone.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                          {row.activity}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] text-ink-700">{formatDateTime(row.startTime)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-[11.5px] tabular-nums text-primary">
                        {row.endTime ? formatDuration(row.durationSeconds) : "—"}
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
