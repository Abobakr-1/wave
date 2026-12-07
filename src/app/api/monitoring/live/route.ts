import { requireApiScope } from "@/lib/guard";
import { can } from "@/lib/roles";
import { ok, handleApiError } from "@/lib/http";
import { getOpenSessions } from "@/lib/queries/monitoring";
import { queryOne, type RowDataPacket } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Lightweight polling endpoint for the monitoring view. Returns only the
 * minimum required to detect change, and honours identity permissions by
 * omitting names for roles without identity access.
 */
export async function GET() {
  try {
    const { user, scope } = await requireApiScope("monitoring:read");
    const canSeeIdentity = can(user.role, "identity:read");

    const [sessions, todayCount, presentCount] = await Promise.all([
      getOpenSessions(scope),
      queryOne<RowDataPacket & { n: number }>(
        `SELECT COUNT(*) AS n FROM activity_event WHERE DATE(start_time) = CURDATE()`,
      ),
      queryOne<RowDataPacket & { n: number }>(
        `SELECT COUNT(DISTINCT emp_ID) AS n FROM activity_event
          WHERE end_time IS NULL AND start_time >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)`,
      ),
    ]);

    return ok({
      present: Number(presentCount?.n ?? 0),
      totalToday: Number(todayCount?.n ?? 0),
      serverTime: new Date().toISOString(),
      openSessions: sessions.map((s) => ({
        ...s,
        employee: canSeeIdentity ? s.employee : `Employee #${s.employeeId}`,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}