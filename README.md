# WAVE — Workplace Activity Vision & Evaluation

A workplace activity platform: a public marketing site plus a role-scoped
dashboard that reads directly from a MySQL database written by ESP32-CAM
workstations and a MediaPipe vision pipeline.

> Activity classifications describe what a workstation camera observed at a
> point in time. They are informational observations, **not** performance
> assessments, rankings or productivity scores.

---

## Download and run it

### 1. Prerequisites

| Requirement | Version | Notes |
| --- | --- | --- |
| **Node.js** | 20 LTS or newer | Includes `npm`. `node -v` to check. |
| **MySQL** | 8.0+ | Local instance. MariaDB 10.6+ also works. |

### 2. Get the code

```bash
git clone https://github.com/Abobakr-1/wave.git
cd wave
```

No Git? Use **Code → Download ZIP** on the repository page and unzip it.

### 3. Install dependencies

```bash
npm install
```

### 4. Create the database

The app expects a schema named `employee_monitoring`. Create it once:

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS employee_monitoring CHARACTER SET utf8mb4;"
```

### 5. Configure the environment

Create a file named **`.env.local`** in the project root:

```ini
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your-mysql-password
DB_NAME=employee_monitoring

# Must be at least 32 characters. Generate your own — do not reuse this one.
AUTH_SECRET=replace-this-with-your-own-32-plus-character-secret

NEXT_PUBLIC_DISPLAY_TZ=Africa/Cairo

# Optional: shared secret for the device ingest endpoint
DEVICE_INGEST_TOKEN=replace-with-your-own-token
```

Generate a strong secret quickly:

```bash
node -e "console.log(require('crypto').randomBytes(36).toString('base64'))"
```

### 6. Create the tables and demo data

```bash
npm run db:setup       # apply the schema migration (idempotent)
npm run db:activity    # 45 days of realistic activity for existing employees
npm run db:rbac        # one login per employee + one manager per department
```

`db:rbac` prints the generated credentials to
`wave-rbac-credentials.txt`. That file is git-ignored, so the passwords exist
only on your machine. Create your own administrator with:

```bash
npm run db:users
```

### 7. Start the server

```bash
npm run dev
```

Then open **<http://localhost:3100/>**.

Sign in at <http://localhost:3100/signin> with the account printed by
`db:users` (administrator) or `db:rbac` (manager / employee).

Production build instead of dev server:

```bash
npm run build
npm start
```

---

## How access works

Three dashboard roles, each with a fixed data scope resolved on the server
from the session. A role can never widen its own scope through a request
parameter.

| Role | Sees |
| --- | --- |
| **Employee** | Only their own profile, activity history and reports. |
| **Manager** | Only the employees, activity and reports of their own department. |
| **CEO** | Every department and the whole organisation, side by side. |

The public pages (`/`, `/about`, `/how-it-works`) are open to everyone.

---

## Dashboard tour

| Page | What it answers |
| --- | --- |
| **Overview** | Headline counts plus a plain-language reading of the selected range. |
| **Employees** | Directory with per-person activity for the chosen dates. |
| **Activity monitoring** | The raw recorded timeline, filterable by person and state. |
| **Analytics** | Trends, distribution, hour-of-day concentration, department comparison. |
| **Data analysis** | Dataset profile, weekday patterns, session buckets, data-quality checks. |
| **Reports** | CSV and PDF exports that respect the same access rules as the dashboard. |
| **Devices** | Workstation status and last contact. |
| **Settings** | Your profile: name, email and password. |
| **Audit log** | Administrative actions and who performed them. |

Every date range is written to the URL, so a view can be bookmarked or shared.

---

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 3100. |
| `npm run build` / `npm start` | Production build and server. |
| `npm run typecheck` | TypeScript, no emit. |
| `npm run lint` | ESLint with zero warnings allowed. |
| `npm run db:setup` | Apply `scripts/migrate.sql` (additive, idempotent). |
| `npm run db:activity` | Regenerate realistic activity (`--days 90`, `--dry-run`). |
| `npm run db:demo` | A separate demo employee set (`--purge` to remove). |
| `npm run db:users` | Create the administrator and analyst accounts. |
| `npm run db:rbac` | One account per employee, one manager per department. |

### About the activity data

`scripts/seed-activity.mjs` models a normal office day: one arrival and
departure, focused work in short stretches, brief glances away, short absences,
plus lunch and meetings with no records at all. It writes roughly **4–5 hours of
recorded Active time per person per working day**, with Not Looking at Screen
around 7% and Away under 2%, and it only touches employees that already exist.

Every interval is written with `end_time = start_time + duration_seconds`
exactly and no overlaps, so the numbers on the dashboard reconcile.

---

## Project layout

```
src/
  app/
    (marketing)/        public pages: landing, about, how it works
    dashboard/          role-scoped dashboard pages
    api/                auth, employees, devices, reports, settings, ingest
    signin/             sign-in page and form
  components/
    marketing/          site navigation, footer, dashboard preview
    dashboard/          sidebar, topbar, tables, filters, forms
    ui/                 buttons, cards, charts, icons, toasts
  lib/
    queries/            parameterised SQL, one module per surface
    roles.ts            permission matrix and data-scope resolution
    guard.ts            server-side permission enforcement
    range.ts            date-range parsing and validation
scripts/                migration and seeding utilities
```

---

## Troubleshooting

**`Error: connect ECONNREFUSED 127.0.0.1:3306`**
MySQL is not running, or `DB_HOST` / `DB_PORT` in `.env.local` are wrong.

**`ER_NOT_SUPPORTED_AUTH_MODE`**
Use a MySQL 8 user; the driver does not support the old `mysql_native_password`
handshake for some servers. Create the user with
`CREATE USER ... IDENTIFIED WITH caching_sha2_password BY '...'`.

**The dashboard shows no activity**
Run `npm run db:activity`. If employees exist but have no workstation, the
script reports exactly which rows are missing one.

**Port 3100 already in use**
```bash
npx next dev -p 3101
```

**Signed in but every page says forbidden**
Your account has no linked employee or department. Re-run
`npm run db:rbac` so the manager and employee accounts get their links.

---

## Security notes

- Sessions are signed JWTs in HttpOnly, SameSite cookies.
- All authorisation decisions are made on the server from the session; the
  client never supplies its own role or scope.
- Passwords are stored as bcrypt hashes. Login attempts are rate-limited and
  accounts lock after repeated failures.
- `.env.local` and the generated credential files are git-ignored. Never commit
  them.

---

## License

Educational and internal project. Contains no third-party personal data;
the demo dataset is generated locally.