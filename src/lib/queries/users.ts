import "server-only";
import { query, queryOne, execute, type RowDataPacket } from "../db";
import type { Role } from "../roles";

export type ManagedUser = {
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: string;
  isActive: boolean;
  employeeId: number | null;
  employeeName: string | null;
  /** Department this account manages (manager role only). */
  departmentId: number | null;
  departmentName: string | null;
  lastLoginAt: string | null;
  failedLogins: number;
  lockedUntil: string | null;
  createdAt: string;
};

export async function listUsers(): Promise<ManagedUser[]> {
  const rows = await query<
    RowDataPacket & {
      user_ID: number;
      username: string;
      full_name: string | null;
      email: string | null;
      role: string;
      is_active: number;
      emp_ID: number | null;
      employee_name: string | null;
      dep_ID: number | null;
      department_name: string | null;
      last_login_at: Date | null;
      failed_logins: number;
      locked_until: Date | null;
      created_at: Date;
    }
  >(
    `SELECT u.user_ID, u.username, u.full_name, u.email, u.role, u.is_active,
            u.emp_ID, e.full_name AS employee_name,
            u.dep_ID, d.dep_name AS department_name,
            u.last_login_at, u.failed_logins, u.locked_until, u.created_at
       FROM user_account u
       LEFT JOIN employee e ON e.emp_ID = u.emp_ID
       LEFT JOIN department d ON d.dep_ID = u.dep_ID
      ORDER BY u.role, u.username`,
  );

  return rows.map((r) => ({
    userId: Number(r.user_ID),
    username: r.username,
    fullName: r.full_name ?? r.username,
    email: r.email,
    role: r.role,
    isActive: Number(r.is_active) === 1,
    employeeId: r.emp_ID === null ? null : Number(r.emp_ID),
    employeeName: r.employee_name,
    departmentId: r.dep_ID === null ? null : Number(r.dep_ID),
    departmentName: r.department_name,
    lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
    failedLogins: Number(r.failed_logins),
    lockedUntil: r.locked_until ? new Date(r.locked_until).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function getUser(userId: number): Promise<ManagedUser | null> {
  const all = await listUsers();
  return all.find((u) => u.userId === userId) ?? null;
}

export async function createUser(input: {
  username: string;
  fullName: string;
  email: string | null;
  role: Role;
  passwordHash: string;
  employeeId: number | null;
  departmentId: number | null;
}): Promise<number> {
  const result = await execute(
    `INSERT INTO user_account
       (username, full_name, email, password_hash, role, emp_ID, dep_ID, is_active, must_change_pw)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
    [
      input.username,
      input.fullName,
      input.email,
      input.passwordHash,
      input.role,
      input.employeeId,
      input.departmentId,
    ],
  );
  return Number(result.insertId);
}

export async function updateUser(
  userId: number,
  input: {
    fullName: string;
    email: string | null;
    role: Role;
    isActive: boolean;
    employeeId: number | null;
    departmentId: number | null;
  },
): Promise<void> {
  await execute(
    `UPDATE user_account
        SET full_name = ?, email = ?, role = ?, is_active = ?, emp_ID = ?, dep_ID = ?
      WHERE user_ID = ?`,
    [
      input.fullName,
      input.email,
      input.role,
      input.isActive ? 1 : 0,
      input.employeeId,
      input.departmentId,
      userId,
    ],
  );
}

export async function setUserPassword(userId: number, passwordHash: string): Promise<void> {
  await execute(
    `UPDATE user_account
        SET password_hash = ?, failed_logins = 0, locked_until = NULL, must_change_pw = 1
      WHERE user_ID = ?`,
    [passwordHash, userId],
  );
}

export async function setUserActive(userId: number, active: boolean): Promise<void> {
  await execute(`UPDATE user_account SET is_active = ? WHERE user_ID = ?`, [
    active ? 1 : 0,
    userId,
  ]);
}

export async function deleteUser(userId: number): Promise<void> {
  await execute(`DELETE FROM user_account WHERE user_ID = ?`, [userId]);
}

/** Prevent removing the last active administrator. */
export async function adminCount(excludeUserId?: number): Promise<number> {
  const row = await queryOne<RowDataPacket & { n: number }>(
    `SELECT COUNT(*) AS n FROM user_account
      WHERE role = 'admin' AND is_active = 1 AND user_ID <> ?`,
    [excludeUserId ?? 0],
  );
  return Number(row?.n ?? 0);
}

export async function usernameTaken(username: string): Promise<boolean> {
  const row = await queryOne<RowDataPacket & { n: number }>(
    `SELECT COUNT(*) AS n FROM user_account WHERE username = ?`,
    [username],
  );
  return Number(row?.n ?? 0) > 0;
}

/* ------------------------------------------------------------ settings */

export type AppSettings = Record<string, string>;

export async function getSettings(): Promise<AppSettings> {
  const rows = await query<RowDataPacket & { setting_key: string; setting_value: string | null }>(
    `SELECT setting_key, setting_value FROM app_setting`,
  );
  const out: AppSettings = {};
  for (const row of rows) out[row.setting_key] = row.setting_value ?? "";
  return out;
}

const ALLOWED_KEYS = new Set([
  "org_name",
  "org_timezone",
  "retention_days",
  "privacy_show_identity",
  "privacy_frame_capture",
]);

export async function saveSettings(values: AppSettings): Promise<void> {
  for (const [key, value] of Object.entries(values)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    await execute(
      `INSERT INTO app_setting (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value.slice(0, 500)],
    );
  }
}