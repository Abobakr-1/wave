import "server-only";
import { query, queryOne, type RowDataPacket } from "../db";
import { eachDay, sqlRange, type DateRange } from "../range";
import { scopeClause } from "../scope";
import type { Scope } from "../roles";

export type HistoryEvent = {
  eventId: number;
  employeeId: number;
  employee: string;
  department: string | null;
  activity: string;
  camera: string;
  cameraId: number;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
};

export type HistoryFilters = {
  employeeId?: number | null;
  cameraId?: number | null;
  activityTypeId?: number | null;
  departmentId?: number | null;
  openOnly?: boolean;
  limit?: number;
  offset?: number;
  daily?: boolean;
  /** Row-level scope resolved from the session. Omitted = unrestricted. */
  scope?: Scope;
};

/** Paginated activity history with server-side filtering. */
export async function getActivityHistory(
  filters: HistoryFilters & { range: DateRange },
): Promise<{ events: HistoryEvent[]; total: number; daily: Array<{ day: string; events: number; activeSeconds: number }> }> {
  const r = sqlRange(filters.range);
  const where: string[] = [r.clause];
  const params: unknown[] = [...r.params];

  if (filters.employeeId) {
    where.push("e.emp_ID = ?");
    params.push(filters.employeeId);
  }
  if (filters.cameraId) {
    where.push("e.camera_ID = ?");
    params.push(filters.cameraId);
  }
  if (filters.activityTypeId) {
    where.push("e.activity_type_ID = ?");
    params.push(filters.activityTypeId);
  }
  if (filters.departmentId) {
    where.push("em.dep_ID = ?");
    params.push(filters.departmentId);
  }
  if (filters.openOnly) {
    where.push("e.end_time IS NULL");
  }
  if (filters.scope) {
    const sc = scopeClause(filters.scope, { empId: "e.emp_ID", depId: "em.dep_ID" });
    where.push(sc.clause);
    params.push(...sc.params);
  }

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 500);
  const offset = Math.max(filters.offset ?? 0, 0);
  const whereSql = where.join(" AND ");

  const [rows, count, dailyRows] = await Promise.all([
    query<
      RowDataPacket & {
        eventId: number;
        employeeId: number;
        employee: string;
        department: string | null;
        activity: string;
        camera: string;
        cameraId: number;
        startTime: Date;
        endTime: Date | null;
        durationSeconds: number | null;
      }
    >(
      `SELECT e.event_ID AS eventId,
              em.emp_ID AS employeeId,
              em.full_name AS employee,
              d.dep_name AS department,
              a.activity_name AS activity,
              c.camera_name AS camera,
              c.camera_ID AS cameraId,
              e.start_time AS startTime,
              e.end_time AS endTime,
              e.duration_seconds AS durationSeconds
         FROM activity_event e
         JOIN employee em ON em.emp_ID = e.emp_ID
         JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
         JOIN camera c ON c.camera_ID = e.camera_ID
         LEFT JOIN department d ON d.dep_ID = em.dep_ID
        WHERE ${whereSql}
        ORDER BY e.start_time DESC, e.event_ID DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    queryOne<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total
         FROM activity_event e
         JOIN employee em ON em.emp_ID = e.emp_ID
        WHERE ${whereSql}`,
      params,
    ),
    query<
      RowDataPacket & { day: string; events: number; secs: number | null }
    >(
      `SELECT DATE_FORMAT(e.start_time, '%Y-%m-%d') AS day,
              COUNT(*) AS events,
              SUM(CASE WHEN a.activity_name = 'Active'
                       THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS secs
         FROM activity_event e
         JOIN employee em ON em.emp_ID = e.emp_ID
         JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
        WHERE ${whereSql}
        GROUP BY day
        ORDER BY day`,
      params,
    ),
  ]);

  const byDay = new Map(dailyRows.map((d) => [d.day, d]));
  const daily = eachDay(filters.range.from, filters.range.to).map((day) => ({
    day,
    events: Number(byDay.get(day)?.events ?? 0),
    activeSeconds: Number(byDay.get(day)?.secs ?? 0),
  }));

  return {
    events: rows.map((row) => ({
      eventId: Number(row.eventId),
      employeeId: Number(row.employeeId),
      employee: row.employee,
      department: row.department,
      activity: row.activity,
      camera: row.camera,
      cameraId: Number(row.cameraId),
      startTime: new Date(row.startTime).toISOString(),
      endTime: row.endTime ? new Date(row.endTime).toISOString() : null,
      durationSeconds: row.durationSeconds,
    })),
    total: Number(count?.total ?? 0),
    daily,
  };
}

