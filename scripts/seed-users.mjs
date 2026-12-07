import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Provision the organisation-wide accounts with strong random passwords.
 * Credentials are written to wave-admin-credentials.txt (gitignored) and
 * printed once, so they are never hard-coded in the repository.
 *
 * Only the whole-workspace roles live here. Individual Employee and Department
 * Manager accounts are linked to a specific person or department and are
 * created by scripts/seed-rbac.mjs instead (npm run db:rbac).
 */
const DEMO_USERS = [
  { username: "admin", fullName: "System Administrator", role: "admin" },
  { username: "analyst", fullName: "Operations Analyst", role: "analyst" },
];

function strongPassword() {
  // 20 chars from a shell-safe alphabet, ~117 bits of entropy.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = crypto.randomBytes(24);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "root",
    database: process.env.DB_NAME ?? "employee_monitoring",
  });

  const results = [];

  for (const user of DEMO_USERS) {
    const [existing] = await conn.query(
      "SELECT user_ID FROM user_account WHERE username = ?",
      [user.username],
    );

    const password = strongPassword();
    const hash = await bcrypt.hash(password, 12);

    if (existing.length > 0) {
      await conn.query(
        `UPDATE user_account
            SET password_hash = ?, role = ?, full_name = ?, is_active = 1,
                failed_logins = 0, locked_until = NULL, must_change_pw = 0
          WHERE username = ?`,
        [hash, user.role, user.fullName, user.username],
      );
      results.push({ ...user, password, action: "updated" });
    } else {
      await conn.query(
        `INSERT INTO user_account
           (username, full_name, email, password_hash, role, is_active, must_change_pw)
         VALUES (?, ?, ?, ?, ?, 1, 0)`,
        [
          user.username,
          user.fullName,
          `${user.username}@wave.local`,
          hash,
          user.role,
        ],
      );
      results.push({ ...user, password, action: "created" });
    }
  }

  await conn.end();

  const lines = [
    "WAVE dashboard credentials",
    "==========================",
    `Generated: ${new Date().toISOString()}`,
    "",
    "These passwords are randomly generated and stored only as bcrypt hashes",
    "in the database. Change them after first sign-in.",
    "",
    ...results.map(
      (r) =>
        `${r.role.padEnd(8)}  username: ${r.username.padEnd(10)}  password: ${r.password}   (${r.action})`,
    ),
    "",
  ].join("\n");

  const outPath = path.join(process.cwd(), "wave-admin-credentials.txt");
  fs.writeFileSync(outPath, lines, "utf8");

  console.log(lines);
  console.log(`Saved to ${outPath}`);
}

main().catch((error) => {
  console.error("Failed to provision users:", error.message);
  process.exit(1);
});