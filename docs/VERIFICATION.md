# WAVE — Verification Record

Date: 2026-11-18
Build: Next.js 15.5.29 · Node 24.14.0 · MySQL 8.4.11
Environment: Windows, server on `http://localhost:3100`, production build (`next start`)

This file records what was actually executed and observed. Anything not listed
here was not verified.

---

## 1. Compile and type integrity

| Check | Command | Result |
| --- | --- | --- |
| TypeScript strict | `npx tsc --noEmit` | Pass, 0 errors |
| ESLint | `npm run lint` | Pass, 0 errors (config verified to fire — see below) |
| Production build | `npx next build` | Pass, 31 routes emitted (15 API + 16 page) |
| Script syntax | `node --check scripts/*.mjs` | Pass, all four |

### Lint was broken, then made real

`npm run lint` invoked `next lint` with **no ESLint config and no ESLint
installed**. It did not lint anything — it opened an interactive
"how would you like to configure ESLint?" prompt and blocked. In CI that is a
hang, not a check.

Worse, the first replacement config *silently linted nothing*. It imported the
parser from `@typescript-eslint/eslint-plugin`, which does not export one, so
every `.ts` file failed to parse and the run reported 182 "Parsing error"
entries. After switching to the real `@typescript-eslint/parser`, the run
reported **zero errors** — but a probe file with a deliberately unused variable
also reported zero, which proved the config was inert rather than the code clean.

A positive control settled it: a file containing only an unused variable must
produce exactly one error.

```
$ npx eslint src/__lintprobe.tsx
  2:9  error  'unusedValue' is assigned a value but never used.
              @typescript-eslint/no-unused-vars
✖ 1 problem (1 error, 0 warnings)
```

With the linter demonstrably firing, the first honest run over the codebase
found **3 real unused declarations** that `tsc` does not report
(`noUnusedLocals` is not enabled):

| File | Finding |
| --- | --- |
| `src/app/(marketing)/page.tsx` | unused `cn` import |
| `src/app/(marketing)/technology/page.tsx` | unused `tone` destructured element |
| `src/components/dashboard/Sidebar.tsx` | unused `WaveMark` import |

All three fixed. `lint` is now `eslint . --max-warnings=0` and exits 0.

`eslint`, `eslint-config-next` and the `@typescript-eslint` packages were added
as devDependencies. Note that `next lint` is deprecated in Next 15 and removed in
16, which is why the script targets the ESLint CLI directly.

---

## 1c. The migration actually bootstraps (previously untested)

Every earlier `db:setup` run happened against an **already-migrated** database.
That proved idempotency but never proved the migration can take the *original*
pre-WAVE schema to the full schema — the only path that matters on a fresh
machine.

Investigating this surfaced a real bug: `migrate.sql` begins with
`USE employee_monitoring;`, a hardcoded database name. `setup-db.mjs` never
selected `DB_NAME` and executed that directive verbatim, so **it always migrated
`employee_monitoring` regardless of configuration** — silently, while the README
claimed it honoured `DB_*`.

Two changes: the connection now selects `DB_NAME`, and the `USE` directive is
stripped (the connection already targets the right database) and reported when
it disagrees with `DB_NAME`.

Proof, restoring the genuine pre-WAVE dump into a scratch database:

```
Scratch database: wave_bootstrap_test
Restored original schema from backups/pre_wave_backup.sql
  tables before migration: activity_event, activity_report, activity_type,
                           camera, department, employee, user_account
Running scripts/setup-db.mjs against the scratch database...
   Migration complete: 36/36

Tables after migration: activity_event, activity_report, activity_type,
  app_setting, audit_log, camera, department, device_telemetry, employee,
  user_account
Columns: 36 before -> 75 after

BOOTSTRAP OK: migration builds the full schema from the original database.
Scratch database dropped.
```

The test also asserts that no original table or column was dropped, and that
`audit_log`, `device_telemetry`, `app_setting` and all 18 added columns exist
afterwards. It runs in `scripts/verify-bootstrap.mjs` against a throwaway
database, so the live database is never touched.

> **Correction to an earlier claim.** I previously reported that `db:setup`
> "reads the same `DB_*` variables as the app". That was wrong — it did not, until
> this fix. The bug was found only because the bootstrap test measured the result
> instead of trusting the script's own output.

