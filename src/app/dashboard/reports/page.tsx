import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { resolveRange, type RangePreset } from "@/lib/range";
import { getReportRows, getReportSummary } from "@/lib/queries/reports";
import { listEmployees, listDepartments, listActivityTypes } from "@/lib/queries/employees";
import { PageHeader, Card, CardHeader, EmptyState, Badge } from "@/components/ui/Surface";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { ReportActions } from "@/components/dashboard/ReportActions";
import { StatCard } from "@/components/ui/StatCard";
import { Icon } from "@/components/ui/Icon";
import { activityTone, formatDateTime, formatDuration, toHours } from "@/lib/format";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const PREVIEW_LIMIT = 50;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    emp?: string;
    dept?: string;
    activity?: string;
    preset?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const user = await requirePermission("reports:read", "/dashboard/reports");
  const params = await searchParams;

  const range = resolveRange((params.preset as RangePreset) ?? "30d", params.from, params.to);
  const employeeId = params.emp ? Number(params.emp) : null;
  const departmentId = params.dept ? Number(params.dept) : null;
  const activityTypeId = params.activity ? Number(params.activity) : null;

  const filters = { range, employeeId, departmentId, activityTypeId };

  const [{ rows, truncated }, summary, employees, departments, activities] = await Promise.all([
    getReportRows(filters),
    getReportSummary(filters),
    listEmployees(range, { sort: "name" }),
    listDepartments(),
    listActivityTypes(),
  ]);

  const canExport = can(user.role, "reports:export");
  const preview = rows.slice(0, PREVIEW_LIMIT);
  const totalDuration = summary.totals.seconds;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Exports"
        title="Reports"
        description="Build a filtered report from recorded activity, then export it as CSV for analysis or as a paginated PDF for review."
        actions={<RangeFilter basePath="/dashboard/reports" current={range} />}
      />

      <Card>
        <CardHeader
          icon="filter"
          title="Report scope"
          description="Filters apply to the preview, the CSV and the PDF identically."
          action={<Badge tone="navy">{range.from} → {range.to}</Badge>}
        />
        <div className="p-4">
          <ReportActions
            employees={employees.map((e) => ({
              value: String(e.employeeId),
              label: e.fullName,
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
            }}
            canExport={canExport}
            previewCount={rows.length}
          />
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Records in report" value={summary.totals.events} icon="list" tone="navy" />
        <StatCard
          label="Total recorded time"
          value={toHours(totalDuration)}
          unit="hrs"
          icon="clock"
          tone="emerald"
          hint={formatDuration(totalDuration)}
        />
        <StatCard label="Employees represented" value={summary.totals.employees} icon="users" tone="cyan" />
        <StatCard label="Devices represented" value={summary.totals.devices} icon="camera" tone="amber" />
      </div>

      {truncated && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Icon name="alert" size={15} className="mt-0.5 shrink-0 text-amber-700" />
          <p className="text-[12px] leading-relaxed text-amber-900">
            This selection exceeds 20,000 records. Exports are truncated at that limit;
            narrow the date range to produce a complete file.
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader icon="activity" title="Summary by classification" description="Recorded time per classification" />
          {summary.byActivity.length === 0 ? (
            <EmptyState icon="activity" title="No records in range" compact />
          ) : (
            <ul className="divide-y divide-line">
              {summary.byActivity.map((item) => {
                const tone = activityTone(item.name);
                const share = totalDuration > 0 ? (item.seconds / totalDuration) * 100 : 0;
                return (
                  <li key={item.name} className="flex items-center gap-3 px-5 py-2.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />
                    <span className="min-w-0 flex-1 truncate text-[12px] text-ink-700">
                      {item.name}
                    </span>
                    <span className="text-[11px] tabular-nums text-ink-500">{item.events} events</span>
                    <span className="w-14 text-right text-[11px] tabular-nums text-navy-900">
                      {formatDuration(item.seconds)}
                    </span>
                    <span className="w-12 text-right text-[10.5px] tabular-nums text-slate-400">
                      {share.toFixed(0)}%
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader icon="building" title="Summary by department" description="Recorded time per department" />
          {summary.byDepartment.length === 0 ? (
            <EmptyState icon="building" title="No records in range" compact />
          ) : (
            <ul className="divide-y divide-line">
              {summary.byDepartment.map((item) => (
                <li key={item.name} className="flex items-center gap-3 px-5 py-2.5">
                  <Icon name="building" size={13} className="shrink-0 text-ink-500" />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink-700">{item.name}</span>
                  <span className="text-[11px] tabular-nums text-ink-500">{item.events} events</span>
                  <span className="w-16 text-right text-[11px] tabular-nums text-navy-900">
                    {formatDuration(item.seconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          icon="file"
          title="Record preview"
          description={
            rows.length > PREVIEW_LIMIT
              ? `Showing the first ${PREVIEW_LIMIT} of ${rows.length} records — exports include all of them`
              : `${rows.length} record${rows.length === 1 ? "" : "s"} in this report`
          }
          action={<Badge tone="navy">{rows.length}</Badge>}
        />
        {preview.length === 0 ? (
          <EmptyState
            icon="file"
            title="Nothing to report"
            description="No activity matches the selected filters. Adjust the range or clear a filter."
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Classification</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Started</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Ended</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">Device</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wide text-ink-500">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.map((row) => {
                  const tone = activityTone(row.activity);
                  return (
                    <tr key={row.eventId} className="hover:bg-canvas/60">
                      <td className="px-4 py-2 text-[11.5px] font-medium text-navy-900">
                        {row.employee}
                        {row.department && (
                          <span className="ml-1.5 text-[10px] font-normal text-ink-500">
                            {row.department}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ${tone.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                          {row.activity}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-[10.5px] text-ink-700">
                        {formatDateTime(row.startTime)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-[10.5px] text-ink-500">
                        {row.endTime ? formatDateTime(row.endTime) : "in progress"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-[10.5px] text-ink-500">
                        {row.camera}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right text-[10.5px] tabular-nums text-navy-900">
                        {formatDuration(row.durationSeconds)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="rounded-xl border border-line bg-white px-5 py-4">
        <p className="text-[11.5px] leading-relaxed text-ink-500">
          <strong className="font-semibold text-navy-900">Report contents.</strong> Exports
          contain event identifiers, employee names, departments, classifications, device
          names, timestamps and durations. No image or video data exists in the system
          to export. Every export is recorded in the audit log with the requesting user.
        </p>
      </div>
    </div>
  );
}