import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { query, type RowDataPacket } from "@/lib/db";
import { PageHeader, Card, CardHeader, Badge, EmptyState } from "@/components/ui/Surface";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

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
      ip_address: string | null;
      created_at: Date;
    }
  >(
    `SELECT audit_ID, username, action, entity, entity_id, detail, ip_address, created_at
       FROM audit_log
      ORDER BY audit_ID DESC
      LIMIT 200`,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accountability"
        title="Audit log"
        description="Append-only record of authentication events, administrative changes and report exports. The 200 most recent entries are shown."
        actions={<Badge tone="navy">{entries.length} entries</Badge>}
      />

      <Card className="overflow-hidden">
        <CardHeader
          icon="list"
          title="Recorded actions"
          description="Actor, action, target and originating address"
        />
        {entries.length === 0 ? (
          <EmptyState
            icon="list"
            title="No audit entries yet"
            description="Administrative actions and sign-ins will be recorded here."
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">When</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Actor</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Action</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Target</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Detail</th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((entry) => (
                  <tr key={Number(entry.audit_ID)} className="hover:bg-canvas/60">
                    <td className="whitespace-nowrap px-4 py-2 text-[10.5px] text-ink-500">
                      {formatDateTime(entry.created_at)}
                    </td>
                    <td className="px-4 py-2 text-[11.5px] font-medium text-navy-900">
                      {entry.username ?? <span className="text-slate-400">system</span>}
                    </td>
                    <td className="px-4 py-2">
                      <span className="rounded bg-navy-50 px-1.5 py-0.5 font-mono text-[10px] text-navy-700">
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-[10.5px] text-ink-500">
                      {entry.entity ?? "—"}
                      {entry.entity_id ? ` #${entry.entity_id}` : ""}
                    </td>
                    <td className="max-w-[240px] truncate px-4 py-2 text-[10.5px] text-ink-700">
                      {entry.detail ?? "—"}
                    </td>
                    <td className="px-4 py-2 font-mono text-[10px] text-slate-400">
                      {entry.ip_address ?? "—"}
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