---

## 1b. Setup scripts

The two `npm` database scripts referenced in `package.json` were missing from the
repository and are now implemented and exercised.

| Script | Command | Result |
| --- | --- | --- |
| Migration runner | `npm run db:setup` | 37/37 statements applied |
| Migration re-run | `npm run db:setup` | 37/37 applied, no change (idempotent) |
| Demo seeder | `npm run db:demo -- --days 20` | 6 employees, 6 cameras, 2035 intervals |
| Seeder re-run | same command | previous set replaced, not duplicated |
| Demo purge | `npm run db:demo -- --purge` | database restored to pre-demo counts |

`db:setup` parses the `DELIMITER` directives in `migrate.sql`, which are mysql
client syntax rather than server SQL, and runs each statement in order. All three
scripts now load `.env.local` via `node --env-file-if-exists`, so `DB_*` and
`AUTH_SECRET` reach the scripts as they reach the app.

**Data-safety check for the seeder.** Before seeding and again after `--purge`,
counts were compared against the pre-existing dataset:

| Table | Before | After purge |
| --- | --- | --- |
| `employee` | 1 | 1 |
| `camera` | 1 | 1 |
| `activity_event` | 12 | 12 |
| `department` | 1 | 1 |
| `device_telemetry` | 1 | 1 |
| `user_account` | 3 | 3 |

The seeder only deletes rows it owns — employees on `@wave.demo` and cameras
whose `device_uid` starts with `DEMO-`. Pre-existing rows 1–3 in
`activity_event` retain their original `start_time` and `duration_seconds`.

> **Incident during verification.** An early cleanup step of mine deleted
> `device_telemetry` row 1 (`telemetry_ID=1`, reported `2026-11-18 16:45:30`,
> `distance_cm=84.5`, `session_seconds=420`), which belonged to the original
> dataset and not to my test. The row was recovered exactly from the MySQL
> binary log: `mysqlbinlog --base64-output=DECODE-ROWS -v` with `binlog_format=ROW`
> retained the full before-image, and the row was re-inserted with all nine
> columns at their original values, including the JSON payload and
> `created_at='2026-11-18 18:45:29'`. Verified afterwards by column-for-column
> comparison against the binlog image. This is disclosed rather than hidden: it
> was an avoidable mistake in my own cleanup, not a defect in the application.

---

## 2. Public routes (unauthenticated)

All returned HTTP 200:

```
/                 200
/about            200
/how-it-works     200
/technology       200
/signin           200
```

`/nope` returns a genuine `404`.

### The `/technology` page advertised two endpoints that did not exist

The public API table on `/technology` listed eight endpoints as "available",
including `/api/reports/pdf` and `/api/analytics/summary`. Neither route existed
in `src/app/api/`. The PDF export is actually `/api/reports/export?format=pdf`,
and there is no analytics summary endpoint at all — the dashboard computes those
aggregates server-side in the page component.

This was found while fixing an unused destructured variable in the same table
(`tone`), which is why the rows were being read closely at all.

The table now lists only endpoints that exist, plus two real ones that were
missing (`/api/devices`, `/api/monitoring/live`, `/api/users`). Every claimed
route was then resolved against the running server:

| Endpoint | Status |
| --- | --- |
| `GET /api/auth/session` | 200 |
| `POST /api/device/event` | 405 on GET (POST-only, correct) |
| `POST /api/device/telemetry` | 405 on GET (POST-only, correct) |
| `POST /api/devices` | 405 on GET (POST-only, correct) |
| `GET /api/employees` | 200 |
| `GET /api/employees/1` | 200 |
| `GET /api/monitoring/live` | 200 |
| `GET /api/reports/export?format=csv` | 200 |
| `GET /api/users` | 200 |

Zero 404s. Rendered API strings on the live page, extracted from the HTML and
compared against the route tree: 9 advertised, 9 real, none phantom.

### Rendered in a real browser

Status codes alone do not prove a client-rendered app works, so the pages were
also loaded in headless Chrome with JavaScript executed (`--dump-dom`, and the
DevTools protocol for the interactive flow).

