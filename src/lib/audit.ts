import "server-only";
import { execute } from "./db";
import type { SessionUser } from "./auth";

export type AuditEntry = {
  user?: SessionUser | null;
  action: string;
  entity?: string;
  entityId?: string | number;
  detail?: string;
  ip?: string;
};

/**
 * Append-only audit trail. Failures are logged but never break the
 * user-facing operation.
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_log (user_ID, username, action, entity, entity_id, detail, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.user?.userId ?? null,
        entry.user?.username ?? null,
        entry.action.slice(0, 60),
        entry.entity?.slice(0, 40) ?? null,
        entry.entityId != null ? String(entry.entityId).slice(0, 40) : null,
        entry.detail?.slice(0, 500) ?? null,
        entry.ip?.slice(0, 64) ?? null,
      ],
    );
  } catch (error) {
    console.error("[audit] failed to record entry", error);
  }
}
