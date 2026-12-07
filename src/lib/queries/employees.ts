import "server-only";
import { query, queryOne, execute, type RowDataPacket } from "../db";
import { sqlRange, type DateRange } from "../range";
import { scopeClause } from "../scope";
import type { Scope } from "../roles";

export type EmployeeListItem = {
  employeeId: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  status: string;
  departmentId: number;
  department: string;
  hiredOn: string | null;
  cameras: number;
  eventsInRange: number;
  lastSeenAt: string | null;
  activeSeconds: number;
};

export type EmployeeFilters = {
  search?: string;
  departmentId?: number | null;
  status?: string | null;
  sort?: "name" | "activity" | "recent";
  /** Row-level scope resolved from the session. Omitted = unrestricted. */
  scope?: Scope;
};

/** Directory listing with real per-employee aggregates for the selected range. */
export async function listEmployees(
  range: DateRange,
  filters: EmployeeFilters = {},
): Promise<EmployeeListItem[]> {
  const r = sqlRange(range);
  const where: string[] = ["1 = 1"];
  const params: unknown[] = [];

  if (filters.search) {
    where.push("(em.full_name LIKE ? OR em.email LIKE ? OR em.job_title LIKE ?)");
    const term = `%${filters.search}%`;
    params.push(term, term, term);
  }
  if (filters.departmentId) {
    where.push("em.dep_ID = ?");
    params.push(filters.departmentId);
  }
  if (filters.status) {
    where.push("em.status = ?");
    params.push(filters.status);
  }
  if (filters.scope) {
    const sc = scopeClause(filters.scope, { empId: "em.emp_ID", depId: "em.dep_ID" });
    where.push(sc.clause);
    params.push(...sc.params);
  }

  const orderBy =
    filters.sort === "activity"
      ? "agg.events DESC, em.full_name ASC"
      : filters.sort === "recent"
        ? "agg.last_seen IS NULL, agg.last_seen DESC, em.full_name ASC"
        : "em.full_name ASC";

  const rows = await query<
    RowDataPacket & {
      employeeId: number;
      fullName: string;
      email: string | null;
      phone: string | null;
      jobTitle: string | null;
      status: string;
      departmentId: number;
      department: string;
      hiredOn: Date | null;
      cameras: number;
      events: number | null;
      lastSeen: Date | null;
      activeSeconds: number | null;
    }
  >(
    `SELECT em.emp_ID AS employeeId,
            em.full_name AS fullName,
            em.email, em.phone, em.job_title AS jobTitle, em.status,
            em.dep_ID AS departmentId,
            d.dep_name AS department,
            em.hired_on AS hiredOn,
            (SELECT COUNT(*) FROM camera c WHERE c.emp_ID = em.emp_ID) AS cameras,
            COALESCE(agg.events, 0) AS events,
            agg.last_seen AS lastSeen,
            COALESCE(agg.active_secs, 0) AS activeSeconds
       FROM employee em
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
       LEFT JOIN (
         SELECT e.emp_ID,
                COUNT(*) AS events,
                MAX(e.start_time) AS last_seen,
                SUM(CASE WHEN a.activity_name = 'Active'
                         THEN COALESCE(e.duration_seconds, 0) ELSE 0 END) AS active_secs
           FROM activity_event e
           JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
          WHERE ${r.clause}
          GROUP BY e.emp_ID
       ) agg ON agg.emp_ID = em.emp_ID
      WHERE ${where.join(" AND ")}
      ORDER BY ${orderBy}`,
    [...r.params, ...params],
  );

  return rows.map((row) => ({
    employeeId: Number(row.employeeId),
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    jobTitle: row.jobTitle,
    status: row.status,
    departmentId: Number(row.departmentId),
    department: row.department,
    hiredOn: row.hiredOn ? new Date(row.hiredOn).toISOString().slice(0, 10) : null,
    cameras: Number(row.cameras),
    eventsInRange: Number(row.events ?? 0),
    lastSeenAt: row.lastSeen ? new Date(row.lastSeen).toISOString() : null,
    activeSeconds: Number(row.activeSeconds ?? 0),
  }));
}