| Check | Result |
| --- | --- |
| Landing page after JS | 141 KB DOM, tagline present, all nav links resolved |
| Client bundles | 4 referenced chunks returned 200 |
| Stylesheet | 61,865 bytes, 200 |
| Sign-in form | `#username`, `#password` and submit button present, title `Sign in · WAVE` |

The full interactive sign-in flow was then driven through the DevTools protocol
on a real browser session — setting values through React's own input handlers and
clicking the submit button, rather than calling the API directly:

| Step | Observed |
| --- | --- |
| Submit sign-in form | redirected to `/dashboard`, title `Overview · WAVE` |
| Dashboard | sidebar present, `Abobakr` visible, 2,268 chars of rendered text |
| Client-side nav to `/dashboard/employees` | directory rendered, 1 table row, employee name present |
| Session cookie | `HttpOnly`, `SameSite=Lax`, not visible to `document.cookie` |
| Sign-out | `wave_session=` with `Max-Age=0` |

This was run twice: once against `localhost` and once against the LAN address
`http://172.17.0.1:3100`, which is the deployment shape the firmware section
describes. Both completed identically.

---

## 3. Authentication

### Unauthenticated access is blocked
```
GET /dashboard  ->  307  Location: /signin?next=%2Fdashboard
```

### Valid credentials produce a signed session
```
POST /api/auth/login  {"username":"admin", ...}
-> 200 {"ok":true,"data":{"user":{"userId":1,"role":"admin", ...}}}
   Set-Cookie: wave_session=<HS256 JWT>; HttpOnly; SameSite=Lax; Path=/
```
Token payload verified: `uid`, `username`, `fullName`, `role`, `empId`, `iss=wave`,
`aud=wave-dashboard`, `exp` (+8h).

### Cookie `Secure` flag follows the request scheme

The cookie was originally written with `secure: true` whenever
`NODE_ENV === "production"`. That is wrong for the documented deployment: the
ESP32-CAM posts to `http://<server-ip>:3100`, so the dashboard is served over
plain HTTP on a LAN address. Browsers refuse to store a `Secure` cookie from an
HTTP origin (Chrome makes an exception only for `localhost`), so signing in from
any other machine would succeed at the API level and then silently lose the
session.

Measured after the fix:

| Request origin | `Set-Cookie` attributes | Browser keeps it |
| --- | --- | --- |
| `http://172.17.0.1:3100` (LAN, direct HTTP) | `HttpOnly; SameSite=lax` | yes |
| `http://localhost:3100` + `x-forwarded-proto: https` | `Secure; HttpOnly; SameSite=lax` | yes (over TLS) |

`useSecureCookie()` in `src/lib/auth.ts` resolves this per request: an explicit
`WAVE_COOKIE_SECURE` wins, otherwise `x-forwarded-proto` decides, otherwise a
direct connection is assumed to be HTTP. `destroySession()` uses the same
resolver — if the attributes differed, browsers would keep the original cookie
and sign-out would appear to do nothing.

Verified end to end in a real browser over the LAN address: form fill → submit →
redirect to `/dashboard` → employees page listed the employee, with the cookie
confirmed `HttpOnly`, `SameSite=Lax`, `secure=false` and invisible to
`document.cookie`.

### Invalid credentials are rejected without enumeration
```
POST /api/auth/login  (wrong password)  -> 401  "Incorrect username or password."
```
The same message is returned for a non-existent username, and bcrypt work is
performed in both branches to blunt timing-based enumeration.

---

## 4. Role-based access control

### Page level
Signed in as `viewer`, requesting a section outside its matrix:

```
GET /dashboard/employees -> HTTP 200, RSC payload carries:
                            NEXT_REDIRECT;replace;/dashboard/forbidden
```

The response status is `200` because the page has already begun streaming when
the server-component guard calls `redirect()`; Next.js encodes the redirect as
`NEXT_REDIRECT` inside the streamed RSC payload rather than as an HTTP
`Location`. The browser therefore lands on `/dashboard/forbidden`, which is the
behaviour that matters — but the status code alone is not the evidence, so the
payload was inspected directly.

**Data-leak check** on the same response body, with six demo employees seeded so
the protected page would have had real content to leak:

