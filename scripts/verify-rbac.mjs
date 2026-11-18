// Cross-check the OBSERVED RBAC behaviour against the DECLARED permission
// matrix in src/lib/roles.ts. Recording status codes proves what happened;
// this proves it matches the intended policy rather than being coincidentally
// inconsistent-but-closed.
import fs from "node:fs";

const src = fs.readFileSync("src/lib/roles.ts", "utf8");

// Extract the MATRIX object literal.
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

const declared = {};
for (const role of ["admin", "analyst", "viewer"]) {
  const idx = body.indexOf(`${role}:`);
  const arrOpen = body.indexOf("[", idx);
  const arrClose = body.indexOf("]", arrOpen);
  const chunk = body.slice(arrOpen, arrClose);
  declared[role] = [...chunk.matchAll(/"([a-zA-Z]+:[a-zA-Z]+)"/g)].map((m) => m[1]);
}

// Endpoint -> the permission a route must hold to answer.
const ENDPOINT_RULES = [
  { path: "/api/employees", perm: "employees:read" },
  { path: "/api/employees/1", perm: "employees:read" },
  { path: "/api/users", perm: "users:manage" },
  { path: "/api/settings", perm: "settings:read" },
  { path: "/api/monitoring/live", perm: "monitoring:read" },
  { path: "/api/reports/export?format=csv&preset=7d", perm: "reports:export" },
  { path: "/api/reports/export?format=pdf&preset=7d", perm: "reports:export" },
];

const PORT = process.env.WAVE_PORT ?? "3100";
const BASE = `http://localhost:${PORT}`;

async function login(username, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const cookie = res.headers.getSetCookie?.()[0] ?? res.headers.get("set-cookie");
  if (!res.ok) throw new Error(`login failed for ${username}: ${res.status}`);
  return cookie.split(";")[0];
}

async function status(path, cookie) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });
  return res.status;
}

const creds = {
  admin: "PV%DPeYFfwtE@Ykq#WBME75j",
  analyst: "VVvmEiEUDLyo#$yRpUsqvTq3",
  viewer: "9E*&##uL!hVn$7eW$W5eb9P9",
};

const cookies = {};
for (const [role, pw] of Object.entries(creds)) cookies[role] = await login(role, pw);

let failures = 0;
let cells = 0;

console.log("Declared matrix (src/lib/roles.ts):");
for (const [role, perms] of Object.entries(declared)) {
  console.log(`  ${role.padEnd(8)} ${perms.length} perms`);
}

console.log("\nObserved vs declared:");
console.log(
  `${"ENDPOINT".padEnd(45)} ${"ROLE".padEnd(8)} ${"PERM".padEnd(16)} ${"EXPECT".padEnd(6)} ${"GOT".padEnd(5)} OK`,
);

for (const rule of ENDPOINT_RULES) {
  for (const role of ["admin", "analyst", "viewer"]) {
    cells += 1;
    const allowed = declared[role].includes(rule.perm);
    const expected = allowed ? 200 : 403;
    const got = await status(rule.path, cookies[role]);
    const ok = got === expected;
    if (!ok) failures += 1;
    console.log(
      `${rule.path.padEnd(45)} ${role.padEnd(8)} ${rule.perm.padEnd(16)} ${String(expected).padEnd(6)} ${String(got).padEnd(5)} ${ok ? "yes" : "NO  <-- MISMATCH"}`,
    );
  }
  // Anonymous must always be 401 regardless of permission.
  cells += 1;
  const anon = await status(rule.path, null);
  const anonOk = anon === 401;
  if (!anonOk) failures += 1;
  console.log(
    `${rule.path.padEnd(45)} ${"anon".padEnd(8)} ${rule.perm.padEnd(16)} ${"401".padEnd(6)} ${String(anon).padEnd(5)} ${anonOk ? "yes" : "NO  <-- MISMATCH"}`,
  );
}

console.log(`\n${cells} cells checked, ${failures} mismatch(es).`);
process.exitCode = failures === 0 ? 0 : 1;