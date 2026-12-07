"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

/**
 * Export control for the scoped report pages (employee and department).
 *
 * These pages carry no filter widgets of their own, so this simply forwards the
 * current query string — the same range the page rendered — to the export
 * endpoint. The server re-derives the caller's scope, so the file can never
 * contain more than the page showed.
 */
export function ReportExportButtons({
  label = "PDF report",
  disabled = false,
}: {
  label?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState<"csv" | "pdf" | null>(null);
  const toast = useToast();

  async function download(format: "csv" | "pdf") {
    setBusy(format);
    try {
      const params = new URLSearchParams(window.location.search);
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
        format === "csv" ? "CSV downloaded" : "PDF report generated",
        truncated
          ? "Export truncated at 20,000 rows — narrow the range for a complete file."
          : filename,
      );
    } catch {
      toast.error("Network error", "The download could not be started.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        icon="download"
        loading={busy === "csv"}
        disabled={disabled || busy !== null}
        onClick={() => download("csv")}
        title={disabled ? "No records to export" : "Download the full record set as CSV"}
      >
        CSV
      </Button>
      <Button
        size="sm"
        icon="file"
        loading={busy === "pdf"}
        disabled={disabled || busy !== null}
        onClick={() => download("pdf")}
        title={disabled ? "No records to export" : "Generate a written PDF briefing"}
      >
        {label}
      </Button>
    </div>
  );
}