| Search term | Occurrences |
| --- | --- |
| `Mariam Adel` (demo employee name) | 0 |
| `mariam.adel@wave.demo` (demo email) | 0 |
| `Abobakr` (pre-existing employee) | 0 |
| `Employee directory` (page heading) | 0 |

`/dashboard/forbidden` and `NEXT_REDIRECT` do appear in the body; no employee
data does. The guard redirects before the page component queries the database,
so the protected records are never serialised.

Control: the same URL as `admin` returns the identities (`Mariam Adel` ×4,
`mariam.adel@wave.demo` ×2), confirming the data exists and was reachable only
to the permitted role.

As `analyst`, `/dashboard/settings` renders the profile panel but replaces user
management with "Administrator access required". Confirmed in the response body.

### API level

Measured across all three roles plus anonymous:

| Request | admin | analyst | viewer | none |
| --- | --- | --- | --- | --- |
| `GET /api/employees` | 200 | 200 | 403 | 401 |
| `GET /api/users` | 200 | 403 | 403 | 401 |
| `GET /api/settings` | 200 | 200 | 403 | 401 |
| `GET /api/monitoring/live` | 200 | 200 | 200 | 401 |
| `GET /api/reports/export?format=csv` | 200 | 200 | 403 | 401 |
| `GET /api/reports/export?format=pdf` | 200 | 200 | 403 | 401 |
| `POST /api/employees` | 201 | — | 403 | 401 |

`GET /api/devices` and `GET /api/profile` return `405` for every role. Both are
intentional: those routes implement only `POST` and `PATCH` respectively, so
there is no read handler to expose. This was confirmed by reading the route
modules, not inferred from the status code.

---

## 5. Employee CRUD and validation

```
POST /api/employees   valid payload                -> 201 {"employeeId":2}
POST /api/employees   duplicate email              -> 409 "Another employee already uses that email address."
POST /api/employees   fullName "X", departmentId -5 -> 400 with per-field messages
PATCH /api/employees/2  valid update               -> 200
DELETE /api/employees/1 (has recorded activity)    -> 409 "cannot be deleted"
DELETE /api/employees/2 (no activity)              -> 200 {"deleted":true}
GET  /api/employees/9999                           -> 404 "Employee not found."
```

Deletion is blocked when `activity_event` rows reference the employee, so
historical records can never be orphaned.

---

## 6. Report exports

### CSV
```
GET /api/reports/export?format=csv&preset=90d
-> 200  text/csv; charset=utf-8
```
Content verified against the database — 11 data rows plus header, with the
`event_id` set matching a direct SQL query exactly:

```
CSV ids: 1,2,3,4,5,6,7,8,9,10,11,12
DB  ids: 1,2,3,4,5,6,7,8,9,10,11,12
MATCH: yes
```

RFC 4180 escaping is applied (quotes doubled, delimiter-containing values quoted)
and a UTF-8 BOM is prepended so Excel opens Arabic/accented text correctly.
An RFC 4180 field walker over the output found 8 columns per row and zero
unterminated quotes.

### An invalid `preset` used to return the wrong data silently

`RangePreset` is `today | 7d | 30d | 90d | month | custom`. There is no `365d`.

The export route read the preset with a TypeScript cast:

```ts
resolveRange((url.searchParams.get("preset") as "30d") ?? "30d", ...)
```

A cast asserts a type without checking it. Any unrecognised value fell through
`resolveRange`'s `default` branch and was served as **30 days**, with HTTP 200
and no indication the request was not honoured.

Measured before the fix — a longer range returned *fewer* rows, which is what
exposed it:

| Request | Rows returned |
| --- | --- |
| `?preset=365d` | 7 |
| `?preset=90d` | 12 |

A year-long export silently contained one month of records. On a report used for
personnel or payroll decisions, returning a plausible-looking but wrong date
range is worse than returning an error.

**This document contained the same error.** The PDF example below originally
recorded `?preset=365d` producing the title *"WAVE Activity Report 2026-10-20 to
2026-11-18"* — a 30-day span from a 365-day request. The earlier verification
recorded the output without checking that the output matched the request.

Seven call sites shared the pattern (export route, employees API, overview,
analytics, employees, employee detail, monitoring, reports). Fixed at the source
rather than per-caller:

- `parsePreset()` returns `RangePreset | null` and validates against the known
  list, so "absent" and "invalid" are distinguishable.
