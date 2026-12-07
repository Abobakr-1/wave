-- ============================================================
-- WAVE — employee activity queries
-- Database: employee_monitoring
--
-- Run with:
--   "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" ^
--      -u root -proot employee_monitoring < scripts\activity-queries.sql
--
-- Or paste individual queries into MySQL Workbench.
--
-- IMPORTANT on open intervals:
--   An event with end_time = NULL is still in progress. Its
--   duration_seconds is NULL, so SUM() skips it. The dashboard
--   treats these as 0 seconds on purpose: a stale open row (left
--   behind by a camera that never sent check-out) would otherwise
--   report hours of "work" that never happened. Query 8 shows the
--   stale rows so you can spot them.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Everything one employee did, newest first
--    Change 1 to the emp_ID you want.
-- ------------------------------------------------------------
SELECT
  e.event_ID                        AS event,
  a.activity_name                   AS activity,
  c.camera_name                     AS camera,
  e.start_time                      AS started,
  e.end_time                        AS ended,
  e.duration_seconds                AS seconds,
  TIMESTAMPDIFF(MINUTE, e.start_time, e.end_time) AS minutes,
  CASE WHEN e.end_time IS NULL THEN 'in progress' ELSE 'closed' END AS state
FROM activity_event e
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
JOIN camera        c ON c.camera_ID        = e.camera_ID
WHERE e.emp_ID = 1
ORDER BY e.start_time DESC
LIMIT 100;


-- ------------------------------------------------------------
-- 2. Time spent per activity, per employee
--    The headline "what does this person actually do" query.
-- ------------------------------------------------------------
SELECT
  em.full_name AS employee,
  a.activity_name AS activity,
  COUNT(*) AS events,
  SUM(COALESCE(e.duration_seconds,0)) AS total_seconds,
  ROUND(SUM(COALESCE(e.duration_seconds,0))/60, 1)  AS total_minutes,
  ROUND(SUM(COALESCE(e.duration_seconds,0))/3600, 2) AS total_hours
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
GROUP BY em.full_name, a.activity_name
ORDER BY employee, total_seconds DESC;


-- ------------------------------------------------------------
-- 3. Percentage split per employee
--    "X% of recorded time was Active" for each person.
-- ------------------------------------------------------------
SELECT
  em.full_name AS employee,
  a.activity_name AS activity,
  SUM(COALESCE(e.duration_seconds,0)) AS seconds,
  ROUND(
    100.0 * SUM(COALESCE(e.duration_seconds,0))
    / NULLIF(SUM(SUM(COALESCE(e.duration_seconds,0))) OVER (PARTITION BY e.emp_ID), 0)
  , 1) AS pct_of_employee
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
GROUP BY em.full_name, a.activity_name, e.emp_ID
ORDER BY employee, seconds DESC;


-- ------------------------------------------------------------
-- 4. Day-by-day breakdown
--    What each person did on each calendar day.
-- ------------------------------------------------------------
SELECT
  DATE(e.start_time)                AS day,
  em.full_name                      AS employee,
  COUNT(*)                          AS events,
  SUM(CASE WHEN a.activity_name = 'Active'
           THEN COALESCE(e.duration_seconds,0) ELSE 0 END) AS active_seconds,
  SUM(CASE WHEN a.activity_name = 'Away'
           THEN COALESCE(e.duration_seconds,0) ELSE 0 END) AS away_seconds
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
GROUP BY day, em.full_name
ORDER BY day DESC, employee;


-- ------------------------------------------------------------
-- 5. A single day, hour by hour
--    Change the date on both lines.
-- ------------------------------------------------------------
SELECT
  HOUR(e.start_time)                AS hour_of_day,
  em.full_name                      AS employee,
  a.activity_name                   AS activity,
  COUNT(*)                          AS events,
  SUM(COALESCE(e.duration_seconds,0)) AS seconds
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
WHERE e.start_time >= '2026-11-18'
  AND e.start_time <  DATE_ADD('2026-11-18', INTERVAL 1 DAY)
GROUP BY hour_of_day, em.full_name, a.activity_name
ORDER BY hour_of_day, employee;


-- ------------------------------------------------------------
-- 6. First and last activity per employee per day
--    Useful as a rough "working hours" view.
-- ------------------------------------------------------------
SELECT
  DATE(e.start_time)                AS day,
  em.full_name                      AS employee,
  MIN(TIME(e.start_time))           AS first_seen,
  MAX(TIME(e.start_time))           AS last_seen,
  COUNT(*)                          AS events
FROM activity_event e
JOIN employee em ON em.emp_ID = e.emp_ID
GROUP BY day, em.full_name
ORDER BY day DESC, employee;


-- ------------------------------------------------------------
-- 7. Who was Active most recently
--    "What is everyone doing right now" (state, not duration).
-- ------------------------------------------------------------
SELECT
  em.full_name                      AS employee,
  a.activity_name                   AS last_activity,
  e.start_time                      AS since,
  TIMESTAMPDIFF(MINUTE, e.start_time, NOW()) AS minutes_ago,
  c.camera_name                     AS camera
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
JOIN camera        c ON c.camera_ID        = e.camera_ID
WHERE e.event_ID = (
  SELECT e2.event_ID FROM activity_event e2
  WHERE e2.emp_ID = e.emp_ID
  ORDER BY e2.start_time DESC LIMIT 1
)
ORDER BY e.start_time DESC;


-- ------------------------------------------------------------
-- 8. Data-quality check: intervals never closed
--    A healthy system has few of these. Old ones mean the camera
--    sends check-in but not check-out, and they inflate nothing
--    (duration is NULL) but hide the real end of the session.
-- ------------------------------------------------------------
SELECT
  e.event_ID,
  em.full_name                      AS employee,
  a.activity_name                   AS activity,
  e.start_time                      AS started,
  TIMESTAMPDIFF(HOUR, e.start_time, NOW()) AS hours_open
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
WHERE e.end_time IS NULL
ORDER BY e.start_time;


-- ------------------------------------------------------------
-- 9. Search one employee by name instead of ID
-- ------------------------------------------------------------
SELECT
  e.event_ID, a.activity_name AS activity,
  e.start_time, e.end_time, e.duration_seconds AS seconds
FROM activity_event e
JOIN employee     em ON em.emp_ID          = e.emp_ID
JOIN activity_type a ON a.activity_type_ID = e.activity_type_ID
WHERE em.full_name LIKE '%Abobakr%'
ORDER BY e.start_time DESC
LIMIT 50;


-- ------------------------------------------------------------
-- 10. Total recorded time in the last 7 days
-- ------------------------------------------------------------
SELECT
  em.full_name                      AS employee,
  COUNT(*)                          AS events,
  SUM(COALESCE(e.duration_seconds,0)) AS seconds,
  ROUND(SUM(COALESCE(e.duration_seconds,0))/3600, 2) AS hours
FROM activity_event e
JOIN employee em ON em.emp_ID = e.emp_ID
WHERE e.start_time >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
GROUP BY em.full_name
ORDER BY hours DESC;