import mysql from "mysql2/promise";

/**
 * Regenerate realistic workplace activity for the existing employees.
 *
 * npm run db:activity                 (45 days)
 * npm run db:activity -- --days 90
 * npm run db:activity -- --dry-run
 *
 * Why this exists
 * ---------------
 * The previous demo set stored two intervals per employee per day and wrote a
 * `duration_seconds` that did not match `start_time`..`end_time` (some ended
 * before they started). That is not what a workstation sensor produces, and it
 * made every per-employee number meaningless.
 *
 * This script models one working day the way an actual office behaves:
 *
 *   - a single arrival and departure per day, inside office hours;
 *   - Focused work in long "Active" stretches that last minutes, not hours;
 *   - brief "Not Looking at Screen" glances while the person is still there;
 *   - short "Away" absences (coffee, prayer, a call in the corridor);
 *   - one lunch break and one or two meeting slots with *no records at all*,
 *     because the person is not at the monitored workstation;
 *   - every interval closed with end_time = start + duration_seconds exactly,
 *     and no two intervals for the same employee overlapping.
 *
 * Result per employee per working day: roughly 4-5 hours of recorded Active
 * time, well under an hour of Not Looking at Screen, and a handful of minutes
 * of Away — the profile of a normal office day rather than a synthetic blob.
 *
 * Safety
 * ------
 *  - Only rows for employees that already exist are touched.
 *  - `--dry-run` prints the summary without writing anything.
 *  - Run `npm run db:activity -- --days 90` to widen the window.
 */

const ORG_TIMEZONE = "Africa/Cairo";

// Friday and Saturday are the weekend for the configured locale.
const WEEKEND = new Set([5, 6]);

const ACTIVITY = {
  active: 1, // Active — detected and looking at the screen
  notLooking: 2, // Not Looking at Screen — detected, looking elsewhere
  away: 3, // Away — not detected at the workstation
};

// ---------------------------------------------------------------------------
// Deterministic pseudo-randomness so a re-run produces the same data.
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

/** Uniform integer in [min, max]. */
function int(rand, min, max) {
  return Math.round(min + rand() * (max - min));
}

const pad = (n) => String(n).padStart(2, "0");