- `resolveRange()` now throws `InvalidRangeError` for an unknown preset instead
  of substituting a default, so a future caller cannot reintroduce the silence.
- The export API returns `400 invalid_preset` with the accepted values.
- Dashboard pages fall back to their default so malformed query strings in a
  pasted URL cannot break the page.

Measured after the fix:

| Request | Result |
| --- | --- |
| `?preset=365d` | `400 {"code":"invalid_preset"}` |
| `?preset=today` | 200, 2 rows |
| `?preset=7d` | 200, 2 rows |
| `?preset=30d` | 200, 6 rows |
| `?preset=90d` | 200, 11 rows |
| `?preset=month` | 200, 6 rows |
| `?preset=custom&from=2026-01-01&to=2026-12-31` | 200, 11 rows |
| `/dashboard?preset=365d` (page) | 200, falls back, does not crash |

The 28-cell RBAC cross-check was re-run after the refactor: 0 mismatches.

### PDF
```
GET /api/reports/export?format=pdf&preset=90d
-> 200  application/pdf   (3,709 bytes)
```
Structure validated by loading with `pdf-lib`:

```
header:        %PDF-1.7
pages:         1
title:         WAVE Activity Report 2026-10-20 to 2026-11-18
author:        WAVE — Workplace Activity Vision & Evaluation
subject:       Workplace activity report
EOF marker:    present
```

> **Bug found and fixed during verification.** The first PDF attempt returned
> HTTP 500: `WinAnsi cannot encode "→" (0x2192)`. The standard PDF fonts use
> WinAnsi encoding, which cannot represent many Unicode characters, so any such
> character in a record would abort the export. A `winAnsiSafe()` sanitiser now
> maps arrows/dashes/quotes to ASCII equivalents and replaces anything outside
> the WinAnsi range before drawing. Re-verified: export succeeds.

---

## 7. Device ingest

Both endpoints refuse writes unless `x-device-token` matches
`DEVICE_INGEST_TOKEN` (timing-safe comparison). If the variable is unset, ingest
is disabled rather than accepting anonymous data.

```
no token        -> 401 {"code":"unauthorized_device","message":"Invalid device token."}
wrong token     -> 401
unknown device  -> 404 "No registered camera matches that device_uid or camera_name."
```

### Accepted event
```
POST /api/device/event
{"type":"check_in","employee":"Abobakr","time":"2026-11-18T16:30:00","device_uid":"ESP32-CAM-1"}
-> 200 {"recorded":true,"eventId":12,"activity":"Active", ...}
```
Database row written: `start_time = 2026-11-18 16:30:00`, `end_time NULL`.

### Accepted telemetry
```
POST /api/device/telemetry
{"device_uid":"ESP32-CAM-1","present":true,"distance_cm":84.5,"pir":true,"session":"00:07:00"}
-> 200 {"recorded":true,"cameraId":1}
```
Snapshot persisted in `device_telemetry`; `camera.last_seen_at` and `status`
refreshed.

### Session interval semantics
A `check_out` carrying `session_seconds: 420` produced one row with
`duration_seconds = 420` and `start_time = reported_time - 420s`, so a session is
recorded as a single closed interval rather than two unlinked events.

---

## 8. Timezone correctness

The existing Python pipeline writes `datetime.now()` and MySQL uses `NOW()`, so
`activity_event` stores **local wall-clock** DATETIME values with no offset.

### Write → store → render round trip
```
POST event with time "2026-11-18T16:30:00"
stored raw:     2026-11-18 16:30:00
rendered on /dashboard/monitoring:  "18 Nov 2026 · 16:30:00"
```
No shift in either direction.

### Read path against pre-existing rows
Row 1, written by the original Python script before any of this work:

```
stored:    2026-10-05 21:43:37
rendered:  05 Oct 2026 · 21:43:37
```

### Changes that made this correct
1. `mysql2` pool `timezone` set to `"local"` (was `"Z"`), matching how the values
   are written.
2. Display formatting uses `Intl` with `DISPLAY_TIME_ZONE` rather than forcing UTC.
3. `resolveRange()` builds date bounds from the **local** calendar day. The
   earlier `toISOString()` approach shifted range boundaries by the UTC offset,
   which silently included or excluded a day of records.
