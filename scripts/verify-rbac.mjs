// Cross-check the OBSERVED RBAC behaviour against the DECLARED permission
// matrix in src/lib/roles.ts. Recording status codes proves what happened;
// this proves it matches the intended policy rather than being coincidentally
// inconsistent-but-closed.
//
//   npm run verify:rbac
//
// Roles are taken from src/lib/roles.ts. Cookies are obtained from the
// individual accounts provisioned by `npm run db:rbac` (managers/employees).
// The organisation-wide admin/analyst accounts are only exercised when their
// password is available (WAVE_ADMIN_PASSWORD / WAVE_ANALYST_PASSWORD, or a
// wave-admin-credentials.txt whose password still matches); otherwise those
// rows are SKIPPED rather than reported as failures.
import fs from "node:fs";

const PORT = process.env.WAVE_PORT ?? "3100";
const BASE = `http://localhost:${PORT}`;

/* ---------------------------------------------------- declared matrix */
const src = fs.readFileSync("src/lib/roles.ts", "utf8");
const ROLES = ["admin", "analyst", "manager", "employee"];

function extractMatrix() {
  const start = src.indexOf("const MATRIX");
  const open = src.indexOf("{", start);
  let depth = 0;
  let end = open;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") {
      depth -= 1;
      if (depth === 0) { end = i; break; }
    }
  }
  const body = src.slice(open, end + 1);
  const out = {};
  for (const role of ROLES) {
    const idx = body.indexOf(`${role}:`);
    const arrOpen = body.indexOf("[", idx);
    const arrClose = body.indexOf("]", arrOpen);
    const chunk = body.slice(arrOpen, arrClose);
    out[role] = [...chunk.matchAll(/"([a-zA-Z]+:[a-zA-Z]+)"/g)].map((m) => m[1]);
  }
  return out;
}
const declared = extractMatrix();

/* Endpoint -> the permissions that may open it. Any one is sufficient; the
   caller's data scope still decides which rows come back. */
const RULES = [
  { path: "/api/employees", allow: ["employees:read", "department:read", "self:read"] },
  { path: "/api/employees/1", allow: ["employees:read", "department:read", "self:read"] },
  { path: "/api/users", allow: ["users:manage"] },
  { path: "/api/settings", allow: ["settings:read"] },
  { path: "/api/monitoring/live", allow: ["monitoring:read"] },
  // Every role that may read a report may export it. The surface is opened by
  // a different permission per role — whole-workspace roles hold reports:read,
  // a manager department:read, an employee self:read — and the row-level scope
  // applied server-side is what keeps each export inside their remit. This
  // mirrors how /api/employees is already declared above.
  {
    path: "/api/reports/export?format=csv&preset=7d",
    allow: ["reports:read", "department:read", "self:read"],
  },
];

/* ---------------------------------------------------------- credentials */
function rbacCreds() {
  const out = [];
  if (!fs.existsSync("wave-rbac-credentials.txt")) return out;
  for (const line of fs.readFileSync("wave-rbac-credentials.txt", "utf8").split("\n")) {
    const m = /^(manager|employee)\s+dept\s+(\d+)\s+(.*?)\s{2,}(\S+@\S+)\s+(\S+)\s*$/.exec(line);
    if (m) out.push({ role: m[1], user: m[4], pass: m[5] });
  }
  return out;
}
function adminFilePassword(username) {
  if (!fs.existsSync("wave-admin-credentials.txt")) return null;
  const line = fs.readFileSync("wave-admin-credentials.txt", "utf8")
    .split("\n").find((l) => l.includes(`username: ${username}`));
  return line ? (line.match(/password:\s*(\S+)/) ?? [])[1] ?? null : null;
}

async function login(username, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) return null;
  const cookie = res.headers.getSetCookie?.()[0] ?? res.headers.get("set-cookie");
  return cookie ? cookie.split(";")[0] : null;
}

const creds = rbacCreds();
const cookies = {};
for (const role of ["manager", "employee"]) {
  const c = creds.find((r) => r.role === role);
  if (c) cookies[role] = await login(c.user, c.pass);
}
for (const [role, envKey] of [["admin", "WAVE_ADMIN_PASSWORD"], ["analyst", "WAVE_ANALYST_PASSWORD"]]) {
  const pw = process.env[envKey] ?? adminFilePassword(role);
  if (pw) cookies[role] = await login(role, pw);
}

async function status(path, cookie) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });
  return res.status;
}

/* ------------------------------------------------------------ evaluate */
let failures = 0;
let cells = 0;

console.log("Declared matrix (src/lib/roles.ts):");
for (const role of ROLES) console.log(`  ${role.padEnd(9)} ${declared[role].length} perms`);
console.log("Session cookies:", ROLES.map((r) => `${r}:${cookies[r] ? "yes" : "SKIPPED"}`).join("  "));

console.log("\nObserved vs declared:");
console.log(
  `${"ENDPOINT".padEnd(46)} ${"ROLE".padEnd(9)} ${"EXPECT".padEnd(9)} ${"GOT".padEnd(5)} OK`,
);

for (const rule of RULES) {
  for (const role of ROLES) {
    if (!cookies[role]) {
      console.log(`${rule.path.padEnd(46)} ${role.padEnd(9)} ${"—".padEnd(9)} ${"—".padEnd(5)} SKIPPED`);
      continue;
    }
    cells += 1;
    const allowed = rule.allow.some((p) => declared[role].includes(p));
    const expected = allowed ? "not 403" : "403";
    const got = await status(rule.path, cookies[role]);
    // Allowed means the permission gate passed: 200/404 are both acceptable
    // (a 404 is a row-level denial that happens AFTER the permission check).
    const ok = allowed ? got !== 401 && got !== 403 : got === 403;
    if (!ok) failures += 1;
    console.log(
      `${rule.path.padEnd(46)} ${role.padEnd(9)} ${expected.padEnd(9)} ${String(got).padEnd(5)} ${ok ? "yes" : "NO  <-- MISMATCH"}`,
    );
  }
  // Anonymous must always be 401 regardless of permission.
  cells += 1;
  const anon = await status(rule.path, null);
  const anonOk = anon === 401;
  if (!anonOk) failures += 1;
  console.log(
    `${rule.path.padEnd(46)} ${"anon".padEnd(9)} ${"401".padEnd(9)} ${String(anon).padEnd(5)} ${anonOk ? "yes" : "NO  <-- MISMATCH"}`,
  );
}

console.log(`\n${cells} cells checked, ${failures} mismatch(es).`);
process.exitCode = failures === 0 ? 0 : 1;