function localDateString(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function localDateTimeString(d) {
  return `${localDateString(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Round a Date to the whole second, matching the DATETIME column. */
function toSecond(d) {
  return new Date(Math.round(d.getTime() / 1000) * 1000);
}

function at(day, minutesFromMidnight, rand) {
  const d = new Date(day);
  d.setHours(0, 0, 0, 0);
  d.setMinutes(minutesFromMidnight, int(rand, 0, 59), 0);
  return d;
}

// ---------------------------------------------------------------------------
/**
 * Stable per-employee traits, so the same person keeps the same habits
 * (an early arriver stays an early arriver) without being a clone.
 */
function traitsFor(empId) {
  const rand = mulberry32(9001 + empId * 37);
  return {
    // Arrival between 08:40 and 09:15.
    arrivalMin: int(rand, 8 * 60 + 40, 9 * 60 + 15),
    // Departure between 16:35 and 17:20.
    departureMin: int(rand, 16 * 60 + 35, 17 * 60 + 20),
    // Recorded Active seconds per day: 4h00 to 4h55 at the desk. Measured as
    // actual recorded Active time, which is what the dashboard reports.
    activeTargetMin: int(rand, 240, 295),
    // Probability of a glance away after a work stretch.
    glanceChance: 0.35 + rand() * 0.25,
    // Longest single focused stretch. Kept short on purpose: long stretches
    // exhaust the whole day's active budget before lunch, leaving an afternoon
    // with nothing recorded.
    maxStretchMin: int(rand, 7, 16),
    // Whether this person takes a short mid-morning break.
    midMorningBreak: rand() < 0.55,
    // Whether this person steps out briefly in the afternoon.
    afternoonBreak: rand() < 0.45,
  };
}

/**
 * Build the working day for one employee.
 * Returns closed intervals plus, on the current day, at most one open interval
 * so the "present now" indicator reflects someone actually at their desk.
 */
function buildDay({ day, now, empId, cameraId, traits, rand, isToday }) {
  const weekday = day.getDay();
  if (WEEKEND.has(weekday)) return [];

  // A normal working day: occasional leave, occasional short day.
  const roll = rand();
  if (roll < 0.04) return []; // day off
  const shortDay = roll < 0.09;

  const start = at(day, traits.arrivalMin + int(rand, -12, 18), rand);
  let end = at(day, traits.departureMin + int(rand, -25, 20), rand);
  if (shortDay) end = new Date(end.getTime() - int(rand, 90, 150) * 60000);
  if (end <= start) return [];

  let activeTarget =
    traits.activeTargetMin + int(rand, -30, 20) - (shortDay ? 70 : 0);

  // The current day is still in progress: it ends at "now", not at the planned
  // departure. Its budget is scaled to the time available so far, so the day is
  // still being recorded when the page is opened rather than reading as
  // finished by early afternoon (which left "currently detected" at zero).
  if (isToday) {
    if (now <= start) return [];
    const fullDayMinutes = (end.getTime() - start.getTime()) / 60000;
    const elapsedMinutes = Math.min(fullDayMinutes, (now - start) / 60000);
    if (now < end) end = new Date(now.getTime());
    const availableShare = fullDayMinutes > 0 ? elapsedMinutes / fullDayMinutes : 0;
    activeTarget = Math.round(activeTarget * Math.min(1, availableShare * 1.06));
    if (activeTarget < 25) return [];
  }

  // Unavailable periods: the person is not at this workstation, so no record
  // exists. These read as gaps in the recorded timeline, not as fake "Away".
  const gaps = [];

  // Lunch, somewhere between 12:00 and 13:20.
  const lunchStart = at(day, int(rand, 12 * 60 + 5, 13 * 60 + 20), rand);
  gaps.push({ start: lunchStart, minutes: int(rand, 34, 48) });

  // One or two meetings, both placed before the late afternoon so the end of
  // the day is spent back at the desk (which is what a live snapshot sees).
  const meetingCount = rand() < 0.65 ? 2 : 1;
  for (let i = 0; i < meetingCount; i += 1) {
    const from = i === 0 ? 10 * 60 + 20 : 13 * 60 + 30;
    const to = i === 0 ? 11 * 60 + 50 : 14 * 60 + 40;
    gaps.push({ start: at(day, int(rand, from, to), rand), minutes: int(rand, 22, 45) });
  }

  // Short absences are recorded as Away, and kept genuinely short.
  if (traits.midMorningBreak) {
    gaps.push({ start: at(day, int(rand, 10 * 60 + 50, 11 * 60 + 25), rand), minutes: int(rand, 4, 9), kind: "away" });
  }
  if (traits.afternoonBreak) {
    gaps.push({ start: at(day, int(rand, 15 * 60 + 45, 16 * 60 + 25), rand), minutes: int(rand, 4, 8), kind: "away" });
  }

  gaps.sort((a, b) => a.start - b.start);

  // Turn the gap list into sorted, merged byte-range style spans in minutes.
  const span = (g) => [g.start.getTime(), g.start.getTime() + g.minutes * 60000, g.kind ?? "unmonitored"];

  // Walk the day block by block, filling each block with real state changes.
  const intervals = [];
  const push = (kind, from, to) => {
    const startS = toSecond(from);
    const endS = toSecond(to);
    if (endS <= startS) return;
    intervals.push({
      empId,
      cameraId,
      typeId: ACTIVITY[kind],
      start: startS,
      end: endS,
      duration: Math.round((endS.getTime() - startS.getTime()) / 1000),
    });
  };

  // Total minutes actually available at the desk (whole day minus gaps). The
  // active budget is spread across that time proportionally, so every part of
  // the day records some work. Spending the budget greedily instead left the
  // afternoon empty and made "currently detected" zero by mid-day.
  const blockedMinutes = gaps.reduce((sum, g) => sum + g.minutes, 0);
  const availableMinutes = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / 60000) - blockedMinutes,
  );
  const fillRatio = Math.min(1, activeTarget / availableMinutes);

  let cursor = new Date(start);
  let activeMinutes = 0;
  // Guard against pathological loops.
  for (let guard = 0; guard < 2000 && cursor < end; guard += 1) {
    // If the cursor sits inside a gap, jump to the end of that gap.
    const blocking = gaps.find(
      (g) =>
        cursor.getTime() >= g.start.getTime() &&
        cursor.getTime() < g.start.getTime() + g.minutes * 60000,
    );
    if (blocking) {
      if (blocking.kind === "away") {
        const gapEnd = new Date(blocking.start.getTime() + blocking.minutes * 60000);
        push("away", blocking.start, gapEnd > end ? end : gapEnd);
        cursor = gapEnd > end ? end : gapEnd;
      } else {
        cursor = new Date(blocking.start.getTime() + blocking.minutes * 60000);
      }
      continue;
    }

    // Next boundary: the next gap start, or departure.
    const nextGap = gaps.find((g) => g.start.getTime() > cursor.getTime());
    const blockEnd = nextGap && nextGap.start < end ? nextGap.start : end;
    if (blockEnd <= cursor) {
      cursor = blockEnd;
      continue;
    }

    // A focused stretch, sized from what is still owed to this block. Sizing
    // it from the whole block instead capped every iteration at the same
    // ceiling and left the last part of each block unrecorded.
    const blockMinutes = (blockEnd - cursor) / 60000;
    const blockStart = cursor;
    const blockBudget = Math.max(1, Math.round(blockMinutes * fillRatio));
    const remainingBudget = Math.max(1, blockBudget - Math.round((cursor - blockStart) / 60000 * fillRatio));
    const stretch = Math.max(
      3,
      Math.min(
        traits.maxStretchMin,
        Math.max(3, Math.round(remainingBudget * 0.7)),
        Math.floor(blockMinutes),
      ),
    );
    const stretchEnd = new Date(cursor.getTime() + stretch * 60000);
    const clipped = stretchEnd > blockEnd ? new Date(blockEnd) : stretchEnd;
    push("active", cursor, clipped);
    activeMinutes += Math.round((clipped - cursor) / 60000);
    cursor = clipped;
    if (blockEnd <= cursor) continue;

    // A glance away from the screen, while still at the desk.
    if (rand() < traits.glanceChance) {
      const glanceMin = rand() < 0.7 ? 1 : int(rand, 2, 4);
      const glanceEnd = new Date(cursor.getTime() + glanceMin * 60000);
      const gEnd = glanceEnd > blockEnd ? new Date(blockEnd) : glanceEnd;
      push("notLooking", cursor, gEnd);
      cursor = gEnd;
    }
  }

  // Nothing recorded after the last real departure.
  const closed = intervals.filter((i) => i.start >= start && i.start < end);
  if (closed.length === 0) return [];

  // On the current day, cut the day at "now" and leave the newest interval
  // open when the person is still mid-session, so the live indicator is real.
  if (isToday) {
    const nowCut = new Date(now.getTime());
    const kept = closed.filter((i) => i.start < nowCut);
    if (kept.length === 0) return [];
    const last = kept[kept.length - 1];
    const elapsedMin = (nowCut - last.start) / 60000;
    // The workstation last reported at `last.end`. If that is within a few
    // minutes of now the session has not been checked out yet, so the row is
    // left open — which is exactly what "currently detected" reads from.
    if (last.end > nowCut) last.end = toSecond(nowCut);
    const gapSinceReportMin = (nowCut - last.end) / 60000;
    if (elapsedMin >= 2 && gapSinceReportMin <= 8) {
      last.open = true;
      last.duration = null;
    }
    return kept;
  }

  return closed;
}

// ---------------------------------------------------------------------------
async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes("--dry-run");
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
    const [employees] = await conn.query(
      `SELECT em.emp_ID AS empId, em.full_name AS name,
              (SELECT MIN(c.camera_ID) FROM camera c WHERE c.emp_ID = em.emp_ID) AS cameraId
         FROM employee em
        ORDER BY em.emp_ID`,
    );

    const missingCamera = employees.filter((e) => e.cameraId == null);
    if (missingCamera.length > 0) {
      console.error(
        `Cannot record activity for ${missingCamera.length} employee(s) with no workstation: ` +
          missingCamera.map((e) => `${e.name} (#${e.empId})`).join(", "),
      );
      process.exit(1);
    }

    const now = new Date();
    const todayKey = localDateString(now);
    const rows = [];

    for (const employee of employees) {
      const traits = traitsFor(Number(employee.empId));
      for (let offset = days - 1; offset >= 0; offset -= 1) {
        const day = new Date(now);
        day.setDate(day.getDate() - offset);
        day.setHours(0, 0, 0, 0);

        const rand = mulberry32(Number(employee.empId) * 100003 + offset * 7919 + 12345);
        const isToday = localDateString(day) === todayKey;
        rows.push(
          ...buildDay({
            day,
            now,
            empId: Number(employee.empId),
            cameraId: Number(employee.cameraId),
            traits,
            rand,
            isToday,
          }),
        );
      }
    }

    // Fail loudly rather than writing an inconsistent timeline.
    const byEmployeeDay = new Map();
    for (const row of rows) {
      if (row.end <= row.start) throw new Error(`interval ends before it starts: ${JSON.stringify(row)}`);
      const expected = Math.round((row.end.getTime() - row.start.getTime()) / 1000);
      if (row.duration !== expected) throw new Error(`duration mismatch on ${localDateTimeString(row.start)}`);
      const key = `${row.empId}:${localDateString(row.start)}`;
      const prev = byEmployeeDay.get(key);
      if (prev && row.start < prev) throw new Error(`overlapping intervals for employee ${row.empId} on ${key}`);
      byEmployeeDay.set(key, row.end);
    }

    const activeSeconds = rows
      .filter((r) => r.typeId === ACTIVITY.active)
      .reduce((a, r) => a + r.duration, 0);
    const notLookingSeconds = rows
      .filter((r) => r.typeId === ACTIVITY.notLooking)
      .reduce((a, r) => a + r.duration, 0);
    const awaySeconds = rows
      .filter((r) => r.typeId === ACTIVITY.away)
      .reduce((a, r) => a + r.duration, 0);
    const open = rows.filter((r) => r.open).length;
    const dayCount = new Set(rows.map((r) => `${r.empId}:${localDateString(r.start)}`)).size;
    const perEmployeeDay = activeSeconds / 3600 / dayCount;

    console.log(`\n${dryRun ? "DRY RUN — nothing written" : "Writing activity"} for ${employees.length} employees, ${days} days`);
    console.log(`  intervals          : ${rows.length.toLocaleString()} (${open} in progress)`);
    console.log(`  employee-days      : ${dayCount.toLocaleString()}`);
    console.log(`  active hours/day   : ${perEmployeeDay.toFixed(2)} per employee`);
    console.log(`  not-looking share  : ${((notLookingSeconds / (activeSeconds + notLookingSeconds + awaySeconds)) * 100).toFixed(1)}%`);
    console.log(`  away share         : ${((awaySeconds / (activeSeconds + notLookingSeconds + awaySeconds)) * 100).toFixed(1)}%`);

    if (dryRun) return;

    await conn.beginTransaction();
    await conn.query(`DELETE FROM activity_event`);

    const BATCH = 500;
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
          row.open ? null : localDateTimeString(row.end),
          row.open ? null : row.duration,
          localDateTimeString(now),
        );
      }
      await conn.query(
        `INSERT INTO activity_event
           (emp_ID, camera_ID, activity_type_ID, start_time, end_time, duration_seconds, created_at)
         VALUES ${values.join(", ")}`,
        params,
      );
    }

    // A workstation's "last seen" is the last moment it reported anything,
    // so it is derived from the events themselves rather than stamped NOW().
    // That keeps the online/offline rule honest: a desk whose newest record is
    // hours old reads as offline, exactly as it would in a live deployment.
    await conn.query(
      `UPDATE camera c
          JOIN (
            SELECT camera_ID, MAX(COALESCE(end_time, start_time)) AS seen_at
              FROM activity_event
             GROUP BY camera_ID
          ) last ON last.camera_ID = c.camera_ID
          SET c.status = 'online',
              c.last_seen_at = last.seen_at`,
    );

    await conn.commit();
    console.log(`\nDone. ${rows.length.toLocaleString()} intervals written (${ORG_TIMEZONE} wall clock).`);
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error("\nSeeding failed:", error.message);
    if (error.code) console.error(`  MySQL code: ${error.code}`);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
}

main();