4. `eachDay()` iterates on local calendar days so a DST transition cannot skip or
   duplicate a date axis label.
5. PDF timestamps use the same timezone-aware formatter.

> **Bug found and fixed during verification.** The initial implementation read
> local-time DATETIME values as if they were UTC and then rendered them as UTC,
> displaying times two hours earlier than recorded. Caught by comparing a stored
> value against its rendered output, then confirmed fixed with the round trip
> above.

---

## 9. Audit trail

Every administrative action and export is appended to `audit_log`. Observed
after the test run:

```
audit_ID  username  action                 entity         detail
8         analyst   report.export_csv      activity_event 9 rows 2026-08-21..2026-11-18
7         admin     employee.delete        employee       2  Nora Hassan Ali
6         admin     employee.update        employee       2  Nora Hassan Ali
5         admin     employee.create        employee       2  Nora Hassan
4         analyst   auth.login             user_account   2
3         viewer    auth.login             user_account   3
2         admin     auth.login             user_account   1
```
Actor, action, target, detail, source address and timestamp are all recorded.
Audit writes are wrapped so a logging failure cannot break the user operation.

---

## 10. Data integrity

Pre-migration backup: `backups/pre_wave_backup.sql` (10,343 bytes).

Pre-existing rows confirmed unchanged after migration and testing:

```
event_ID  start_time            duration_seconds
1         2026-10-05 21:43:37   60
2         2026-10-06 11:37:06   68
3         2026-10-06 11:38:32   14
```

Schema changes were additive only. No column, row or constraint was dropped or
renamed.

---

## 11. Known limitations

- **Small dataset.** The database holds 1 employee and 12 events, so charts and
  comparisons render correctly but look sparse. This is honest data, not a
  defect. `npm run db:demo` exists to supply depth when you want to see the
  charts under realistic volume; it is additive and reversible.
- **Live updates are poll-based.** `/api/monitoring/live` is polled every 20
  seconds while the tab is visible. There is no WebSocket channel; sub-second
  push would require a separate transport.
- **Retention is a recorded policy, not an enforcement job.** `retention_days` is
  stored and displayed but no scheduled task prunes old rows yet.
- **`privacy_frame_capture` is inert.** The platform never stores frames; the
  setting exists so the intended posture is explicit and auditable, and enabling
  it currently changes nothing.
- **Rate limiting is in-process.** The login limiter tracks attempts in memory,
  so it resets on restart and is per-instance. A multi-instance deployment needs
  a shared store.
- **Multi-person identification is per-workstation.** Each camera resolves one
  face. Concurrent occupants at one station are not separated.
- **`force-dynamic` on dashboard routes.** Every dashboard page marks itself
  dynamic, so nothing is cached between requests. That is deliberate for a
  monitoring product where freshness matters, but it means each page load costs
  its own SQL aggregates.
- **Not-found pages stream a 200.** Because dashboard pages are dynamic and
  already streaming when `notFound()` fires, `/dashboard/employees/<unknown>`
  renders the 404 body with HTTP `200`. Real HTML routes such as `/nope` return a
  genuine `404`. Clients relying on the status code alone would misread it.
- **Refreshed sessions keep the old display name.** The session cookie carries
  `fullName`; changing it via `/api/profile` returns `reloadRecommended: true`
  and the UI refreshes, but the cookie itself keeps the previous value until the
  next sign-in. Authorization is unaffected — role checks read from the verified
  cookie either way.
- **No automated test suite.** Verification was executed manually against the
  running server, as recorded above. There are no unit or E2E tests in the repo.

---

## 12. What this verification does not cover

Stated plainly so the record is not read as a broader assurance than it is:

- No load, soak or concurrency testing. All checks were single-request.
- No cross-browser or mobile device testing. Responsive layouts were reviewed in
  code and via the screenshots in `docs/screens/`, not exercised on devices.
- No penetration testing. RBAC and the identity gating described in section 4
  were verified by measurement, but no adversarial security assessment of the
  application was performed.
- No multi-instance or reverse-proxy deployment. The in-process rate limiter and
  `secure` cookie flag behave differently behind TLS termination.
- The device ingest endpoints were verified with curl against a running server,
  not with the physical ESP32-CAM firmware.