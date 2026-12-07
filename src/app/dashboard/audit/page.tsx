import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { query, type RowDataPacket } from "@/lib/db";
import { PageHeader, Card, CardHeader, Badge, EmptyState } from "@/components/ui/Surface";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

/** Readable descriptions for recorded actions. Raw codes never reach the UI. */
const ACTION_LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in attempt",
  "auth.logout": "Signed out",
  "employee.create": "Added an employee",
  "employee.update": "Updated an employee",
  "employee.delete": "Removed an employee",
  "device.create": "Added a workstation",
  "device.update": "Updated a workstation",
  "device.delete": "Removed a workstation",
  "user.create": "Created a user account",
  "user.update": "Updated a user account",
  "user.password_reset": "Reset a user password",
  "user.deactivate": "Deactivated a user account",
  "settings.update": "Changed organisation settings",
  "report.export_csv": "Exported a CSV report",
  "report.export_pdf": "Exported a PDF report",
};

/** Tone for the action chip, by category. */
function actionTone(action: string): string {
  if (action.includes("failed")) return "bg-red-50 text-red-700 ring-red-200";
  if (action.startsWith("auth.")) return "bg-cyan-50 text-cyan-800 ring-cyan-200";
  if (action.startsWith("report.")) return "bg-navy-50 text-navy-700 ring-navy-200";
  if (action.includes("delete") || action.includes("deactivate"))
    return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-slate-100 text-slate-600 ring-slate-200";
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? "Activity recorded";
}

export default async function AuditPage() {
  await requirePermission("audit:read", "/dashboard/audit");

  const entries = await query<
    RowDataPacket & {
      audit_ID: number;
      username: string | null;
      action: string;
      entity: string | null;
      entity_id: string | null;
      detail: string | null;
      created_at: Date;
    }
  >(
    `SELECT audit_ID, username, action, entity, entity_id, detail, created_at
       FROM audit_log
      ORDER BY audit_ID DESC
      LIMIT 200`,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accountability"
        title="Audit log"
        description="A running record of sign-ins, administrative changes and report exports. The 200 most recent entries are shown."
        actions={<Badge tone="navy">{entries.length} entries</Badge>}
      />

      <Card className="overflow-hidden">
        <CardHeader
          icon="list"
          title="Recorded actions"
          description="Who did what, and when"
        />
        {entries.length === 0 ? (
          <EmptyState
            icon="list"
            title="No activity yet"
            description="Administrative changes and sign-ins will appear here."
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[600px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">When</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Person</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Action</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => (
                  <tr key={Number(entry.audit_ID)} className="hover:bg-canvas/60">
                    <td className="whitespace-nowrap px-4 py-2 text-[10.5px] text-ink-500">
                      {formatDateTime(entry.created_at)}
                    </td>
                    <td className="px-4 py-2 text-[11.5px] font-medium text-primary">
                      {entry.username ?? <span className="text-slate-400">System</span>}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${actionTone(entry.action)}`}
                      >
                        {actionLabel(entry.action)}
                      </span>
                    </td>
                    <td className="max-w-[320px] truncate px-4 py-2 text-[10.5px] text-ink-700">
                      {entry.detail ?? "—"}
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