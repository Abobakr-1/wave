"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/components/ui/cn";
import { initials } from "@/lib/format";
import type { EmployeeListItem, Department } from "@/lib/queries/employees";

type Props = {
  employees: EmployeeListItem[];
  departments: Department[];
  canWrite: boolean;
  canSeeIdentity: boolean;
  onCreate: () => void;
  onEdit: (employee: EmployeeListItem) => void;
  activeFilters: { search: string; department: string; status: string; sort: string };
};

const SORTS = [
  { value: "name", label: "Name" },
  { value: "activity", label: "Most activity" },
  { value: "recent", label: "Recently seen" },
];

/** Directory table with URL-driven search, filter and sort. */
export function EmployeeTable({
  employees,
  departments,
  canWrite,
  canSeeIdentity,
  onCreate,
  onEdit,
  activeFilters,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [term, setTerm] = useState(activeFilters.search);

  // Debounced search that writes to the URL so the server re-queries.
  useEffect(() => {
    if (term === activeFilters.search) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (term.trim()) params.set("q", term.trim());
      else params.delete("q");
      startTransition(() => router.push(`/dashboard/employees?${params.toString()}`));
    }, 350);
    return () => clearTimeout(timer);
  }, [term, activeFilters.search, router, searchParams]);

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    startTransition(() => router.push(`/dashboard/employees?${params.toString()}`));
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <div className="relative min-w-[200px] flex-1">
          <Icon
            name="search"
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search name, email or job title…"
            aria-label="Search employees"
            className="h-9 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[12.5px] text-navy-900 placeholder:text-slate-400 hover:border-navy-300 focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-600/10"
          />
        </div>

        <label htmlFor="filter-dept" className="sr-only">Department</label>
        <select
          id="filter-dept"
          value={activeFilters.department}
          onChange={(e) => setParam("dept", e.target.value)}
          className="h-9 rounded-lg border border-line bg-white px-2.5 text-[12px] text-navy-900 hover:border-navy-300 focus:border-cyan-600 focus:outline-none"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.departmentId} value={d.departmentId}>
              {d.name} ({d.employees})
            </option>
          ))}
        </select>

        <label htmlFor="filter-status" className="sr-only">Status</label>
        <select
          id="filter-status"
          value={activeFilters.status}
          onChange={(e) => setParam("status", e.target.value)}
          className="h-9 rounded-lg border border-line bg-white px-2.5 text-[12px] text-navy-900 hover:border-navy-300 focus:border-cyan-600 focus:outline-none"
        >
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        <label htmlFor="filter-sort" className="sr-only">Sort</label>
        <select
          id="filter-sort"
          value={activeFilters.sort}
          onChange={(e) => setParam("sort", e.target.value)}
          className="h-9 rounded-lg border border-line bg-white px-2.5 text-[12px] text-navy-900 hover:border-navy-300 focus:border-cyan-600 focus:outline-none"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>

        {canWrite && (
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-900 px-3 text-[12.5px] font-medium text-white hover:bg-navy-800"
          >
            <Icon name="plus" size={14} />
            Add employee
          </button>
        )}
        {pending && (
          <span className="text-[11px] text-ink-500" role="status">Updating…</span>
        )}
      </div>

      {/* Table */}
      {employees.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-canvas text-ink-500">
            <Icon name="users" size={20} />
          </span>
          <div>
            <p className="text-sm font-semibold text-navy-900">No employees match</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-ink-500">
              {activeFilters.search || activeFilters.department || activeFilters.status
                ? "Try clearing the filters or searching for a different term."
                : "The directory is empty. Add the first employee to begin recording activity."}
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={onCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-[12.5px] font-medium text-white hover:bg-navy-800"
            >
              <Icon name="plus" size={14} />
              Add employee
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Employee</th>
                <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Department</th>
                <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Devices</th>
                <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Activities</th>
                <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Status</th>
                <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {employees.map((employee) => (
                <tr key={employee.employeeId} className="group hover:bg-canvas/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy-50 text-[10.5px] font-semibold text-navy-700 ring-1 ring-inset ring-navy-100">
                        {initials(canSeeIdentity ? employee.fullName : `Employee ${employee.employeeId}`)}
                      </span>
                      <div className="min-w-0">
                        {canSeeIdentity ? (
                          <Link
                            href={`/dashboard/employees/${employee.employeeId}`}
                            className="block truncate text-[12.5px] font-semibold text-navy-900 hover:text-cyan-700 hover:underline"
                          >
                            {employee.fullName}
                          </Link>
                        ) : (
                          <span className="block truncate text-[12.5px] font-medium text-ink-500">
                            Employee #{employee.employeeId}
                          </span>
                        )}
                        <span className="block truncate text-[10.5px] text-ink-500">
                          {employee.jobTitle ?? "No job title"}
                          {canSeeIdentity && employee.email ? ` · ${employee.email}` : ""}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[12px] text-ink-700">{employee.department}</td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset",
                      employee.cameras > 0
                        ? "bg-navy-50 text-navy-700 ring-navy-200"
                        : "bg-slate-100 text-slate-500 ring-slate-200",
                    )}>
                      <Icon name="camera" size={10} />
                      {employee.cameras}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-[12px] tabular-nums text-navy-900">
                    {employee.eventsInRange}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset",
                      employee.status === "active"
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-slate-200",
                    )}>
                      <span className={cn("h-1.5 w-1.5 rounded-full", employee.status === "active" ? "bg-emerald-500" : "bg-slate-400")} />
                      {employee.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/dashboard/employees/${employee.employeeId}`}
                        aria-label={`View ${canSeeIdentity ? employee.fullName : `employee ${employee.employeeId}`}`}
                        className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-navy-50 hover:text-navy-900"
                      >
                        <Icon name="chevron-right" size={14} />
                      </Link>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => onEdit(employee)}
                          aria-label={`Edit ${canSeeIdentity ? employee.fullName : `employee ${employee.employeeId}`}`}
                          className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-navy-50 hover:text-navy-900"
                        >
                          <Icon name="edit" size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
        <p className="text-[11px] text-ink-500">
          {employees.length} employee{employees.length === 1 ? "" : "s"} shown
        </p>
        <p className="text-[10.5px] text-ink-500">
          Activity counts reflect the selected date range
        </p>
      </div>
    </div>
  );
}