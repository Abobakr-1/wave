import "server-only";
import { query, queryOne, type RowDataPacket } from "../db";
import { eachDay, sqlRange, type DateRange } from "../range";

const PRESENT_WINDOW_MINUTES = 10; // open event freshness for "currently detected"

export type Kpis = {
  totalEmployees: number;
  activeEmployees: number;
  presentNow: number;
  totalEvents: number;
  eventsInRange: number;
  activeSecondsInRange: number;
  awaySecondsInRange: number;
  avgSessionSeconds: number;
  onlineCameras: number;
  totalCameras: number;
  lastEventAt: string | null;
};

/** Headline numbers for the overview. Every value is a real aggregate. */
export async function getKpis(range: DateRange): Promise<Kpis> {
  const r = sqlRange(range);
  const [employees, events, presence, cams, last] = await Promise.all([
    queryOne<RowDataPacket & { total: number; active: number | null }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active
         FROM employee`,
    ),
    queryOne<
      RowDataPacket & {
        in_range: number | null;
        active_secs: number | null;
        away_secs: number | null;
        avg_session: number | null;
        total: number;
      }
    >(
      `SELECT
         SUM(CASE WHEN ${r.clause} THEN 1 ELSE 0 END) AS in_range,
         SUM(CASE WHEN ${r.clause} AND a.activity_name = 'Active'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs,
         SUM(CASE WHEN ${r.clause} AND a.activity_name = 'Away'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS away_secs,
         AVG(CASE WHEN ${r.clause} AND e.duration_seconds IS NOT NULL
                  THEN e.duration_seconds END) AS avg_session,
         COUNT(*) AS total
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID`,
      [...r.params, ...r.params, ...r.params, ...r.params],
    ),
    queryOne<RowDataPacket & { present: number }>(
      `SELECT COUNT(DISTINCT emp_ID) AS present
         FROM activity_event
        WHERE end_time IS NULL
          AND start_time >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [PRESENT_WINDOW_MINUTES],
    ),
    queryOne<RowDataPacket & { online: number | null; total: number }>(
      `SELECT
         SUM(CASE WHEN status = 'online'
                   AND (last_seen_at IS NULL
                        OR last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE))
                  THEN 1 ELSE 0 END) AS online,
         COUNT(*) AS total
       FROM camera`,
    ),
    queryOne<RowDataPacket & { last_event: Date | null }>(
      `SELECT MAX(start_time) AS last_event FROM activity_event`,
    ),
  ]);

  return {
    totalEmployees: Number(employees?.total ?? 0),
    activeEmployees: Number(employees?.active ?? 0),
    presentNow: Number(presence?.present ?? 0),
    totalEvents: Number(events?.total ?? 0),
    eventsInRange: Number(events?.in_range ?? 0),
    activeSecondsInRange: Number(events?.active_secs ?? 0),
    awaySecondsInRange: Number(events?.away_secs ?? 0),
    avgSessionSeconds: Math.round(Number(events?.avg_session ?? 0)),
    onlineCameras: Number(cams?.online ?? 0),
    totalCameras: Number(cams?.total ?? 0),
    lastEventAt: last?.last_event ? new Date(last.last_event).toISOString() : null,
  };
}

export type DailyPoint = { day: string; events: number; activeSeconds: number };

/** Events and active seconds per calendar day across the range. */
export async function getDailySeries(range: DateRange): Promise<DailyPoint[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & { day: string; events: number; secs: number | null }
  >(
    `SELECT DATE_FORMAT(e.start_time, '%Y-%m-%d') AS day,
            COUNT(*) AS events,
            SUM(CASE WHEN a.activity_name = 'Active'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS secs
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${r.clause}
      GROUP BY day
      ORDER BY day`,
    r.params,
  );

  const byDay = new Map(rows.map((row) => [row.day, row]));
  return eachDay(range.from, range.to).map((day) => {
    const row = byDay.get(day);
    return {
      day,
      events: Number(row?.events ?? 0),
      activeSeconds: Number(row?.secs ?? 0),
    };
  });
}

export type DistributionSlice = { name: string; seconds: number; events: number };

/** Activity-type breakdown for the range. */
export async function getActivityDistribution(
  range: DateRange,
): Promise<DistributionSlice[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & { name: string; secs: number | null; events: number }
  >(
    `SELECT a.activity_name AS name,
            SUM(COALESCE(e.duration_seconds, 0)) AS secs,
            COUNT(*) AS events
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${r.clause}
      GROUP BY a.activity_name
      ORDER BY secs DESC`,
    r.params,
  );
  return rows.map((row) => ({
    name: row.name,
    seconds: Number(row.secs ?? 0),
    events: Number(row.events),
  }));
}

export type DepartmentStat = {
  depId: number;
  department: string;
  employees: number;
  events: number;
  activeSeconds: number;
};

/** Per-department rollup for comparison charts. */
export async function getDepartmentStats(
  range: DateRange,
): Promise<DepartmentStat[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & {
      depId: number;
      department: string;
      employees: number;
      events: number | null;
      activeSeconds: number | null;
    }
  >(
    `SELECT d.dep_ID AS depId,
            d.dep_name AS department,
            COUNT(DISTINCT em.emp_ID) AS employees,
            COALESCE(SUM(ev.cnt), 0) AS events,
            COALESCE(SUM(ev.active_secs), 0) AS activeSeconds
       FROM department d
       LEFT JOIN employee em ON em.dep_ID = d.dep_ID
       LEFT JOIN (
         SELECT e.emp_ID,
                COUNT(*) AS cnt,
                SUM(CASE WHEN a.activity_name = 'Active'
                         THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs
           FROM activity_event e
           JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
          WHERE ${r.clause}
          GROUP BY e.emp_ID
       ) ev ON ev.emp_ID = em.emp_ID
      GROUP BY d.dep_ID, d.dep_name
      ORDER BY activeSeconds DESC`,
    r.params,
  );
  return rows.map((row) => ({
    depId: Number(row.depId),
    department: row.department,
    employees: Number(row.employees),
    events: Number(row.events ?? 0),
    activeSeconds: Number(row.activeSeconds ?? 0),
  }));
}

export type RecentEvent = {
  eventId: number;
  employee: string;
  employeeId: number;
  activity: string;
  camera: string;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
  department: string | null;
};

export async function getRecentEvents(limit = 8): Promise<RecentEvent[]> {
  const rows = await query<
    RowDataPacket & {
      eventId: number;
      employee: string;
      employeeId: number;
      activity: string;
      camera: string;
      startTime: Date;
      endTime: Date | null;
      durationSeconds: number | null;
      department: string | null;
    }
  >(
    `SELECT e.event_ID AS eventId,
            em.full_name AS employee,
            em.emp_ID AS employeeId,
            a.activity_name AS activity,
            c.camera_name AS camera,
            e.start_time AS startTime,
            e.end_time AS endTime,
            e.duration_seconds AS durationSeconds,
            d.dep_name AS department
       FROM activity_event e
       JOIN employee em ON em.emp_ID = e.emp_ID
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
       JOIN camera c ON c.camera_ID = e.camera_ID
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
      ORDER BY e.start_time DESC, e.event_ID DESC
      LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    eventId: Number(row.eventId),
    employee: row.employee,
    employeeId: Number(row.employeeId),
    activity: row.activity,
    camera: row.camera,
    startTime: new Date(row.startTime).toISOString(),
    endTime: row.endTime ? new Date(row.endTime).toISOString() : null,
    durationSeconds: row.durationSeconds,
    department: row.department,
  }));
}

export type HourlyBucket = { hour: number; events: number };

/** Activity concentration by hour of day, for staffing insight. */
export async function getHourlyHeat(range: DateRange): Promise<HourlyBucket[]> {
  const r = sqlRange(range);
  const rows = await query<RowDataPacket & { hour: number; events: number }>(
    `SELECT HOUR(e.start_time) AS hour, COUNT(*) AS events
       FROM activity_event e
      WHERE ${r.clause}
      GROUP BY hour
      ORDER BY hour`,
    r.params,
  );
  const map = new Map(rows.map((row) => [Number(row.hour), Number(row.events)]));
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    events: map.get(hour) ?? 0,
  }));
}