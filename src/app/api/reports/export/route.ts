import { requireApiScope } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { fail, handleApiError } from "@/lib/http";
import { parsePreset, resolveRange } from "@/lib/range";
import { getReportRows, getReportSummary } from "@/lib/queries/reports";
import { departmentName } from "@/lib/queries/employees";
import { buildReportPdf } from "@/lib/pdf-report";

export const dynamic = "force-dynamic";

/** Server-side CSV escaping: quote when the value contains a delimiter or quote. */
function csvCell(value: string | number | null): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(request: Request) {
  try {
    // Any role that may read a report may also export it. The scope returned
    // here still constrains which rows come back: an employee exports only
    // their own records, a manager only their department's. The permission
    // decides who may open the surface; the scope decides what they receive.
    const { user, scope } = await requireApiScope(["reports:export", "reports:read", "department:read", "self:read"]);
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";

    const rawPreset = url.searchParams.get("preset");
    const preset = parsePreset(rawPreset);
    // Reject an unrecognised preset instead of silently exporting a different
    // date range than the caller asked for. Without this, "?preset=365d"
    // produced a 30-day file with no indication anything was wrong.
    if (rawPreset && !preset) {
      return fail(
        400,
        "invalid_preset",
        `Unknown range preset "${rawPreset}". Use today, 7d, 30d, 90d, month or custom.`,
      );
    }

    const range = resolveRange(
      preset ?? "30d",
      url.searchParams.get("from"),
      url.searchParams.get("to"),
    );

    const employeeId = url.searchParams.get("emp") ? Number(url.searchParams.get("emp")) : null;
    const departmentId = url.searchParams.get("dept") ? Number(url.searchParams.get("dept")) : null;
    const activityTypeId = url.searchParams.get("activity")
      ? Number(url.searchParams.get("activity"))
      : null;

    // The scope is ANDed with any requested filter, so a crafted employee or
    // department id can never widen the export beyond the caller's remit.
    const filters = { range, employeeId, departmentId, activityTypeId, scope };
    const [{ rows, truncated }, summary] = await Promise.all([
      getReportRows(filters),
      getReportSummary(filters),
    ]);

    const ip = await clientIp();
    const filenameBase = `wave-activity-${range.from}-to-${range.to}`;

    /**
     * Who the PDF is written for. Resolved from the session scope, so a
     * manager's briefing names their department and an employee's names them.
     */
    const resolveSubject = async (): Promise<string> => {
      if (scope.kind === "self") return user.fullName;
      if (scope.kind === "department") {
        const name = await departmentName(scope.departmentId);
        return name ?? "your department";
      }
      const filterName = departmentId ? await departmentName(departmentId) : null;
      return filterName ?? "the workspace";
    };

    if (format === "csv") {
      const header = [
        "event_id", "employee", "department", "classification",
        "device", "start_utc", "end_utc", "duration_seconds",
      ];
      const lines = [header.join(",")];
      for (const row of rows) {
        lines.push(
          [
            row.eventId,
            csvCell(row.employee),
            csvCell(row.department ?? ""),
            csvCell(row.activity),
            csvCell(row.camera),
            row.startTime,
            row.endTime ?? "",
            row.durationSeconds ?? "",
          ].join(","),
        );
      }

      await recordAudit({
        user,
        action: "report.export_csv",
        entity: "activity_event",
        detail: `${rows.length} rows ${range.from}..${range.to}`,
        ip,
      });

      return new Response(`\uFEFF${lines.join("\r\n")}`, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filenameBase}.csv"`,
          "Cache-Control": "no-store",
          "X-Row-Count": String(rows.length),
          "X-Truncated": truncated ? "true" : "false",
        },
      });
    }

    const pdf = await buildReportPdf({
      rows,
      summary,
      rangeFrom: range.from,
      rangeTo: range.to,
      generatedBy: `${user.fullName} (${user.username})`,
      generatedAt: new Date(),
      filters: {
        employee: employeeId ? `Employee #${employeeId}` : undefined,
        department: departmentId ? `Department #${departmentId}` : undefined,
        activity: activityTypeId ? `Classification #${activityTypeId}` : undefined,
      },
      truncated,
      // The narrative is written for the reader: an employee gets a personal
      // briefing, a manager a departmental one. Wider roles see the workspace.
      // The subject is resolved to a real name so the PDF never shows a bare id.
      audience: scope.kind === "self" ? "employee" : "manager",
      subject: await resolveSubject(),
    });

    await recordAudit({
      user,
      action: "report.export_pdf",
      entity: "activity_event",
      detail: `${rows.length} rows ${range.from}..${range.to}`,
      ip,
    });

    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filenameBase}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("does not permit")) {
      return fail(403, "forbidden", error.message);
    }
    return handleApiError(error);
  }
}
