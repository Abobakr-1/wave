"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Icon } from "@/components/ui/Icon";

type Option = { value: string; label: string };

/** Server-driven filter bar. Each control writes to the URL and re-queries. */
export function MonitoringFilters({
  employees,
  departments,
  activities,
  current,
}: {
  employees: Option[];
  departments: Option[];
  activities: Option[];
  current: { employee: string; department: string; activity: string; openOnly: boolean };
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    startTransition(() => router.push(`/dashboard/monitoring?${params.toString()}`));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[180px]">
        <Icon name="users" size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <select
          aria-label="Filter by employee"
          value={current.employee}
          onChange={(e) => set("emp", e.target.value)}
          className="h-8 w-full rounded-lg border border-line bg-surface pl-8 pr-7 text-[11.5px] text-primary hover:border-ink-300 focus:border-cyan-600 focus:outline-none"
        >
          <option value="">All employees</option>
          {employees.map((e) => (
            <option key={e.value} value={e.value}>{e.label}</option>
          ))}
        </select>
      </div>

      <select
        aria-label="Filter by department"
        value={current.department}
        onChange={(e) => set("dept", e.target.value)}
        className="h-8 rounded-lg border border-line bg-surface px-2 text-[11.5px] text-primary hover:border-ink-300 focus:border-cyan-600 focus:outline-none"
      >
        <option value="">All departments</option>
        {departments.map((d) => (
          <option key={d.value} value={d.value}>{d.label}</option>
        ))}
      </select>

      <select
        aria-label="Filter by classification"
        value={current.activity}
        onChange={(e) => set("activity", e.target.value)}
        className="h-8 rounded-lg border border-line bg-surface px-2 text-[11.5px] text-primary hover:border-ink-300 focus:border-cyan-600 focus:outline-none"
      >
        <option value="">All classifications</option>
        {activities.map((a) => (
          <option key={a.value} value={a.value}>{a.label}</option>
        ))}
      </select>

      <button
        type="button"
        onClick={() => {
          const params = new URLSearchParams(searchParams.toString());
          if (current.openOnly) params.delete("open");
          else params.set("open", "1");
          params.delete("page");
          startTransition(() => router.push(`/dashboard/monitoring?${params.toString()}`));
        }}
        aria-pressed={current.openOnly}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors ${
          current.openOnly
            ? "border-cyan-600 bg-cyan-50 text-cyan-800"
            : "border-line bg-surface text-ink-700 hover:border-ink-300"
        }`}
      >
        <Icon name="eye" size={12} />
        Open sessions only
      </button>

      {pending && (
        <span className="text-[11px] text-ink-500" role="status">Filtering…</span>
      )}
    </div>
  );
}