export type EmployeeDetail = {
  employeeId: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  status: string;
  departmentId: number;
  department: string;
  departmentDescription: string | null;
  hiredOn: string | null;
  createdAt: string | null;
  totalEvents: number;
  totalActiveSeconds: number;
  lastSeenAt: string | null;
  cameras: Array<{
    cameraId: number;
    name: string;
    location: string | null;
    status: string;
    online: boolean;
    lastSeenAt: string | null;
  }>;
};

export async function getEmployee(employeeId: number): Promise<EmployeeDetail | null> {
  const row = await queryOne<
    RowDataPacket & {
      employeeId: number;
      fullName: string;
      email: string | null;
      phone: string | null;
      jobTitle: string | null;
      status: string;
      departmentId: number;
      department: string;
      departmentDescription: string | null;
      hiredOn: Date | null;
      createdAt: Date | null;
      totalEvents: number;
      totalActiveSeconds: number | null;
      lastSeen: Date | null;
    }
  >(
    `SELECT em.emp_ID AS employeeId,
            em.full_name AS fullName,
            em.email, em.phone, em.job_title AS jobTitle, em.status,
            em.dep_ID AS departmentId,
            em.hired_on AS hiredOn, em.created_at AS createdAt,
            d.dep_name AS department,
            d.dep_description AS departmentDescription,
            (SELECT COUNT(*) FROM activity_event e WHERE e.emp_ID = em.emp_ID) AS totalEvents,
            (SELECT SUM(COALESCE(e.duration_seconds, 0))
               FROM activity_event e
               JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
              WHERE e.emp_ID = em.emp_ID AND a.activity_name = 'Active') AS totalActiveSeconds,
            (SELECT MAX(e.start_time) FROM activity_event e WHERE e.emp_ID = em.emp_ID) AS lastSeen
       FROM employee em
       LEFT JOIN department d ON d.dep_ID = em.dep_ID
      WHERE em.emp_ID = ?
      LIMIT 1`,
    [employeeId],
  );

  if (!row) return null;

  const cameras = await query<
    RowDataPacket & {
      cameraId: number;
      name: string;
      location: string | null;
      status: string | null;
      lastSeenAt: Date | null;
      online: number;
    }
  >(
    `SELECT camera_ID AS cameraId, camera_name AS name, location, status,
            last_seen_at AS lastSeenAt,
            CASE WHEN status = 'online'
                      AND (last_seen_at IS NULL
                           OR last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE))
                 THEN 1 ELSE 0 END AS online
       FROM camera WHERE emp_ID = ? ORDER BY camera_name`,
    [employeeId],
  );

  return {
    employeeId: Number(row.employeeId),
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    jobTitle: row.jobTitle,
    status: row.status,
    departmentId: Number(row.departmentId),
    department: row.department,
    departmentDescription: row.departmentDescription,
    hiredOn: row.hiredOn ? new Date(row.hiredOn).toISOString().slice(0, 10) : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
    totalEvents: Number(row.totalEvents),
    totalActiveSeconds: Number(row.totalActiveSeconds ?? 0),
    lastSeenAt: row.lastSeen ? new Date(row.lastSeen).toISOString() : null,
    cameras: cameras.map((c) => ({
      cameraId: Number(c.cameraId),
      name: c.name,
      location: c.location,
      status: c.status ?? "offline",
      online: Number(c.online) === 1,
      lastSeenAt: c.lastSeenAt ? new Date(c.lastSeenAt).toISOString() : null,
    })),
  };
}

export type Department = { departmentId: number; name: string; description: string | null; employees: number };

export async function listDepartments(scope?: Scope): Promise<Department[]> {
  // A manager sees only their own department; other scopes see them all.
  const only =
    scope && scope.kind === "department" ? "WHERE d.dep_ID = ?" : "";
  const params = scope && scope.kind === "department" ? [scope.departmentId] : [];
  const rows = await query<
    RowDataPacket & { departmentId: number; name: string; description: string | null; employees: number }
  >(
    `SELECT d.dep_ID AS departmentId, d.dep_name AS name, d.dep_description AS description,
            (SELECT COUNT(*) FROM employee e WHERE e.dep_ID = d.dep_ID) AS employees
       FROM department d
       ${only}
      ORDER BY d.dep_name`,
    params,
  );
  return rows.map((r) => ({
    departmentId: Number(r.departmentId),
    name: r.name,
    description: r.description,
    employees: Number(r.employees),
  }));
}

