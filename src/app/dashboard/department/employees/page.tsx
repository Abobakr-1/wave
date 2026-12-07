import type { Metadata } from "next";
import Link from "next/link";
import { requireScope } from "@/lib/guard";
import { parsePreset, resolveRange } from "@/lib/range";
import { listDepartments, listEmployees } from "@/lib/queries/employees";
import { Card, CardHeader, EmptyState, PageHeader, Badge } from "@/components/ui/Surface";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { Icon } from "@/components/ui/Icon";
import { formatDuration, relativeTime } from "@/lib/format";

export const metadata: Metadata = { title: "My department employees" };
export const dynamic = "force-dynamic";

/**
 * The manager's employee list. The department is taken from the session scope,
 * so the list can only contain the manager's own team.
 */
export default async function DepartmentEmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string; from?: string; to?: string; q?: string }>;
}) {
  const { scope } = await requireScope("department:read", "/dashboard/department/employees");
  if (scope.kind !== "department") return null;

  const params = await searchParams;
  const range = resolveRange(parsePreset(params.preset) ?? "30d", params.from, params.to);
  const search = params.q?.slice(0, 100) || undefined;

  const [departments, employees] = await Promise.all([
    listDepartments(scope),
    listEmployees(range, { scope, search, sort: "activity" }),
  ]);
  const department = departments[0];
  const activeCount = employees.filter((e) => e.status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My team"
        title={department?.name ?? "Department employees"}
        description="Everyone in your department and what they have recorded in the selected period."
        actions={<RangeFilter basePath="/dashboard/department/employees" current={range} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/dashboard/department"
          className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-500 hover:text-primary"
        >
          <Icon name="arrow-right" size={12} className="rotate-180" />
          Department overview
        </Link>
        <Badge tone="navy">{employees.length} employees</Badge>
        <span className="text-[11.5px] text-ink-500">{activeCount} active</span>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          icon="users"
          title="Team directory"
          description={`Activity counts for ${range.from} → ${range.to}`}
        />
        {employees.length === 0 ? (
          <EmptyState
            icon="users"
            title="No employees found"
            description="Your department has no employees matching this range or search."
            compact
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Job title</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Records</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Active</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Status</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {employees.map((e) => (
                  <tr key={e.employeeId} className="hover:bg-canvas/60">
                    <td className="px-4 py-3">
                      <Link
                        href={`/dashboard/department/employees/${e.employeeId}`}
                        className="text-[12.5px] font-semibold text-primary hover:text-cyan-700 hover:underline"
                      >
                        {e.fullName}
                      </Link>
                      {e.email && <p className="text-[10.5px] text-ink-500">{e.email}</p>}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-ink-700">{e.jobTitle ?? "—"}</td>
                    <td className="px-4 py-3 text-right text-[12px] tabular-nums text-ink-700">{e.eventsInRange}</td>
                    <td className="px-4 py-3 text-right text-[12px] tabular-nums text-primary">{formatDuration(e.activeSeconds)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${
                        e.status === "active"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-100 text-slate-600 ring-slate-200"
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${e.status === "active" ? "bg-emerald-500" : "bg-slate-400"}`} />
                        {e.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-[11.5px] text-ink-500">
                      {e.lastSeenAt ? relativeTime(e.lastSeenAt) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
