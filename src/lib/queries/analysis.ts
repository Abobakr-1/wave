import "server-only";
import { query, queryOne, type RowDataPacket } from "../db";
import { eachDay, sqlRange, type DateRange } from "../range";

/* ============================================================
   Data-analysis queries.

   Everything here reads the same recorded activity as the rest
   of the dashboard, but aggregates it for profiling rather than
   for live monitoring. Every number is an aggregate of real
   rows — nothing is generated or interpolated.
   ============================================================ */

export type DatasetProfile = {
  employeesTotal: number;
  employeesActive: number;
  departments: number;
  cameras: number;
  camerasOnline: number;
  eventsInRange: number;
  eventsAllTime: number;
  daysCovered: number;
  firstEventAt: string | null;
  lastEventAt: string | null;
  activeSeconds: number;
  notLookingSeconds: number;
  awaySeconds: number;
  avgSessionSeconds: number;
  activeEmployeesInRange: number;
};

/** One row summarising the whole dataset for the selected range. */
export async function getDatasetProfile(range: DateRange): Promise<DatasetProfile> {
  const r = sqlRange(range);
  const [head, cams, allTime] = await Promise.all([
    queryOne<
      RowDataPacket & {
        events: number | null;
        active_secs: number | null;
        notlooking_secs: number | null;
        away_secs: number | null;
        avg_session: number | null;
        first_event: Date | null;
        last_event: Date | null;
        distinct_days: number | null;
        people: number | null;
      }
    >(
      `SELECT
         COUNT(*) AS events,
         SUM(CASE WHEN a.activity_name = 'Active'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs,
         SUM(CASE WHEN a.activity_name = 'Not Looking at Screen'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS notlooking_secs,
         SUM(CASE WHEN a.activity_name = 'Away'
                  THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS away_secs,
         AVG(CASE WHEN e.duration_seconds IS NOT NULL THEN e.duration_seconds END) AS avg_session,
         MIN(e.start_time) AS first_event,
         MAX(e.start_time) AS last_event,
         COUNT(DISTINCT DATE(e.start_time)) AS distinct_days,
         COUNT(DISTINCT e.emp_ID) AS people
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${r.clause}`,
      r.params,
    ),
    queryOne<RowDataPacket & { total: number; online: number | null; depts: number }>(
      `SELECT (SELECT COUNT(*) FROM camera) AS total,
              (SELECT COUNT(*) FROM camera
                WHERE status = 'online'
                  AND (last_seen_at IS NULL
                       OR last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE))) AS online,
              (SELECT COUNT(*) FROM department) AS depts`,
    ),
    queryOne<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total FROM activity_event`,
    ),
  ]);

  const employees = await queryOne<RowDataPacket & { total: number; active: number | null }>(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active
       FROM employee`,
  );

  return {
    employeesTotal: Number(employees?.total ?? 0),
    employeesActive: Number(employees?.active ?? 0),
    departments: Number(cams?.depts ?? 0),
    cameras: Number(cams?.total ?? 0),
    camerasOnline: Number(cams?.online ?? 0),
    eventsInRange: Number(head?.events ?? 0),
    eventsAllTime: Number(allTime?.total ?? 0),
    daysCovered: Number(head?.distinct_days ?? 0),
    firstEventAt: head?.first_event ? new Date(head.first_event).toISOString() : null,
    lastEventAt: head?.last_event ? new Date(head.last_event).toISOString() : null,
    activeSeconds: Number(head?.active_secs ?? 0),
    notLookingSeconds: Number(head?.notlooking_secs ?? 0),
    awaySeconds: Number(head?.away_secs ?? 0),
    avgSessionSeconds: Math.round(Number(head?.avg_session ?? 0)),
    activeEmployeesInRange: Number(head?.people ?? 0),
  };
}

export type EmployeeAnalysis = {
  employeeId: number;
  fullName: string;
  department: string;
  jobTitle: string | null;
  events: number;
  activeSeconds: number;
  notLookingSeconds: number;
  awaySeconds: number;
  totalSeconds: number;
  activeShare: number;
  avgSessionSeconds: number;
  daysActive: number;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
};

/** Per-employee aggregation for the selected range, busiest first. */
export async function getEmployeeAnalysis(
  range: DateRange,
  limit = 200,
): Promise<EmployeeAnalysis[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & {
      employeeId: number;
      fullName: string;
      department: string | null;
      jobTitle: string | null;
      events: number;
      active_secs: number | null;
      notlooking_secs: number | null;
      away_secs: number | null;
      total_secs: number | null;
      avg_session: number | null;
      days_active: number | null;
      first_seen: Date | null;
      last_seen: Date | null;
    }
  >(
    `SELECT em.emp_ID AS employeeId,
            em.full_name AS fullName,
            d.dep_name AS department,
            em.job_title AS jobTitle,
            COUNT(e.event_ID) AS events,
            SUM(CASE WHEN a.activity_name = 'Active'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs,
            SUM(CASE WHEN a.activity_name = 'Not Looking at Screen'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS notlooking_secs,
            SUM(CASE WHEN a.activity_name = 'Away'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS away_secs,
            SUM(COALESCE(e.duration_seconds, 0)) AS total_secs,
            AVG(CASE WHEN e.duration_seconds IS NOT NULL THEN e.duration_seconds END) AS avg_session,
            COUNT(DISTINCT DATE(e.start_time)) AS days_active,
            MIN(e.start_time) AS first_seen,
            MAX(e.start_time) AS last_seen
       FROM activity_event e
       JOIN employee em ON em.emp_ID = e.emp_ID
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
      WHERE ${r.clause}
      GROUP BY em.emp_ID, em.full_name, d.dep_name, em.job_title
      HAVING events > 0
      ORDER BY total_secs DESC, em.full_name ASC
      LIMIT ?`,
    [...r.params, limit],
  );
  return rows.map((row) => {
    const total = Number(row.total_secs ?? 0);
    const active = Number(row.active_secs ?? 0);
    return {
      employeeId: Number(row.employeeId),
      fullName: row.fullName,
      department: row.department ?? "Unassigned",
      jobTitle: row.jobTitle,
      events: Number(row.events),
      activeSeconds: active,
      notLookingSeconds: Number(row.notlooking_secs ?? 0),
      awaySeconds: Number(row.away_secs ?? 0),
      totalSeconds: total,
      activeShare: total > 0 ? active / total : 0,
      avgSessionSeconds: Math.round(Number(row.avg_session ?? 0)),
      daysActive: Number(row.days_active ?? 0),
      firstSeenAt: row.first_seen ? new Date(row.first_seen).toISOString() : null,
      lastSeenAt: row.last_seen ? new Date(row.last_seen).toISOString() : null,
    };
  });
}

export type DepartmentAnalysis = {
  department: string;
  employees: number;
  events: number;
  totalSeconds: number;
  activeSeconds: number;
  avgPerEmployeeSeconds: number;
};

/** Per-department aggregation for comparison. */
export async function getDepartmentAnalysis(range: DateRange): Promise<DepartmentAnalysis[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & {
      department: string;
      employees: number;
      events: number | null;
      total_secs: number | null;
      active_secs: number | null;
    }
  >(
    `SELECT d.dep_name AS department,
            COUNT(DISTINCT em.emp_ID) AS employees,
            COALESCE(SUM(ev.cnt), 0) AS events,
            COALESCE(SUM(ev.total_secs), 0) AS total_secs,
            COALESCE(SUM(ev.active_secs), 0) AS active_secs
       FROM department d
       LEFT JOIN employee em ON em.dep_ID = d.dep_ID
       LEFT JOIN (
         SELECT e.emp_ID,
                COUNT(*) AS cnt,
                SUM(COALESCE(e.duration_seconds, 0)) AS total_secs,
                SUM(CASE WHEN a.activity_name = 'Active'
                         THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs
           FROM activity_event e
           JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
          WHERE ${r.clause}
          GROUP BY e.emp_ID
       ) ev ON ev.emp_ID = em.emp_ID
      GROUP BY d.dep_ID, d.dep_name
      ORDER BY total_secs DESC`,
    r.params,
  );
  return rows.map((row) => {
    const employees = Number(row.employees) || 1;
    return {
      department: row.department,
      employees: Number(row.employees),
      events: Number(row.events ?? 0),
      totalSeconds: Number(row.total_secs ?? 0),
      activeSeconds: Number(row.active_secs ?? 0),
      avgPerEmployeeSeconds: Math.round(Number(row.total_secs ?? 0) / employees),
    };
  });
}

export type WeekdayPattern = {
  weekday: number; // 0 = Sunday .. 6 = Saturday
  label: string;
  events: number;
  totalSeconds: number;
  activeSeconds: number;
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Activity concentration by day of week (MySQL DAYOFWEEK: 1 = Sunday). */
export async function getWeekdayPattern(range: DateRange): Promise<WeekdayPattern[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & { dow: number; events: number; total_secs: number | null; active_secs: number | null }
  >(
    `SELECT (DAYOFWEEK(e.start_time) - 1) AS dow,
            COUNT(*) AS events,
            SUM(COALESCE(e.duration_seconds, 0)) AS total_secs,
            SUM(CASE WHEN a.activity_name = 'Active'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs
       FROM activity_event e
       JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
      WHERE ${r.clause}
      GROUP BY dow
      ORDER BY dow`,
    r.params,
  );
  const byDow = new Map(rows.map((row) => [Number(row.dow), row]));
  return WEEKDAY_LABELS.map((label, weekday) => {
    const row = byDow.get(weekday);
    return {
      weekday,
      label,
      events: Number(row?.events ?? 0),
      totalSeconds: Number(row?.total_secs ?? 0),
      activeSeconds: Number(row?.active_secs ?? 0),
    };
  });
}

export type SessionBucket = { label: string; count: number };

/**
 * Distribution of closed interval lengths. Open intervals (still in progress)
 * have no duration and are reported separately as "Open" by the page.
 */
export async function getSessionBuckets(range: DateRange): Promise<SessionBucket[]> {
  const r = sqlRange(range);
  const rows = await query<RowDataPacket & { bucket: string; n: number }>(
    `SELECT
       CASE
         WHEN e.duration_seconds < 300  THEN 'Under 5 min'
         WHEN e.duration_seconds < 900  THEN '5–15 min'
         WHEN e.duration_seconds < 1800 THEN '15–30 min'
         WHEN e.duration_seconds < 3600 THEN '30–60 min'
         WHEN e.duration_seconds < 7200 THEN '1–2 hours'
         ELSE '2 hours +'
       END AS bucket,
       COUNT(*) AS n
       FROM activity_event e
      WHERE ${r.clause} AND e.duration_seconds IS NOT NULL
      GROUP BY bucket`,
    r.params,
  );
  const byLabel = new Map(rows.map((row) => [row.bucket, Number(row.n)]));
  const order = ["Under 5 min", "5–15 min", "15–30 min", "30–60 min", "1–2 hours", "2 hours +"];
  return order.map((label) => ({ label, count: byLabel.get(label) ?? 0 }));
}

export type HourlyAnalysis = { hour: number; events: number; totalSeconds: number };

/** Hour-of-day totals, using recorded durations rather than just counts. */
export async function getHourlyAnalysis(range: DateRange): Promise<HourlyAnalysis[]> {
  const r = sqlRange(range);
  const rows = await query<RowDataPacket & { hour: number; events: number; total_secs: number | null }>(
    `SELECT HOUR(e.start_time) AS hour,
            COUNT(*) AS events,
            SUM(COALESCE(e.duration_seconds, 0)) AS total_secs
       FROM activity_event e
      WHERE ${r.clause}
      GROUP BY hour
      ORDER BY hour`,
    r.params,
  );
  const map = new Map(rows.map((row) => [Number(row.hour), row]));
  return Array.from({ length: 24 }, (_, hour) => {
    const row = map.get(hour);
    return {
      hour,
      events: Number(row?.events ?? 0),
      totalSeconds: Number(row?.total_secs ?? 0),
    };
  });
}

export type DailyAnalysis = {
  day: string;
  events: number;
  people: number;
  totalSeconds: number;
  activeSeconds: number;
};

/** Per-day totals including how many distinct people were active. */
export async function getDailyAnalysis(range: DateRange): Promise<DailyAnalysis[]> {
  const r = sqlRange(range);
  const rows = await query<
    RowDataPacket & {
      day: string;
      events: number;
      people: number;
      total_secs: number | null;
      active_secs: number | null;
    }
  >(
    `SELECT DATE_FORMAT(e.start_time, '%Y-%m-%d') AS day,
            COUNT(*) AS events,
            COUNT(DISTINCT e.emp_ID) AS people,
            SUM(COALESCE(e.duration_seconds, 0)) AS total_secs,
            SUM(CASE WHEN a.activity_name = 'Active'
                     THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs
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
      people: Number(row?.people ?? 0),
      totalSeconds: Number(row?.total_secs ?? 0),
      activeSeconds: Number(row?.active_secs ?? 0),
    };
  });
}

export type DataQuality = {
  eventsInRange: number;
  openEvents: number;
  closedEvents: number;
  invertedIntervals: number;
  durationMismatches: number;
  nullDurationClosed: number;
  unmatched: number;
};

/**
 * Honest integrity checks over the recorded intervals.
 *  - invertedIntervals : closed events whose end_time precedes start_time
 *  - durationMismatches: recorded duration_seconds differs from end-start by >2s
 *  - nullDurationClosed: closed event with no recorded duration
 * These describe data-entry quality, not the monitored people.
 */
export async function getDataQuality(range: DateRange): Promise<DataQuality> {
  const r = sqlRange(range);
  const row = await queryOne<
    RowDataPacket & {
      events: number;
      open_events: number | null;
      inverted: number | null;
      mismatch: number | null;
      null_dur: number | null;
    }
  >(
    `SELECT
       COUNT(*) AS events,
       SUM(CASE WHEN e.end_time IS NULL THEN 1 ELSE 0 END) AS open_events,
       SUM(CASE WHEN e.end_time IS NOT NULL AND e.end_time < e.start_time THEN 1 ELSE 0 END) AS inverted,
       SUM(CASE WHEN e.end_time IS NOT NULL AND e.duration_seconds IS NOT NULL
                AND ABS(e.duration_seconds - TIMESTAMPDIFF(SECOND, e.start_time, e.end_time)) > 2
                THEN 1 ELSE 0 END) AS mismatch,
       SUM(CASE WHEN e.end_time IS NOT NULL AND e.duration_seconds IS NULL THEN 1 ELSE 0 END) AS null_dur
       FROM activity_event e
      WHERE ${r.clause}`,
    r.params,
  );
  const events = Number(row?.events ?? 0);
  const openEvents = Number(row?.open_events ?? 0);
  const inverted = Number(row?.inverted ?? 0);
  const mismatch = Number(row?.mismatch ?? 0);
  const nullDur = Number(row?.null_dur ?? 0);
  return {
    eventsInRange: events,
    openEvents,
    closedEvents: events - openEvents,
    invertedIntervals: inverted,
    durationMismatches: mismatch,
    nullDurationClosed: nullDur,
    unmatched: nullDur + inverted + mismatch,
  };
}
