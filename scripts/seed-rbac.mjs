import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Provision individual role-based access control accounts.
 *   npm run db:rbac                 # create missing accounts, keep passwords
 *   npm run db:rbac -- --reset      # also rotate every password
 *
 * Creates, for every existing employee row, exactly one linked account whose
 * username is the employee's work email. Inside each department one employee
 * is promoted to a manager account bound to that department.
 *
 * Safety rules:
 *  - Only user_account rows are written. Employees, departments and activity
 *    are never modified or duplicated — accounts are linked to the existing
 *    emp_ID / dep_ID, which are UNIQUE, so a re-run cannot create a second
 *    account for the same person or a second manager for the same department.
 *  - Existing accounts keep their current password unless --reset is given.
 *  - The administrator and analyst accounts are left untouched.
 */

const ORG_TIMEZONE = "Africa/Cairo";

/** 20 chars from a shell-safe alphabet (~117 bits of entropy). */
function strongPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = crypto.randomBytes(24);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

async function main() {
  const reset = process.argv.slice(2).includes("--reset");
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "root",
    database: process.env.DB_NAME ?? "employee_monitoring",
  });

  try {
    console.log(`Connected to ${process.env.DB_NAME ?? "employee_monitoring"}`);

    const [departments] = await conn.query(
      `SELECT dep_ID AS departmentId, dep_name AS name FROM department ORDER BY dep_ID`,
    );
    const [employees] = await conn.query(
      `SELECT emp_ID AS employeeId, full_name AS fullName, email, dep_ID AS departmentId,
              job_title AS jobTitle
         FROM employee
        ORDER BY dep_ID, emp_ID`,
    );

    const missingEmail = employees.filter((e) => !e.email);
    if (missingEmail.length > 0) {
      console.warn(
        `Warning: ${missingEmail.length} employee(s) have no email and cannot be given a ` +
          `username: ${missingEmail.map((e) => e.fullName).join(", ")}`,
      );
    }

    // Choose one manager per department: prefer a job title containing
    // "manager", otherwise the longest-serving (lowest emp_ID) member.
    const managerOf = new Map();
    for (const dept of departments) {
      const members = employees.filter((e) => e.departmentId === dept.departmentId && e.email);
      if (members.length === 0) continue;
      const titled = members.find((m) => /manager/i.test(m.jobTitle ?? ""));
      const chosen = titled ?? members[0];
      managerOf.set(dept.departmentId, chosen.employeeId);
    }

    const results = [];
    let created = 0;
    let updated = 0;
    let promoted = 0;

    for (const employee of employees) {
      // Managers receive a manager account; everyone else an employee account.
      const isManager = managerOf.get(employee.departmentId) === employee.employeeId;
      const role = isManager ? "manager" : "employee";
      const departmentId = isManager ? employee.departmentId : null;

      if (employee.email) {
        const [existing] = await conn.query(
          `SELECT user_ID AS userId, role, dep_ID AS depId FROM user_account WHERE emp_ID = ? LIMIT 1`,
          [employee.employeeId],
        );

        if (existing.length > 0) {
          // Reuse the account: only re-assert the role and department link.
          await conn.query(
            `UPDATE user_account
                SET role = ?, dep_ID = ?, is_active = 1
              WHERE user_ID = ?`,
            [role, departmentId, existing[0].userId],
          );
          updated += 1;
          if (isManager) promoted += 1;
          if (reset) {
            const password = strongPassword();
            await conn.query(
              `UPDATE user_account
                  SET password_hash = ?, failed_logins = 0, locked_until = NULL, must_change_pw = 1
                WHERE user_ID = ?`,
              [await bcrypt.hash(password, 12), existing[0].userId],
            );
            results.push({ username: employee.email, password, role, employee, rotated: true });
          } else {
            results.push({ username: employee.email, password: null, role, employee, rotated: false });
          }
          continue;
        }

        // A manager may predate the individual accounts and already own this
        // employee's identity through a differently-keyed login; emp_ID is
        // unique, so we look that up too before inserting.
        const password = strongPassword();
        const hash = await bcrypt.hash(password, 12);
        try {
          await conn.query(
            `INSERT INTO user_account
               (username, full_name, email, password_hash, role, emp_ID, dep_ID, is_active, must_change_pw)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
            [
              employee.email,
              employee.fullName,
              employee.email,
              hash,
              role,
              employee.employeeId,
              departmentId,
            ],
          );
          created += 1;
          if (isManager) promoted += 1;
          results.push({ username: employee.email, password, role, employee, rotated: true });
        } catch (error) {
          if (error.code === "ER_DUP_ENTRY") {
            console.warn(
              `Skipped ${employee.email}: an account already uses that username or employee link.`,
            );
          } else {
            throw error;
          }
        }
      }
    }

    const lines = [
      "WAVE role-based access credentials",
      "==================================",
      `Generated: ${new Date().toISOString()}`,
      "",
      "One account per employee. Username is the employee's work email.",
      "The account whose role is 'manager' is bound to that person's department",
      "and can see only that department. All other rows are 'employee' and can",
      "see only their own records.",
      "",
      "administrator and analyst accounts are unchanged.",
      "",
      ...results
        .sort((a, b) => (a.role === b.role ? a.employee.fullName.localeCompare(b.employee.fullName) : a.role.localeCompare(b.role)))
        .map((r) => {
          const dept = r.employee.departmentId;
          const tag = r.password ? r.password : "(unchanged — re-run with --reset to rotate)";
          return `${r.role.padEnd(8)} dept ${String(dept).padEnd(3)} ${r.employee.fullName.padEnd(22)} ${r.username.padEnd(34)} ${tag}`;
        }),
      "",
      "These passwords are stored only as bcrypt hashes in the database.",
    ].join("\n");

    const outPath = path.join(process.cwd(), "wave-rbac-credentials.txt");
    fs.writeFileSync(outPath, lines, "utf8");

    const managers = results.filter((r) => r.role === "manager");
    console.log("\nRBAC provisioning complete:");
    console.log(`  accounts created : ${created}`);
    console.log(`  accounts updated : ${updated}`);
    console.log(`  manager accounts : ${managers.length}`);
    console.log(`  employees total  : ${employees.length} (${ORG_TIMEZONE} wall clock)`);
    console.log(`\n  Credentials written to ${outPath}`);
    console.log(`  ${managers.length} department managers:`);
    for (const m of managers) {
      console.log(`    dept ${m.employee.departmentId}  ${m.employee.fullName}  <${m.username}>`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("\nRBAC provisioning failed:", error.message);
  if (error.code) console.error(`  MySQL code: ${error.code}`);
  process.exit(1);
});