export type ActivityType = { activityTypeId: number; name: string; description: string | null };

export async function listActivityTypes(): Promise<ActivityType[]> {
  const rows = await query<RowDataPacket & { id: number; name: string; description: string | null }>(
    `SELECT activity_type_ID AS id, activity_name AS name, description
       FROM activity_type ORDER BY activity_type_ID`,
  );
  return rows.map((r) => ({ activityTypeId: Number(r.id), name: r.name, description: r.description }));
}

export async function createEmployee(input: {
  fullName: string;
  departmentId: number;
  email: string | null;
  jobTitle: string | null;
  phone: string | null;
  status: string;
  hiredOn: string | null;
}): Promise<number> {
  const result = await execute(
    `INSERT INTO employee (full_name, dep_ID, job_title, email, phone, status, hired_on)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.fullName,
      input.departmentId,
      input.jobTitle,
      input.email,
      input.phone,
      input.status,
      input.hiredOn,
    ],
  );
  return Number(result.insertId);
}

export async function updateEmployee(
  employeeId: number,
  input: {
    fullName: string;
    departmentId: number;
    email: string | null;
    jobTitle: string | null;
    phone: string | null;
    status: string;
    hiredOn: string | null;
  },
): Promise<void> {
  await execute(
    `UPDATE employee
        SET full_name = ?, dep_ID = ?, job_title = ?, email = ?, phone = ?,
            status = ?, hired_on = ?
      WHERE emp_ID = ?`,
    [
      input.fullName,
      input.departmentId,
      input.jobTitle,
      input.email,
      input.phone,
      input.status,
      input.hiredOn,
      employeeId,
    ],
  );
}

/**
 * Deleting an employee cascades to their cameras and user account at the
 * database level. Historical activity_event rows would be orphaned by the
 * schema's ON DELETE CASCADE, so deletion is only permitted when the employee
 * has no recorded activity.
 */
export async function deleteEmployee(employeeId: number): Promise<void> {
  const count = await queryOne<RowDataPacket & { n: number }>(
    `SELECT COUNT(*) AS n FROM activity_event WHERE emp_ID = ?`,
    [employeeId],
  );
  if (Number(count?.n ?? 0) > 0) {
    throw new Error(
      "This employee has recorded activity and cannot be deleted. Set their status to inactive instead.",
    );
  }
  const cams = await query<RowDataPacket & { camera_ID: number }>(
    `SELECT camera_ID FROM camera WHERE emp_ID = ?`,
    [employeeId],
  );
  for (const cam of cams) {
    await execute(`DELETE FROM device_telemetry WHERE camera_ID = ?`, [cam.camera_ID]);
  }
  await execute(`DELETE FROM camera WHERE emp_ID = ?`, [employeeId]);
  await execute(`DELETE FROM employee WHERE emp_ID = ?`, [employeeId]);
}

/** True when the email is already used by a different employee. */
export async function emailInUse(email: string, excludeId?: number): Promise<boolean> {
  const row = await queryOne<RowDataPacket & { n: number }>(
    `SELECT COUNT(*) AS n FROM employee WHERE email = ? AND emp_ID <> ?`,
    [email, excludeId ?? 0],
  );
  return Number(row?.n ?? 0) > 0;
}
/**
 * Resolve a department id to its display name.
 *
 * Used where a report or PDF needs to name the department in prose. Returns
 * null when the id does not exist, so callers can fall back rather than
 * printing a bare id to the reader.
 */
export async function departmentName(departmentId: number): Promise<string | null> {
  const row = await queryOne<RowDataPacket & { name: string }>(
    `SELECT dep_name AS name FROM department WHERE dep_ID = ? LIMIT 1`,
    [departmentId],
  );
  return row?.name ?? null;
}
