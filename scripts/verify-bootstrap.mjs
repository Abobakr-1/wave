// Bootstrap test: prove scripts/migrate.sql can take a database from the
// ORIGINAL pre-WAVE schema to the fully migrated schema.
//
// Every earlier db:setup run happened against an already-migrated database,
// which only proved idempotency - never that the migration can build the
// schema from scratch. This test closes that gap against a scratch database,
// so the real employee_monitoring data is never touched.
import mysql from "mysql2/promise";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const DB = {
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "root",
};

const SCRATCH = "wave_bootstrap_test";
const BACKUP = path.join(process.cwd(), "backups", "pre_wave_backup.sql");

// Columns/tables the migration is supposed to ADD.
const EXPECT_COLUMNS = [
  ["user_account", "full_name"], ["user_account", "email"], ["user_account", "is_active"],
  ["user_account", "must_change_pw"], ["user_account", "failed_logins"],
  ["user_account", "locked_until"], ["user_account", "last_login_at"],
  ["user_account", "created_at"], ["user_account", "updated_at"],
  ["employee", "phone"], ["employee", "status"], ["employee", "hired_on"], ["employee", "created_at"],
  ["camera", "device_uid"], ["camera", "ip_address"], ["camera", "firmware"],
  ["camera", "last_seen_at"], ["camera", "created_at"],
];
const EXPECT_TABLES = ["audit_log", "device_telemetry", "app_setting"];

async function main() {
  const root = await mysql.createConnection(DB);

  console.log(`Scratch database: ${SCRATCH}`);
  await root.query(`DROP DATABASE IF EXISTS \`${SCRATCH}\``);
  await root.query(`CREATE DATABASE \`${SCRATCH}\` CHARACTER SET utf8mb4`);

  // 1. Restore the ORIGINAL pre-WAVE schema into the scratch database.
  //    The dump contains CREATE DATABASE / USE for employee_monitoring, so its
  //    statements are rewritten to target the scratch database instead.
  const dump = fs.readFileSync(BACKUP, "utf8")
    .replace(/CREATE DATABASE[^;]*`employee_monitoring`[^;]*;/gi, "")
    .replace(/USE `employee_monitoring`;/gi, `USE \`${SCRATCH}\`;`);

  const scratch = await mysql.createConnection({ ...DB, database: SCRATCH, multipleStatements: true });
  await scratch.query(dump);
  console.log("Restored original schema from backups/pre_wave_backup.sql");

  const [before] = await scratch.query(
    "SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME", [SCRATCH]);
  const beforeTables = before.map((r) => r.t);
  console.log("  tables before migration:", beforeTables.join(", "));

  const [beforeCols] = await scratch.query(
    `SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=?`, [SCRATCH]);
  const beforeColSet = new Set(beforeCols.map((r) => `${r.t}.${r.c}`));
  await scratch.end();

  // 2. Run the migration against the scratch database via the real script.
  console.log("\nRunning scripts/setup-db.mjs against the scratch database...");
  const out = execFileSync(process.execPath, ["scripts/setup-db.mjs"], {
    env: { ...process.env, DB_NAME: SCRATCH },
    encoding: "utf8",
  });
  const applied = out.match(/Migration complete: (\d+)\/(\d+)/);
  console.log("  ", applied ? applied[0] : "(summary line not found)");

  // 3. Verify the result.
  const check = await mysql.createConnection({ ...DB, database: SCRATCH });
  const [after] = await check.query(
    "SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME", [SCRATCH]);
  const afterTables = after.map((r) => r.t);

  const [afterCols] = await check.query(
    `SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=?`, [SCRATCH]);

  const failures = [];

  for (const table of EXPECT_TABLES) {
    if (!afterTables.includes(table)) failures.push(`missing table: ${table}`);
  }
  for (const [t, c] of EXPECT_COLUMNS) {
    if (!afterCols.some((r) => r.t === t && r.c === c)) failures.push(`missing column: ${t}.${c}`);
  }
  // Original columns must survive.
  for (const key of beforeColSet) {
    const [t, c] = key.split(".");
    if (!afterCols.some((r) => r.t === t && r.c === c)) failures.push(`DROPPED original column: ${key}`);
  }
  // Original tables must survive.
  for (const t of beforeTables) {
    if (!afterTables.includes(t)) failures.push(`DROPPED original table: ${t}`);
  }
  // Settings seeded.
  const [settings] = await check.query("SELECT setting_key k FROM app_setting ORDER BY setting_key");
  const settingKeys = settings.map((r) => r.k);
  for (const want of ["org_name", "org_timezone", "retention_days", "privacy_show_identity", "privacy_frame_capture"]) {
    if (!settingKeys.includes(want)) failures.push(`missing app_setting: ${want}`);
  }
  await check.end();
  await root.end();

  console.log("\nTables after migration:", afterTables.join(", "));
  console.log(`Columns: ${beforeColSet.size} before -> ${afterCols.length} after`);

  if (failures.length) {
    console.error("\nBOOTSTRAP FAILED:");
    failures.forEach((f) => console.error("  -", f));
    process.exitCode = 1;
  } else {
    console.log("\nBOOTSTRAP OK: migration builds the full schema from the original database.");
  }

  // 4. Clean up the scratch database.
  const cleanup = await mysql.createConnection(DB);
  await cleanup.query(`DROP DATABASE IF EXISTS \`${SCRATCH}\``);
  await cleanup.end();
  console.log(`Scratch database dropped.`);
}

main().catch((error) => {
  console.error("\nBootstrap test error:", error.message);
  process.exitCode = 1;
});