export type EmployeeSummary = {
  events: number;
  activeSeconds: number;
  awaySeconds: number;
  avgSeconds: number;
  distribution: Array<{ name: string; seconds: number; events: number }>;
};

export async function getEmployeeActivitySummary(
  employeeId: number,
  range: DateRange,
): Promise<EmployeeSummary> {
  const r = sqlRange(range);
  const totals = await queryOne<
    RowDataPacket & {
      events: number;
      active_secs: number | null;
      away_secs: number | null;
      avg_secs: number | null;
    }
  >(
    `SELECT COUNT(*) AS events,
            SUM(CASE WHEN a.activity_name = 'Active'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs,
            SUM(CASE WHEN a.activity_name = 'Away'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS away_secs,
            AVG(e.duration_seconds) AS avg_secs
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE e.emp_ID = ? AND ${r.clause}`,
    [employeeId, ...r.params],
  );

  const dist = await query<
    RowDataPacket & { name: string; secs: number | null; events: number }
  >(
    `SELECT a.activity_name AS name,
            SUM(COALESCE(e.duration_seconds, 0)) AS secs,
            COUNT(*) AS events
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE e.emp_ID = ? AND ${r.clause}
      GROUP BY a.activity_name
      ORDER BY secs DESC`,
    [employeeId, ...r.params],
  );

  return {
    events: Number(totals?.events ?? 0),
    activeSeconds: Number(totals?.active_secs ?? 0),
    awaySeconds: Number(totals?.away_secs ?? 0),
    avgSeconds: Math.round(Number(totals?.avg_secs ?? 0)),
    distribution: dist.map((d) => ({
      name: d.name,
      seconds: Number(d.secs ?? 0),
      events: Number(d.events),
    })),
  };
}

/** Count of currently open sessions (a person detected right now). */
export async function getOpenSessions(scope?: Scope): Promise<HistoryEvent[]> {
  const sc = scope ? scopeClause(scope, { empId: "e.emp_ID", depId: "em.dep_ID" }) : null;
  const rows = await query<
    RowDataPacket & {
      eventId: number;
      employeeId: number;
      employee: string;
      department: string | null;
      activity: string;
      camera: string;
      cameraId: number;
      startTime: Date;
    }
  >(
    `SELECT e.event_ID AS eventId, em.emp_ID AS employeeId, em.full_name AS employee,
            d.dep_name AS department, a.activity_name AS activity,
            c.camera_name AS camera, c.camera_ID AS cameraId, e.start_time AS startTime
       FROM activity_event e
       JOIN employee em ON em.emp_ID = e.emp_ID
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
       JOIN camera c ON c.camera_ID = e.camera_ID
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
      WHERE e.end_time IS NULL
        AND e.start_time >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
        AND ${sc ? sc.clause : "1 = 1"}
      ORDER BY e.start_time DESC
      LIMIT 20`,
    sc?.params ?? [],
  );

  return rows.map((row) => ({
    eventId: Number(row.eventId),
    employeeId: Number(row.employeeId),
    employee: row.employee,
    department: row.department,
    activity: row.activity,
    camera: row.camera,
    cameraId: Number(row.cameraId),
    startTime: new Date(row.startTime).toISOString(),
    endTime: null,
    durationSeconds: null,
  }));
}