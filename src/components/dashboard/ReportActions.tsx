"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";

type Option = { value: string; label: string };

/**
 * Export controls. Builds the same query string the server page used, so the
 * file always contains exactly the records shown in the preview.
 */
export function ReportActions({
  employees,
  departments,
  activities,
  current,
  canExport,
  previewCount,
}: {
  employees: Option[];
  departments: Option[];
  activities: Option[];
  current: { employee: string; department: string; activity: string };
  canExport: boolean;
  previewCount: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"csv" | "pdf" | null>(null);
  const toast = useToast();

  function set(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    startTransition(() => router.push(`/dashboard/reports?${params.toString()}`));
  }

  async function download(format: "csv" | "pdf") {
    if (!canExport) return;
    setBusy(format);
    try {
      const params = new URLSearchParams(searchParams.toString());
      params.set("format", format);
      const res = await fetch(`/api/reports/export?${params.toString()}`);

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        toast.error(
          "Export failed",
          body?.error?.message ?? "The report could not be generated.",
        );
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? `wave-report.${format}`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      const truncated = res.headers.get("X-Truncated") === "true";
      toast.success(
        format === "csv" ? "CSV downloaded" : "PDF generated",
        truncated
          ? "Export was truncated at 20,000 rows — narrow the range for a complete file."
          : `${filename} · ${previewCount} records.`,
      );
    } catch {
      toast.error("Network error", "The download could not be started.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label htmlFor="rep-emp" className="mb-1 block text-[10.5px] font-medium text-ink-500">
          Employee
        </label>
        <select
          id="rep-emp"
          value={current.employee}
          onChange={(e) => set("emp", e.target.value)}
          className="h-9 min-w-[150px] rounded-lg border border-line bg-surface px-2.5 text-[12px] text-primary hover:border-ink-300 focus:border-cyan-600 focus:outline-none"
        >
          <option value="">All employees</option>
          {employees.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="rep-dept" className="mb-1 block text-[10.5px] font-medium text-ink-500">
          Department
        </label>
        <select
          id="rep-dept"
          value={current.department}
          onChange={(e) => set("dept", e.target.value)}
          className="h-9 min-w-[140px] rounded-lg border border-line bg-surface px-2.5 text-[12px] text-primary hover:border-ink-300 focus:border-cyan-600 focus:outline-none"
        >
          <option value="">All departments</option>
          {departments.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="rep-act" className="mb-1 block text-[10.5px] font-medium text-ink-500">
          Classification
        </label>
        <select
          id="rep-act"
          value={current.activity}
          onChange={(e) => set("activity", e.target.value)}
          className="h-9 min-w-[150px] rounded-lg border border-line bg-surface px-2.5 text-[12px] text-primary hover:border-ink-300 focus:border-cyan-600 focus:outline-none"
        >
          <option value="">All classifications</option>
          {activities.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {(current.employee || current.department || current.activity) && (
        <button
          type="button"
          onClick={() => {
            const params = new URLSearchParams(searchParams.toString());
            params.delete("emp");
            params.delete("dept");
            params.delete("activity");
            startTransition(() => router.push(`/dashboard/reports?${params.toString()}`));
          }}
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[11.5px] text-ink-500 hover:text-primary"
        >
          <Icon name="close" size={12} />
          Clear
        </button>
      )}

      <div className="ml-auto flex items-end gap-2">
        {canExport ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              icon="download"
              loading={busy === "csv"}
              disabled={busy !== null || previewCount === 0}
              onClick={() => download("csv")}
              title={previewCount === 0 ? "No records to export" : "Download CSV"}
            >
              CSV
            </Button>
            <Button
              size="sm"
              icon="file"
              loading={busy === "pdf"}
              disabled={busy !== null || previewCount === 0}
              onClick={() => download("pdf")}
              title={previewCount === 0 ? "No records to export" : "Generate PDF"}
            >
              PDF report
            </Button>
          </>
        ) : (
          <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-[11px] text-slate-500">
            <Icon name="lock" size={12} />
            Export is not available for your role
          </span>
        )}
        {pending && <span className="text-[11px] text-ink-500">Updating…</span>}
      </div>
    </div>
  );
}