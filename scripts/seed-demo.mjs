import mysql from "mysql2/promise";

/**
 * Populate the WAVE database with realistic demo activity.
 *
 * npm run db:demo
 * npm run db:demo -- --days 90
 * npm run db:demo -- --purge
 *
 * Safety rules:
 *  - Only rows this script owns are removed (employees with @wave.demo emails
 *    and cameras whose device_uid starts with "DEMO-"). Real records written by
 *    the ESP32/Python pipeline are never touched.
 *  - Re-running replaces the demo set instead of duplicating it.
 *  - --purge removes the demo set and exits without inserting.
 *
 * Activity is written as closed intervals (one row per state change), matching
 * how the existing pipeline stores events. Timestamps are local wall-clock
 * DATETIME values, consistent with the Python writer and MySQL NOW().
 */

const DEMO_EMAIL_DOMAIN = "@wave.demo";
const DEMO_UID_PREFIX = "DEMO-";
const ORG_TIMEZONE = "Africa/Cairo";

const DEPARTMENTS = [
  { name: "Engineering", description: "Product and platform engineering" },
  { name: "Operations", description: "Day-to-day service delivery" },
  { name: "People Operations", description: "Recruiting, onboarding and welfare" },
  { name: "Finance", description: "Accounts, payroll and reporting" },
];

const EMPLOYEES = [
  { fullName: "Mariam Adel", department: "Engineering", jobTitle: "Senior Backend Engineer", phone: "+20 100 000 0101", hiredOn: "2023-02-13" },
  { fullName: "Youssef Kareem", department: "Engineering", jobTitle: "Frontend Engineer", phone: "+20 100 000 0102", hiredOn: "2024-06-03" },
  { fullName: "Salma Nabil", department: "Operations", jobTitle: "Operations Coordinator", phone: "+20 100 000 0103", hiredOn: "2022-09-19" },
  { fullName: "Omar Hegazy", department: "Operations", jobTitle: "Shift Supervisor", phone: "+20 100 000 0104", hiredOn: "2021-11-08" },
  { fullName: "Nourhan Samir", department: "People Operations", jobTitle: "People Partner", phone: "+20 100 000 0105", hiredOn: "2024-01-15" },
  { fullName: "Khaled Mansour", department: "Finance", jobTitle: "Financial Analyst", phone: "+20 100 000 0106", hiredOn: "2023-07-24" },
];

const ACTIVITY = {
  active: 1,      // Active — detected and looking at the screen
  notLooking: 2,  // Not Looking at Screen
  away: 3,        // Away — not detected
};

