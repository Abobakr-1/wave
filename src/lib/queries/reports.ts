import "server-only";
import { query, type RowDataPacket } from "../db";
import { sqlRange, type DateRange } from "../range";
import { scopeClause } from "../scope";
import type { Scope } from "../roles";

export type ReportRow = {
  eventId: number;
  employee: string;
  department: string | null;
  activity: string;
  camera: string;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
};

export type ReportFilters = {
  range: DateRange;
  employeeId?: number | null;
  departmentId?: number | null;
  activityTypeId?: number | null;
  /** Row-level scope resolved from the session. Omitted = unrestricted. */
  scope?: Scope;
};

const MAX_ROWS = 20_000;

/**
 * Full filtered event set for exports. Bounded to prevent an unbounded query
 * from exhausting memory; the caller reports truncation if it occurs.
 */
export async function getReportRows(
  filters: ReportFilters,
): Promise<{ rows: ReportRow[]; truncated: boolean }> {
  const r = sqlRange(filters.range);
  const where: string[] = [r.clause];
  const params: unknown[] = [...r.params];

  if (filters.employeeId) {
    where.push("e.emp_ID = ?");
    params.push(filters.employeeId);
  }
  if (filters.departmentId) {
    where.push("em.dep_ID = ?");
    params.push(filters.departmentId);
  }
  if (filters.activityTypeId) {
    where.push("e.activity_type_ID = ?");
    params.push(filters.activityTypeId);
  }
  if (filters.scope) {
    const sc = scopeClause(filters.scope, { empId: "e.emp_ID", depId: "em.dep_ID" });
    where.push(sc.clause);
    params.push(...sc.params);
  }

  const rows = await query<
    RowDataPacket & {
      eventId: number;
      employee: string;
      department: string | null;
      activity: string;
      camera: string;
      startTime: Date;
      endTime: Date | null;
      durationSeconds: number | null;
    }
  >(
    `SELECT e.event_ID AS eventId,
            em.full_name AS employee,
            d.dep_name AS department,
            a.activity_name AS activity,
            c.camera_name AS camera,
            e.start_time AS startTime,
            e.end_time AS endTime,
            e.duration_seconds AS durationSeconds
       FROM activity_event e
       JOIN employee em ON em.emp_ID = e.emp_ID
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
       JOIN camera c ON c.camera_ID = e.camera_ID
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
      WHERE ${where.join(" AND ")}
      ORDER BY e.start_time DESC, e.event_ID DESC
      LIMIT ?`,
    [...params, MAX_ROWS + 1],
  );

  const truncated = rows.length > MAX_ROWS;
  return {
    truncated,
    rows: rows.slice(0, MAX_ROWS).map((row) => ({
      eventId: Number(row.eventId),
      employee: row.employee,
      department: row.department,
      activity: row.activity,
      camera: row.camera,
      startTime: new Date(row.startTime).toISOString(),
      endTime: row.endTime ? new Date(row.endTime).toISOString() : null,
      durationSeconds: row.durationSeconds,
    })),
  };
}

/** Per-activity-type and per-department totals for the report summary page. */
export async function getReportSummary(filters: ReportFilters) {
  const r = sqlRange(filters.range);
  const where: string[] = [r.clause];
  const params: unknown[] = [...r.params];

  if (filters.employeeId) {
    where.push("e.emp_ID = ?");
    params.push(filters.employeeId);
  }
  if (filters.departmentId) {
    where.push("em.dep_ID = ?");
    params.push(filters.departmentId);
  }
  if (filters.activityTypeId) {
    where.push("e.activity_type_ID = ?");
    params.push(filters.activityTypeId);
  }
  if (filters.scope) {
    const sc = scopeClause(filters.scope, { empId: "e.emp_ID", depId: "em.dep_ID" });
    where.push(sc.clause);
    params.push(...sc.params);
  }
  const whereSql = where.join(" AND ");

  const [byActivity, byDepartment, totals] = await Promise.all([
    query<RowDataPacket & { name: string; events: number; seconds: number | null }>(
      `SELECT a.activity_name AS name, COUNT(*) AS events,
              SUM(COALESCE(e.duration_seconds, 0)) AS seconds
         FROM activity_event e
         JOIN employee em ON em.emp_ID = e.emp_ID
         JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
        WHERE ${whereSql}
        GROUP BY a.activity_name
        ORDER BY seconds DESC`,
      params,
    ),
    query<RowDataPacket & { name: string; events: number; seconds: number | null }>(
      `SELECT COALESCE(d.dep_name, 'Unassigned') AS name, COUNT(*) AS events,
              SUM(COALESCE(e.duration_seconds, 0)) AS seconds
         FROM activity_event e
         JOIN employee em ON em.emp_ID = e.emp_ID
         LEFT JOIN department d ON d.dep_ID = em.dep_ID
        WHERE ${whereSql}
        GROUP BY name
        ORDER BY seconds DESC`,
      params,
    ),
    query<
      RowDataPacket & {
        events: number;
        seconds: number | null;
        employees: number;
        devices: number;
      }
    >(
      `SELECT COUNT(*) AS events,
              SUM(COALESCE(e.duration_seconds, 0)) AS seconds,
              COUNT(DISTINCT e.emp_ID) AS employees,
              COUNT(DISTINCT e.camera_ID) AS devices
         FROM activity_event e
         JOIN employee em ON em.emp_ID = e.emp_ID
        WHERE ${whereSql}`,
      params,
    ),
  ]);

  return {
    byActivity: byActivity.map((a) => ({
      name: a.name,
      events: Number(a.events),
      seconds: Number(a.seconds ?? 0),
    })),
    byDepartment: byDepartment.map((d) => ({
      name: d.name,
      events: Number(d.events),
      seconds: Number(d.seconds ?? 0),
    })),
    totals: {
      events: Number(totals[0]?.events ?? 0),
      seconds: Number(totals[0]?.seconds ?? 0),
      employees: Number(totals[0]?.employees ?? 0),
      devices: Number(totals[0]?.devices ?? 0),
    },
  };
}