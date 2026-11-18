import mysql, { type Pool, type ResultSetHeader } from "mysql2/promise";
import type { RowDataPacket } from "mysql2";

export type { RowDataPacket };

/**
 * Single shared connection pool for the existing WAVE MySQL database.
 * Credentials come from the environment; the defaults match the local
 * MySQL 8.4 instance the Python CV pipeline already writes to.
 */
const globalForDb = globalThis as unknown as { wavePool?: Pool };

export const pool: Pool =
  globalForDb.wavePool ??
  mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "root",
    database: process.env.DB_NAME ?? "employee_monitoring",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    // The existing pipeline writes DATETIME in the server local timezone
    // (Python datetime.now() and MySQL NOW()). Read it back the same way so
    // instants are not shifted. Display timezone is applied in the UI layer.
    timezone: "local",
    dateStrings: false,
    charset: "utf8mb4",
  });

if (process.env.NODE_ENV !== "production") globalForDb.wavePool = pool;

/** Typed SELECT helper. Always use parameter placeholders, never string concat. */
export async function query<T extends RowDataPacket>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const [rows] = await pool.query<T[]>(sql, params);
  return rows;
}

/** Single-row helper. */
export async function queryOne<T extends RowDataPacket>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Write helper returning affected rows / insert id. */
export async function execute(
  sql: string,
  params: unknown[] = [],
): Promise<ResultSetHeader> {
  const [result] = await pool.query<ResultSetHeader>(sql, params);
  return result;
}

/** Run a set of statements inside a transaction. */
export async function transaction<T>(
  fn: (conn: mysql.PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