// ---------------------------------------------------------------------------
// Deterministic pseudo-randomness so demo data is stable across runs.
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function localDateString(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localDateTimeString(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${localDateString(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function slug(name) {
  return name.toLowerCase().replace(/[^a-z]+/g, ".");
}

// ---------------------------------------------------------------------------

function buildSessions({ days, rand, employees }) {
  const rows = [];
  const now = new Date();
  const openCutoff = new Date(now.getTime() - 3 * 60 * 1000);

  for (const employee of employees) {
    // Each employee has a stable weekday rhythm, with some variability.
    const startHour = 8 + rand() * 1.5;
    const endHour = 16.5 + rand() * 1.5;

    for (let dayOffset = days - 1; dayOffset >= 0; dayOffset -= 1) {
      const day = new Date(now);
      day.setDate(day.getDate() - dayOffset);
      day.setHours(0, 0, 0, 0);

      const weekday = day.getDay();
      // Fri/Sat weekend for the configured locale; occasional remote/leave day.
      if (weekday === 5 || weekday === 6) continue;
      if (rand() < 0.08) continue;

      const sessionStart = new Date(day);
      sessionStart.setHours(0, 0, 0, 0);
      sessionStart.setMinutes(Math.round((startHour + (rand() - 0.5) * 0.75) * 60));

      const sessionEnd = new Date(day);
      sessionEnd.setHours(0, 0, 0, 0);
      sessionEnd.setMinutes(Math.round((endHour + (rand() - 0.5) * 1.0) * 60));

      // Lunch break opening.
      const breakStart = new Date(sessionStart);
      breakStart.setMinutes(breakStart.getMinutes() + 210 + Math.round(rand() * 60));
      const breakEnd = new Date(breakStart);
      breakEnd.setMinutes(breakEnd.getMinutes() + 30 + Math.round(rand() * 35));

      const segments = [];
      let cursor = new Date(sessionStart);
      let phase = 0;
      while (cursor < sessionEnd) {
        const inBreak = cursor >= breakStart && cursor < breakEnd;
        let kind;
        if (inBreak) {
          kind = "away";
        } else {
          const roll = rand();
          // Mostly focused, some glances away, short absences.
          kind = roll < 0.62 ? "active" : roll < 0.88 ? "notLooking" : "away";
        }

        const minutes = kind === "active"
          ? 12 + Math.round(rand() * 40)
          : kind === "notLooking"
            ? 1 + Math.round(rand() * 5)
            : 4 + Math.round(rand() * 18);

        const segmentEnd = new Date(cursor);
        segmentEnd.setMinutes(segmentEnd.getMinutes() + minutes);

        const clippedEnd = segmentEnd > sessionEnd ? new Date(sessionEnd) : segmentEnd;
        if (clippedEnd <= cursor) break;

        const typeId = ACTIVITY[kind];
        const duration = Math.round((clippedEnd.getTime() - cursor.getTime()) / 1000);

        // Leave the most recent segment of each employee open, like a live camera.
        const isOpen = clippedEnd >= openCutoff && dayOffset === 0;

        segments.push({
          typeId,
          empId: employee.empId,
          cameraId: employee.cameraId,
          start: new Date(cursor),
          end: isOpen ? null : new Date(clippedEnd),
          duration: isOpen ? null : duration,
        });

        cursor = clippedEnd;
        phase += 1;
        if (phase > 400) break;
      }

      for (const segment of segments) rows.push(segment);
    }
  }

  return rows;
}

// ---------------------------------------------------------------------------

async function purgeDemo(conn) {
  const [counts] = await conn.query(
    `SELECT
       (SELECT COUNT(*) FROM employee WHERE email LIKE ?) AS employees,
       (SELECT COUNT(*) FROM camera WHERE device_uid LIKE ?) AS cameras`,
    [`%${DEMO_EMAIL_DOMAIN}`, `${DEMO_UID_PREFIX}%`],
  );
  const { employees, cameras } = counts[0];

  // Deletion order respects foreign keys: leaves before parents.
  await conn.query(
    `DELETE FROM activity_event
      WHERE emp_ID IN (SELECT emp_ID FROM employee WHERE email LIKE ?)`,
    [`%${DEMO_EMAIL_DOMAIN}`],
  );
  await conn.query(
    `DELETE FROM device_telemetry
      WHERE camera_ID IN (SELECT camera_ID FROM camera WHERE device_uid LIKE ?)`,
    [`${DEMO_UID_PREFIX}%`],
  );
  await conn.query(`DELETE FROM camera WHERE device_uid LIKE ?`, [`${DEMO_UID_PREFIX}%`]);
  await conn.query(`DELETE FROM employee WHERE email LIKE ?`, [`%${DEMO_EMAIL_DOMAIN}`]);

  // Remove demo departments only when nothing references them any more.
  for (const department of DEPARTMENTS) {
    await conn.query(
      `DELETE d FROM department d
        WHERE d.dep_name = ?
          AND NOT EXISTS (SELECT 1 FROM employee e WHERE e.dep_ID = d.dep_ID)`,
      [department.name],
    );
  }

  return { employees, cameras };
}

// ---------------------------------------------------------------------------

async function main() {
  const argv = process.argv.slice(2);
  const purgeOnly = argv.includes("--purge");
  const daysArg = argv.indexOf("--days");
  const days = daysArg >= 0 ? Number(argv[daysArg + 1]) : 45;

  if (!Number.isInteger(days) || days < 1 || days > 365) {
    console.error("--days must be an integer between 1 and 365.");
    process.exit(1);
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "root",
    database: process.env.DB_NAME ?? "employee_monitoring",
  });

  try {
    console.log(`Connected to ${process.env.DB_NAME ?? "employee_monitoring"}`);

    const removed = await purgeDemo(conn);
    console.log(
      `Removed previous demo set: ${removed.employees} employees, ${removed.cameras} cameras.`,
    );

    if (purgeOnly) {
      console.log("--purge given; demo data removed and nothing inserted.");
      return;
    }

    // --- Departments -------------------------------------------------------
    const departmentIds = new Map();
    for (const department of DEPARTMENTS) {
      const [existing] = await conn.query(
        "SELECT dep_ID FROM department WHERE dep_name = ? LIMIT 1",
        [department.name],
      );
      if (existing.length > 0) {
        departmentIds.set(department.name, existing[0].dep_ID);
        continue;
      }
      const [result] = await conn.query(
        "INSERT INTO department (dep_name, dep_description) VALUES (?, ?)",
        [department.name, department.description],
      );
      departmentIds.set(department.name, result.insertId);
    }

    // --- Employees ---------------------------------------------------------
    const rand = mulberry32(20261118);
    const created = [];

    for (const employee of EMPLOYEES) {
      const email = `${slug(employee.fullName)}${DEMO_EMAIL_DOMAIN}`;
      const [result] = await conn.query(
        `INSERT INTO employee (full_name, dep_ID, job_title, email, phone, status, hired_on)
         VALUES (?, ?, ?, ?, ?, 'active', ?)`,
        [
          employee.fullName,
          departmentIds.get(employee.department),
          employee.jobTitle,
          email,
          employee.phone,
          employee.hiredOn,
        ],
      );
      created.push({ ...employee, empId: result.insertId, email });
    }

    // --- Cameras -----------------------------------------------------------
    for (const [index, employee] of created.entries()) {
      const uid = `${DEMO_UID_PREFIX}CAM-${String(index + 1).padStart(2, "0")}`;
      const [result] = await conn.query(
        `INSERT INTO camera (camera_name, status, location, emp_ID, device_uid, firmware, last_seen_at)
         VALUES (?, 'online', ?, ?, ?, 'demo-1.0.0', NOW())`,
        [uid, `${employee.department} · Desk ${index + 1}`, employee.empId, uid],
      );
      employee.cameraId = result.insertId;
      employee.deviceUid = uid;
    }

    // --- Activity ----------------------------------------------------------
    const rows = buildSessions({ days, rand, employees: created });

    const BATCH = 400;
    for (let i = 0; i < rows.length; i += BATCH) {
      const slice = rows.slice(i, i + BATCH);
      const values = [];
      const params = [];
      for (const row of slice) {
        values.push("(?, ?, ?, ?, ?, ?, ?)");
        params.push(
          row.empId,
          row.cameraId,
          row.typeId,
          localDateTimeString(row.start),
          row.end ? localDateTimeString(row.end) : null,
          row.duration,
          localDateTimeString(new Date()),
        );
      }
      await conn.query(
        `INSERT INTO activity_event
           (emp_ID, camera_ID, activity_type_ID, start_time, end_time, duration_seconds, created_at)
         VALUES ${values.join(", ")}`,
        params,
      );
    }

    const open = rows.filter((r) => r.end === null).length;
    console.log(`\nDemo data written for ${days} days (${ORG_TIMEZONE} wall clock):`);
    console.log(`  departments : ${DEPARTMENTS.length}`);
    console.log(`  employees   : ${created.length}`);
    console.log(`  cameras     : ${created.length}`);
    console.log(`  activity    : ${rows.length} intervals (${open} in progress)`);
    console.log(`\n  ${created.map((c) => `${c.fullName} <${c.email}>`).join("\n  ")}`);
    console.log("\nRemove this set at any time with: npm run db:demo -- --purge");
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("\nDemo seeding failed:", error.message);
  if (error.code) console.error(`  MySQL code: ${error.code}`);
  process.exit(1);
});