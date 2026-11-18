import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { resolveRange, type RangePreset } from "@/lib/range";
import { listEmployees, listDepartments } from "@/lib/queries/employees";
import { PageHeader, Card, Badge } from "@/components/ui/Surface";
import { RangeFilter } from "@/components/dashboard/RangeFilter";
import { EmployeesView } from "@/components/dashboard/EmployeesView";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = { title: "Employees" };
export const dynamic = "force-dynamic";

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    dept?: string;
    status?: string;
    sort?: string;
    preset?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const user = await requirePermission("employees:read", "/dashboard/employees");
  const params = await searchParams;

  const range = resolveRange((params.preset as RangePreset) ?? "30d", params.from, params.to);
  const departmentId = params.dept ? Number(params.dept) : null;
  const sort = params.sort === "activity" || params.sort === "recent" ? params.sort : "name";

  const [employees, departments] = await Promise.all([
    listEmployees(range, {
      search: params.q?.slice(0, 100),
      departmentId: Number.isInteger(departmentId) && departmentId! > 0 ? departmentId : null,
      status: params.status === "active" || params.status === "inactive" ? params.status : null,
      sort,
    }),
    listDepartments(),
  ]);

  const canWrite = can(user.role, "employees:write");
  const canSeeIdentity = can(user.role, "identity:read");
  const activeCount = employees.filter((e) => e.status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People"
        title="Employee directory"
        description="Directory records, department assignment and per-employee activity counts for the selected range."
        actions={<RangeFilter basePath="/dashboard/employees" current={range} />}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Employees listed", value: employees.length, icon: "users" as const },
          { label: "Active", value: activeCount, icon: "check" as const },
          {
            label: "Departments",
            value: departments.length,
            icon: "building" as const,
          },
        ].map((tile) => (
          <Card key={tile.label} className="flex items-center gap-3 p-4">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700">
              <Icon name={tile.icon} size={16} />
            </span>
            <div>
              <p className="stat-value text-[19px] font-semibold leading-none text-navy-900">
                {tile.value}
              </p>
              <p className="mt-1 text-[11px] text-ink-500">{tile.label}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Icon name="users" size={16} className="text-navy-700" />
            <h2 className="text-[13.5px] font-semibold text-navy-900">Directory</h2>
            <Badge tone="navy">{employees.length}</Badge>
          </div>
          {!canWrite && (
            <p className="text-[11px] text-ink-500">
              Read-only role — editing requires Administrator access.
            </p>
          )}
        </div>

        <EmployeesView
          employees={employees}
          departments={departments}
          canWrite={canWrite}
          canSeeIdentity={canSeeIdentity}
          activeFilters={{
            search: params.q ?? "",
            department: params.dept ?? "",
            status: params.status ?? "",
            sort,
          }}
        />
      </Card>
    </div>
  );
}