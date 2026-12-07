import "server-only";
import { query, queryOne, type RowDataPacket } from "../db";
import { eachDay, sqlRange, type DateRange } from "../range";
import { scopeEmployeeJoin, scopeEventWhere } from "../scope";
import type { Scope } from "../roles";

/* ============================================================
   Scope-aware aggregates.

   The Administrator and Analyst roles cover the whole workspace and keep
   using `metrics.ts`, which is unchanged. Managers and employees must never
   see beyond their department or themselves, so every query here folds in the
   caller's scope. The scope is resolved server-side; nothing here reads a
   client-supplied id.
   ============================================================ */

export type ScopedKpis = {
  /** Employees the caller may see (whole org, one department, or themselves). */
  employees: number;
  activeEmployees: number;
  presentNow: number;
  eventsInRange: number;
  activeSeconds: number;
  awaySeconds: number;
  avgSessionSeconds: number;
  onlineCameras: number;
  totalCameras: number;
  lastEventAt: string | null;
};

export async function getScopedKpis(scope: Scope, range: DateRange): Promise<ScopedKpis> {
  const r = sqlRange(range);
  const evWhere = scopeEventWhere(scope);
  const join = scopeEmployeeJoin(scope);

  const empFilter =
    scope.kind === "self"
      ? { clause: "em.emp_ID = ?", params: [scope.employeeId] }
      : scope.kind === "department"
        ? { clause: "em.dep_ID = ?", params: [scope.departmentId] }
        : { clause: "1 = 1", params: [] as unknown[] };

  const [employees, events, presence, cams, last] = await Promise.all([
    queryOne<RowDataPacket & { total: number; active: number | null }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN em.status = 'active' THEN 1 ELSE 0 END) AS active
         FROM employee em
        WHERE ${empFilter.clause}`,
      empFilter.params,
    ),
    queryOne<
      RowDataPacket & {
        in_range: number | null;
        active_secs: number | null;
        away_secs: number | null;
        avg_session: number | null;
      }
    >(
      `SELECT
         SUM(CASE WHEN ${r.clause} THEN 1 ELSE 0 END) AS in_range,
         SUM(CASE WHEN ${r.clause} AND a.activity_name = 'Active'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs,
         SUM(CASE WHEN ${r.clause} AND a.activity_name = 'Away'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS away_secs,
         AVG(CASE WHEN ${r.clause} AND e.duration_seconds IS NOT NULL
                  THEN e.duration_seconds END) AS avg_session
       FROM activity_event e
       ${join}
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${evWhere.clause}`,
      [...r.params, ...r.params, ...r.params, ...r.params, ...evWhere.params],
    ),
    queryOne<RowDataPacket & { present: number }>(
      `SELECT COUNT(DISTINCT e.emp_ID) AS present
         FROM activity_event e
         ${join}
        WHERE e.end_time IS NULL
          AND e.start_time >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
          AND ${evWhere.clause}`,
      evWhere.params,
    ),
    queryOne<RowDataPacket & { total: number; online: number | null }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN c.status = 'online'
                        AND (c.last_seen_at IS NULL
                             OR c.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE))
                       THEN 1 ELSE 0 END) AS online
         FROM camera c
         JOIN employee em ON em.emp_ID = c.emp_ID
        WHERE ${empFilter.clause}`,
      empFilter.params,
    ),
    queryOne<RowDataPacket & { last_event: Date | null }>(
      `SELECT MAX(e.start_time) AS last_event
         FROM activity_event e
         ${join}
        WHERE ${evWhere.clause}`,
      evWhere.params,
    ),
  ]);

  return {
    employees: Number(employees?.total ?? 0),
    activeEmployees: Number(employees?.active ?? 0),
    presentNow: Number(presence?.present ?? 0),
    eventsInRange: Number(events?.in_range ?? 0),
    activeSeconds: Number(events?.active_secs ?? 0),
    awaySeconds: Number(events?.away_secs ?? 0),
    avgSessionSeconds: Math.round(Number(events?.avg_session ?? 0)),
    onlineCameras: Number(cams?.online ?? 0),
    totalCameras: Number(cams?.total ?? 0),
    lastEventAt: last?.last_event ? new Date(last.last_event).toISOString() : null,
  };
}

export type ScopedDay = { day: string; events: number; activeSeconds: number };

