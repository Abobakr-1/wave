# WAVE — Workplace Activity Vision & Evaluation

A production-quality web platform for the WAVE workplace activity monitoring
system. It reads directly from the existing `employee_monitoring` MySQL database
that the ESP32-CAM firmware and Python vision pipeline already write to.

> Activity classifications describe what the camera observed. They are
> informational signals, not performance assessments.

---

## What exists in this repository

| Area | Contents |
| --- | --- |
| **Public website** | `/` landing, `/about`, `/how-it-works`, `/technology` |
| **Authentication** | `/signin`, signed HttpOnly session cookies, lockout, audit |
| **Dashboard** | Overview, Employees, Activity monitoring, Analytics, Reports, Devices, Settings, Audit log |
| **APIs** | Employee / device / user CRUD, report exports, live polling, device ingest |
| **Data layer** | `src/lib/queries/*` — parameterised SQL against the existing schema |

The original project assets are **not modified**:

- `C:\Users\PC\camera\looking_detection.py` — MediaPipe gaze classification
- `C:\Users\PC\camera\esp32cam_attendance\esp32cam_attendance.ino` — firmware
- `employee_monitoring` MySQL schema and all recorded activity

---

## Requirements

- Node.js 20+ (developed on 24)
- MySQL 8.x running locally with the `employee_monitoring` database

---

## Setup

```bash
cd C:\Users\PC\wave
npm install
```

### 1. Environment

`.env.local` is generated during setup. It contains:

```ini
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=root
DB_NAME=employee_monitoring

AUTH_SECRET=<64-byte base64 secret>
DEVICE_INGEST_TOKEN=<optional, 16+ chars>
```

Generate a new secret at any time:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

### 2. Database migration (additive only)

```bash
npm run db:setup
```

Equivalent to piping `scripts/migrate.sql` into the client:

```bash
mysql -uroot -proot < scripts/migrate.sql
```

The migration is idempotent. It **adds** columns, indexes, `audit_log`,
`device_telemetry` and `app_setting`. No existing column, row or constraint is
dropped or renamed, so it is safe to re-run against a live database.

`npm run db:setup` reads the same `DB_*` variables as the app and parses the
`DELIMITER` directives in the file (which are client-side, not server SQL)
before executing each statement in order.

`migrate.sql` contains a hardcoded `USE employee_monitoring;`. The runner strips
that directive and targets `DB_NAME` instead, reporting the substitution when the
two disagree — otherwise the script would silently migrate the wrong database
while appearing to honour the environment.

To prove the migration can build the schema on a machine that has never run it,
restore the pre-WAVE dump into a throwaway database and migrate that:

```bash
npm run verify:bootstrap
```

It restores `backups/pre_wave_backup.sql`, runs the real migration against it,
asserts that every original table and column survived, checks the new tables and
columns exist, then drops the scratch database. Your live database is untouched.

A pre-migration backup lives in `backups/pre_wave_backup.sql`.

### 3. Provision role accounts

```bash
npm run db:users
```

Creates `admin`, `analyst` and `viewer` with random passwords, written once to
`wave-admin-credentials.txt` (gitignored) and stored only as bcrypt hashes.
Re-running rotates the passwords.

### 3b. Optional demo data

```bash
npm run db:demo              # 45 days of activity
npm run db:demo -- --days 90 # longer history
npm run db:demo -- --purge   # remove the demo set
```

Adds six demo employees (in `@wave.demo`) with cameras and realistic activity
intervals so charts and comparisons have enough depth to read. The seeder only
ever touches rows it owns — employees on the demo domain and cameras whose
`device_uid` starts with `DEMO-` — so records written by the real ESP32/Python
pipeline are never modified. Re-running replaces the demo set rather than
duplicating it, and `--purge` restores the database to its pre-demo state.
Activity is generated deterministically, so the same `--days` value produces the
same intervals.

### 4. Run

```bash
npm run dev     # http://localhost:3100
npm run build   # production compile
npm start       # production server on :3100
```

---

## Roles

| Role | Access |
| --- | --- |
| **Administrator** | Everything: employees, devices, users, settings, exports, audit log |
| **Analyst** | Read all activity data, view identities, generate and export reports |
| **Viewer** | Aggregate overview and analytics only — no employee identities, no exports |

The matrix lives in `src/lib/roles.ts` and is enforced in every page
(`requirePermission`) and API handler (`requireApiUser`).

---

## Device integration

Point the ESP32 firmware at this server. Both endpoints require the
`x-device-token` header to equal `DEVICE_INGEST_TOKEN`. If the variable is unset,
writes are refused rather than accepted anonymously.

**Event** — `POST /api/device/event`

```json
{
  "type": "check_in",
  "employee": "Abobakr",
  "time": "2026-11-18T09:14:03",
  "session_seconds": 312,
  "device_uid": "ESP32-CAM-1"
}
```

`check_in` writes an open `Active` interval; `check_out` writes a closed `Away`
interval whose start time is `time - session_seconds`.

**Telemetry** — `POST /api/device/telemetry`

```json
{
  "device_uid": "ESP32-CAM-1",
  "present": true,
  "distance_cm": 84.5,
  "pir": true,
  "session": "00:05:12"
}
```

In the firmware, change:

```cpp
const char *AI_EVENT_URL = "http://<server-ip>:3100/api/device/event";
```

and add the header in `sendEvent()`:

```cpp
http.addHeader("x-device-token", "your-token-here");
```

### Serving over HTTP vs HTTPS

`next start` serves plain HTTP, and the firmware above posts to an HTTP LAN
address. The session cookie is therefore only marked `Secure` when the request
actually arrived over TLS — detected from `x-forwarded-proto`, or forced with
`WAVE_COOKIE_SECURE`.

| Deployment | Setting |
| --- | --- |
| `http://localhost:3100` (development) | nothing to do |
| `http://<lan-ip>:3100` (camera on the LAN) | nothing to do; cookie is not `Secure` |
| Behind nginx/Caddy terminating TLS | set `WAVE_COOKIE_SECURE=true` |

If the dashboard is reachable by other people over an untrusted network, put it
behind TLS. Without it the session token travels in cleartext, and no cookie
flag can fix that.

---

## Architecture notes

- **Server-rendered aggregates.** Every dashboard figure is a SQL aggregate
  computed per request. There is no cached copy that can drift from the record.
- **Interval storage.** One row per state change, not per frame, so table size
  tracks behaviour rather than frame rate.
- **Parameterised queries only.** No string interpolation of user input into SQL.
- **Identity gating.** Name fields are withheld server-side for roles without
  `identity:read`; the browser never receives data it may not display.
- **Audit trail.** Sign-ins, failed attempts, CRUD operations and every report
  export append to `audit_log`.
- **Bounded exports.** Report queries cap at 20,000 rows and report truncation
  explicitly rather than silently returning partial data.

---

## Verification

```bash
npm run typecheck   # strict TypeScript, zero errors
npm run build       # production compile
```

Functional verification (auth, RBAC, exports, ingest) is described in
`docs/VERIFICATION.md`.