export async function getScopedDaily(scope: Scope, range: DateRange): Promise<ScopedDay[]> {
  const r = sqlRange(range);
  const evWhere = scopeEventWhere(scope);
  const rows = await query<
    RowDataPacket & { day: string; events: number; secs: number | null }
  >(
    `SELECT DATE_FORMAT(e.start_time, '%Y-%m-%d') AS day,
            COUNT(*) AS events,
            SUM(CASE WHEN a.activity_name = 'Active'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS secs
       FROM activity_event e
       ${scopeEmployeeJoin(scope)}
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${r.clause} AND ${evWhere.clause}
      GROUP BY day
      ORDER BY day`,
    [...r.params, ...evWhere.params],
  );
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return eachDay(range.from, range.to).map((day) => ({
    day,
    events: Number(byDay.get(day)?.events ?? 0),
    activeSeconds: Number(byDay.get(day)?.secs ?? 0),
  }));
}

export type ScopedSlice = { name: string; seconds: number; events: number };

export async function getScopedDistribution(
  scope: Scope,
  range: DateRange,
): Promise<ScopedSlice[]> {
  const r = sqlRange(range);
  const evWhere = scopeEventWhere(scope);
  const rows = await query<
    RowDataPacket & { name: string; secs: number | null; events: number }
  >(
    `SELECT a.activity_name AS name,
            SUM(COALESCE(e.duration_seconds, 0)) AS secs,
            COUNT(*) AS events
       FROM activity_event e
       ${scopeEmployeeJoin(scope)}
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${r.clause} AND ${evWhere.clause}
      GROUP BY a.activity_name
      ORDER BY secs DESC`,
    [...r.params, ...evWhere.params],
  );
  return rows.map((row) => ({
    name: row.name,
    seconds: Number(row.secs ?? 0),
    events: Number(row.events),
  }));
}

export type ScopedEvent = {
  eventId: number;
  employeeId: number;
  employee: string;
  department: string | null;
  activity: string;
  camera: string;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
};

/** Most recent events the caller may see. */
export async function getScopedRecentEvents(
  scope: Scope,
  limit = 8,
): Promise<ScopedEvent[]> {
  const evWhere = scopeEventWhere(scope);
  const rows = await query<
    RowDataPacket & {
      eventId: number;
      employeeId: number;
      employee: string;
      department: string | null;
      activity: string;
      camera: string;
      startTime: Date;
      endTime: Date | null;
      durationSeconds: number | null;
    }
  >(
    `SELECT e.event_ID AS eventId, em.emp_ID AS employeeId, em.full_name AS employee,
            d.dep_name AS department, a.activity_name AS activity,
            c.camera_name AS camera, e.start_time AS startTime,
            e.end_time AS endTime, e.duration_seconds AS durationSeconds
       FROM activity_event e
       JOIN employee em ON em.emp_ID = e.emp_ID
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
       JOIN camera c ON c.camera_ID = e.camera_ID
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
      WHERE ${evWhere.clause}
      ORDER BY e.start_time DESC, e.event_ID DESC
      LIMIT ?`,
    [...evWhere.params, limit],
  );
  return rows.map((row) => ({
    eventId: Number(row.eventId),
    employeeId: Number(row.employeeId),
    employee: row.employee,
    department: row.department,
    activity: row.activity,
    camera: row.camera,
    startTime: new Date(row.startTime).toISOString(),
    endTime: row.endTime ? new Date(row.endTime).toISOString() : null,
    durationSeconds: row.durationSeconds,
  }));
}

export type ScopedHourly = { hour: number; events: number };

/** Hour-of-day concentration within the scope. */
export async function getScopedHourly(scope: Scope, range: DateRange): Promise<ScopedHourly[]> {
  const r = sqlRange(range);
  const evWhere = scopeEventWhere(scope);
  const rows = await query<RowDataPacket & { hour: number; events: number }>(
    `SELECT HOUR(e.start_time) AS hour, COUNT(*) AS events
       FROM activity_event e
       ${scopeEmployeeJoin(scope)}
      WHERE ${r.clause} AND ${evWhere.clause}
      GROUP BY hour`,
    [...r.params, ...evWhere.params],
  );
  const map = new Map(rows.map((row) => [Number(row.hour), Number(row.events)]));
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    events: map.get(hour) ?? 0,
  }));
}
