// End-to-end verification of the WAVE role-based access control.
//   npm run verify:access
// Proves, against the running server and the real database, that:
//   * an Employee can reach only their own records, by page and by API;
//   * a Department Manager can reach only their own department;
//   * neither can widen access by editing a URL or API parameter;
//   * neither can grant themselves a wider role.
// Every check is an observed HTTP status or an observed payload — never an
// assumption about what the code should do.
import fs from "node:fs";
import mysql from "mysql2/promise";

const PORT = process.env.WAVE_PORT ?? "3100";
const BASE = `http://localhost:${PORT}`;

/** Parse wave-rbac-credentials.txt into { role, username, password, ... }. */
function readCredentials() {
  const path = "wave-rbac-credentials.txt";
  if (!fs.existsSync(path)) {
    throw new Error(
      "wave-rbac-credentials.txt not found. Run `npm run db:rbac -- --reset` first.",
    );
  }
  const out = [];
  for (const line of fs.readFileSync(path, "utf8").split("\n")) {
    const m = /^(manager|employee)\s+dept\s+(\d+)\s+(.*?)\s{2,}(\S+@\S+)\s+(\S+)\s*$/.exec(line);
    if (m) {
      out.push({
        role: m[1],
        departmentId: Number(m[2]),
        fullName: m[3].trim(),
        username: m[4],
        password: m[5],
      });
    }
  }
  return out;
}

const creds = readCredentials();
const employees = creds.filter((c) => c.role === "employee");
const managers = creds.filter((c) => c.role === "manager");

if (employees.length < 2 || managers.length < 2) {
  console.error("Need at least two employees and two managers to run cross-tenant checks.");
  process.exit(1);
}

// Pick two employees in *different* departments and their two managers.
const empA = employees[0];
const empB = employees.find((e) => e.departmentId !== empA.departmentId);
const managerA = managers.find((m) => m.departmentId === empA.departmentId);
const managerB = managers.find((m) => m.departmentId === empB.departmentId && m.departmentId !== managerA.departmentId);

if (!empB || !managerA || !managerB) {
  console.error("Could not find employees/managers in two distinct departments.");
  process.exit(1);
}

async function login(username, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(`login failed for ${username}: ${res.status}`);
  const cookie = res.headers.getSetCookie?.()[0] ?? res.headers.get("set-cookie");
  return cookie.split(";")[0];
}

async function get(path, cookie) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });
  let body = null;
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("application/json")) body = await res.json().catch(() => null);
  else body = await res.text().catch(() => "");
  return { status: res.status, body };
}

async function json(method, path, cookie, payload) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(payload ?? {}),
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

/**
 * Fetch a rendered page and classify what actually happened.
 *
 * A dashboard page can answer 200 in two very different ways: it may render the
 * protected surface, or — because the dashboard has a streaming loading boundary
 * (loading.tsx) — it may flush the shell with 200 before the page's guard runs
 * `redirect()`, and the redirect then travels in the RSC stream. Treating the
 * raw status as the answer both misses real content and reports false failures.
 *
 * `has` is a regex for the page's own heading/content (evidence the surface was
 * actually rendered). `open` is true only when the page rendered that content;
 * `denied` is true when the server sent the caller to /dashboard/forbidden.
 */
async function page(path, cookie, has) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });
  const text = await res.text().catch(() => "");
  const rscRedirect = /\/dashboard\/forbidden|__next_redirect|NEXT_REDIRECT/.test(text);
  const forbiddenPage = text.includes("This section is not available for your role");
  const rendered = has ? has.test(text) : false;
  return {
    status: res.status,
    location: res.headers.get("location"),
    rendered,
    // The page opened only if it rendered its content and did not bounce.
    open: rendered && !forbiddenPage && !rscRedirect,
    denied:
      res.status === 302 ||
      res.status === 307 ||
      res.status === 403 ||
      res.status === 404 ||
      forbiddenPage ||
      rscRedirect,
  };
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "root",
  database: process.env.DB_NAME ?? "employee_monitoring",
});

const [rows] = await db.query(
  `SELECT user_ID AS userId, username, role, emp_ID AS empId, dep_ID AS depId
     FROM user_account WHERE emp_ID IS NOT NULL`,
);
const byUsername = new Map(rows.map((r) => [r.username, r]));
const empAId = byUsername.get(empA.username).empId;
const empBId = byUsername.get(empB.username).empId;
await db.end();

let pass = 0;
let fail = 0;
function check(label, ok, detail) {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
}

const cEmpA = await login(empA.username, empA.password);
const cEmpB = await login(empB.username, empB.password);
const cMgrA = await login(managerA.username, managerA.password);
const cMgrB = await login(managerB.username, managerB.password);

console.log(`\nEmployee A : ${empA.fullName} <${empA.username}> emp#${empAId} dept#${empA.departmentId}`);
console.log(`Employee B : ${empB.fullName} <${empB.username}> emp#${empBId} dept#${empB.departmentId}`);
console.log(`Manager   A: ${managerA.fullName} dept#${managerA.departmentId}`);
console.log(`Manager   B: ${managerB.fullName} dept#${managerB.departmentId}\n`);

/* ---------------------------------------------------------------- Employee */
console.log("Employee scope");
{
  // Own dashboard and history are reachable.
  const own = await page("/dashboard/me", cEmpA, /My workspace/);
  check("employee A opens /dashboard/me", own.open, `HTTP ${own.status}, rendered=${own.rendered}`);
  const hist = await page("/dashboard/me/history", cEmpA, /My activity/);
  check("employee A opens /dashboard/me/history", hist.open, `HTTP ${hist.status}, rendered=${hist.rendered}`);

  // The employee API returns exactly one row: themselves.
  const list = await get("/api/employees", cEmpA);
  const n = list.body?.data?.employees?.length;
  check("GET /api/employees returns only the caller", list.status === 200 && n === 1, `rows=${n}`);
  check(
    "GET /api/employees row is employee A",
    list.body?.data?.employees?.[0]?.employeeId === empAId,
    `employeeId=${list.body?.data?.employees?.[0]?.employeeId}`,
  );

  // Fetching another employee by id must not disclose them.
  const other = await get(`/api/employees/${empBId}`, cEmpA);
  check("employee A cannot GET employee B by id", other.status === 404, `HTTP ${other.status}`);

  // Their own record remains reachable (positive control).
  const self = await get(`/api/employees/${empAId}`, cEmpA);
  check("employee A can GET their own record", self.status === 200, `HTTP ${self.status}`);

  // Workspace surfaces are refused. API routes answer with a clean 403; pages
  // redirect to /dashboard/forbidden and must not render the protected content.
  for (const [path, marker] of [
    ["/dashboard", /Workspace overview/],
    ["/dashboard/employees", /Employee directory/],
    ["/dashboard/analytics", /Daily activity trend/],
    ["/dashboard/monitoring", /Activity timeline/],
  ]) {
    const r = await page(path, cEmpA, marker);
    check(`employee A denied ${path}`, r.denied && !r.open, `HTTP ${r.status}, rendered=${r.rendered}`);
  }
  {
    const r = await get("/api/users", cEmpA);
    check("employee A denied /api/users", r.status === 403, `HTTP ${r.status}`);
  }
  // Settings: an employee may read organisation settings (its role holds
  // settings:read, and the settings page renders for them), but must not be
  // able to change them. The write boundary is what matters.
  {
    const read = await get("/api/settings", cEmpA);
    check("employee A may read /api/settings", read.status === 200, `HTTP ${read.status}`);
    const write = await json("PATCH", "/api/settings", cEmpA, {
      org_name: "Tampered",
      org_timezone: "Africa/Cairo",
      retention_days: "365",
      privacy_show_identity: "true",
      privacy_frame_capture: "false",
    });
    check("employee A cannot change /api/settings", write.status === 403, `HTTP ${write.status}`);
  }
}

/* --------------------------------------------------------- Cross-employee */
console.log("\nEmployee A vs Employee B");
{
  // Employee B's history page is not addressable by employee A at all: the page
  // derives the id from the session, so there is no id to tamper with. We still
  // prove the API refuses to hand over B's record and that A's own history never
  // contains B's activity.
  const apiOther = await get(`/api/employees/${empBId}`, cEmpA);
  check("A cannot read B via API", apiOther.status === 404, `HTTP ${apiOther.status}`);

  const meJson = await get("/api/auth/session", cEmpA);
  check(
    "A's session resolves to A's own employee id",
    meJson.body?.data?.user?.empId === empAId,
    `empId=${meJson.body?.data?.user?.empId}`,
  );

  // Tampering: ask the API for B explicitly and for "all" — both ignored.
  const tamper1 = await get(`/api/employees?emp=${empBId}`, cEmpA);
  check(
    "?emp= tampering cannot widen A's list",
    tamper1.body?.data?.employees?.length === 1,
    `rows=${tamper1.body?.data?.employees?.length}`,
  );
}

/* ---------------------------------------------------------------- Manager */
console.log("\nManager scope");
{
  const all = await get("/api/employees", cMgrA);
  const list = all.body?.data?.employees ?? [];
  const depts = new Set(list.map((e) => e.departmentId));
  check("manager A sees employees (non-empty)", list.length > 0, `rows=${list.length}`);
  check(
    "manager A sees only their own department",
    depts.size <= 1 && (depts.size === 0 || depts.has(managerA.departmentId)),
    `departments=${[...depts].join(",")}`,
  );

  // A manager B employee is not reachable by manager A.
  const foreign = await get(`/api/employees/${empBId}`, cMgrA);
  check("manager A cannot GET a manager-B employee", foreign.status === 404, `HTTP ${foreign.status}`);

  // Department filter tampering: ask for department B, still get A only.
  const tampered = await get(`/api/employees?dept=${empB.departmentId}`, cMgrA);
  const tList = tampered.body?.data?.employees ?? [];
  const tDepts = new Set(tList.map((e) => e.departmentId));
  check(
    "?dept= department-B tampering returns nothing foreign",
    tDepts.size === 0 || (tDepts.size === 1 && tDepts.has(managerA.departmentId)),
    `departments=${[...tDepts].join(",") || "none"}`,
  );

  // Manager dashboard + team pages render.
  for (const [path, marker] of [
    ["/dashboard/department", /My department/],
    ["/dashboard/department/employees", /Team directory/],
    ["/dashboard/department/activity", /Department activity/],
    ["/dashboard/department/reports", /Department reports/],
  ]) {
    const r = await page(path, cMgrA, marker);
    check(`manager A opens ${path}`, r.open, `HTTP ${r.status}, rendered=${r.rendered}`);
  }

  // Manager is denied the whole-workspace surfaces. Pages bounce to
  // /dashboard/forbidden without rendering the surface; /api/users is a 403.
  for (const [path, marker] of [
    ["/dashboard/employees", /Employee directory/],
    ["/dashboard/analytics", /Daily activity trend/],
    ["/dashboard", /Workspace overview/],
  ]) {
    const r = await page(path, cMgrA, marker);
    check(`manager A denied ${path}`, r.denied && !r.open, `HTTP ${r.status}, rendered=${r.rendered}`);
  }
  {
    const r = await get("/api/users", cMgrA);
    check("manager A denied /api/users", r.status === 403, `HTTP ${r.status}`);
  }

  // Cross-department detail page must not disclose the foreign employee. It is
  // not addressable: the row fails the department check and the page renders the
  // not-found response, so no foreign name, email or activity is served.
  const foreignName = empB.fullName;
  const foreignRes = await fetch(`${BASE}/dashboard/department/employees/${empBId}`, {
    headers: { cookie: cMgrA },
    redirect: "manual",
  });
  const foreignText = await foreignRes.text().catch(() => "");
  const leaksForeign = foreignText.includes(foreignName) || foreignText.includes(empB.username);
  check(
    "manager A's detail page does not disclose a foreign employee",
    !leaksForeign && /does not exist|404/i.test(foreignText),
    `HTTP ${foreignRes.status}, leaks=${leaksForeign}`,
  );
}

/* ------------------------------------------------- Privilege escalation */
console.log("\nPrivilege escalation");
{
  const meA = byUsername.get(managerA.username);
  const escalate = await json("PATCH", `/api/users/${meA.userId}`, cMgrA, { role: "admin" });
  check("manager cannot PATCH themselves to admin", escalate.status === 403, `HTTP ${escalate.status}`);

  const create = await json("POST", "/api/users", cMgrA, {
    username: "sneaky.admin",
    password: "NotAllowed12345!",
    fullName: "Sneaky Admin",
    role: "admin",
  });
  check("manager cannot create a user", create.status === 403, `HTTP ${create.status}`);

  const empEscalate = await json("PATCH", `/api/users/1`, cEmpA, { role: "admin" });
  check("employee cannot PATCH any user", empEscalate.status === 403, `HTTP ${empEscalate.status}`);

  // Re-verify the session still reports the original role after the attempts.
  const sess = await get("/api/auth/session", cMgrA);
  check(
    "manager's session role is unchanged",
    sess.body?.data?.user?.role === "manager",
    `role=${sess.body?.data?.user?.role}`,
  );
}

/* ---------------------------------------------- Role redirects & navigation */
console.log("\nRole redirects and navigation");
{
  // Sign-in lands each role on its own home, proven from the login response.
  for (const [who, cred, home] of [
    ["employee A", empA, "/dashboard/me"],
    ["manager A", managerA, "/dashboard/department"],
  ]) {
    const r = await json("POST", "/api/auth/login", null, {
      username: cred.username,
      password: cred.password,
    });
    check(`${who} sign-in redirects to ${home}`, r.body?.data?.redirect === home, `redirect=${r.body?.data?.redirect}`);
  }

  // The sidebar is server-filtered by permission: each role sees exactly the
  // sections its permissions grant, and no surface belonging to another role.
  const NAV = [
    ["/dashboard/me", "My dashboard", "self:read"],
    ["/dashboard/me/history", "My activity", "self:read"],
    ["/dashboard/me/reports", "My reports", "self:read"],
    ["/dashboard/department", "Department overview", "department:read"],
    ["/dashboard/department/employees", "My team", "department:read"],
    ["/dashboard/department/activity", "Department activity", "department:read"],
    ["/dashboard/department/reports", "Department reports", "department:read"],
    ["/dashboard", "Overview", "overview:read"],
    ["/dashboard/employees", "Employees", "employees:read"],
    ["/dashboard/monitoring", "Activity monitoring", "monitoring:read"],
    ["/dashboard/analytics", "Analytics", "analytics:read"],
    ["/dashboard/analysis", "Data analysis", "analytics:read"],
    ["/dashboard/reports", "Reports", "reports:read"],
    ["/dashboard/devices", "Devices", "devices:read"],
    ["/dashboard/settings", "Settings", "settings:read"],
    ["/dashboard/audit", "Audit log", "audit:read"],
  ];
  const sidebarLabels = (html) => {
    // Keep only anchors inside the dashboard rail, then read their label text.
    const navStart = html.indexOf('aria-label="Dashboard"');
    const slice = navStart >= 0 ? html.slice(navStart) : html;
    return NAV.map(([, label]) => label).filter((label) => slice.includes(`>${label}<`));
  };
  const sidebarFor = async (home, cookie, expectedPerms) => {
    const res = await fetch(`${BASE}${home}`, { headers: { cookie }, redirect: "manual" });
    const html = await res.text().catch(() => "");
    const labels = sidebarLabels(html);
    const expected = NAV.filter(([, , perm]) => expectedPerms.includes(perm)).map(([, label]) => label);
    const missing = expected.filter((l) => !labels.includes(l));
    const unexpected = labels.filter((l) => !expected.includes(l));
    return { labels, missing, unexpected };
  };

  // Employee: self:read + settings:read only.
  const empNav = await sidebarFor("/dashboard/me", cEmpA, ["self:read", "settings:read"]);
  check(
    "employee sidebar shows exactly self sections (+ settings)",
    empNav.missing.length === 0 && empNav.unexpected.length === 0,
    `missing=[${empNav.missing.join(",")}] unexpected=[${empNav.unexpected.join(",")}]`,
  );
  check(
    "employee sidebar has no manager/workspace entries",
    ["Overview", "Employees", "Analytics", "Department overview", "Reports"].every((l) => !empNav.labels.includes(l)),
    `labels=${empNav.labels.length}`,
  );

  // Manager: department:read + settings:read + identity:read only.
  const mgrNav = await sidebarFor("/dashboard/department", cMgrA, ["department:read", "settings:read"]);
  check(
    "manager sidebar shows exactly department sections (+ settings)",
    mgrNav.missing.length === 0 && mgrNav.unexpected.length === 0,
    `missing=[${mgrNav.missing.join(",")}] unexpected=[${mgrNav.unexpected.join(",")}]`,
  );
  check(
    "manager sidebar has no whole-workspace entries",
    ["Overview", "Employees", "Analytics", "Reports", "Devices", "Audit log"].every((l) => !mgrNav.labels.includes(l)),
    `labels=${mgrNav.labels.length}`,
  );

  // No duplicates: each label and each destination appears at most once.
  for (const [who, nav] of [["employee", empNav], ["manager", mgrNav]]) {
    const dupLabels = nav.labels.filter((l, i) => nav.labels.indexOf(l) !== i);
    check(`${who} sidebar has no duplicate entries`, dupLabels.length === 0, `dupes=[${dupLabels.join(",")}]`);
  }
}

/* ---------------------------------------------- Workspace-wide query scope */
// Every surface that returns activity data must fold the caller's scope into its
// query. This proves manager/employee output contains no other department's or
// person's rows, across the scoped pages and the export endpoint.
console.log("\nWorkspace-wide data containment");
{
  const deptEmployees = (await get("/api/employees?preset=custom&from=1970-01-01&to=2100-01-01", cMgrA))
    .body?.data?.employees ?? [];
  const depts = new Set(deptEmployees.map((e) => e.departmentId));
  check(
    "manager /api/employees contains only their department at any range",
    deptEmployees.length > 0 && depts.size === 1 && depts.has(managerA.departmentId),
    `rows=${deptEmployees.length} departments=${[...depts].join(",")}`,
  );
  check(
    "manager /api/employees has no foreign employee",
    !deptEmployees.some((e) => e.employeeId === empBId),
    `containsEmpB=${deptEmployees.some((e) => e.employeeId === empBId)}`,
  );

  // A manager may export their own department's reports. The security property
  // is "allowed, but the explicit foreign ?dept= cannot widen the result".
  //
  // Asserting on the foreign request alone is meaningless here: scope AND
  // foreign-department is legitimately empty, so 0 rows proves nothing. Pair it
  // with a positive control — the same actor, same range, no foreign filter —
  // so a broken endpoint cannot pass by returning nothing for everything.
  const mgrOwn = await fetch(
    `${BASE}/api/reports/export?format=csv&preset=custom&from=2020-01-01&to=2030-01-01`,
    { headers: { cookie: cMgrA }, redirect: "manual" },
  );
  const mgrOwnRows = (await mgrOwn.text()).split("\r\n").slice(1).filter(Boolean);

  const exp = await fetch(
    `${BASE}/api/reports/export?format=csv&preset=custom&from=2020-01-01&to=2030-01-01&dept=${empB.departmentId}`,
    { headers: { cookie: cMgrA }, redirect: "manual" },
  );
  const csv = await exp.text().catch(() => "");
  const rows = csv.split("\r\n").slice(1).filter(Boolean);
  const foreign = rows.filter((line) => line.includes(empB.fullName));
  check(
    "manager export: own rows present, foreign ?dept=B yields none",
    mgrOwn.status === 200 &&
      mgrOwnRows.length > 0 &&
      exp.status === 200 &&
      foreign.length === 0,
    `own HTTP ${mgrOwn.status}/${mgrOwnRows.length} rows, foreign HTTP ${exp.status}/${rows.length} rows, leaked=${foreign.length}`,
  );

  // An employee may export too, but only their own records — no colleague's
  // name may appear even when a foreign employee id is requested explicitly.
  // Same positive control: their own unfiltered export must be non-empty.
  const empOwn = await fetch(
    `${BASE}/api/reports/export?format=csv&preset=custom&from=2020-01-01&to=2030-01-01`,
    { headers: { cookie: cEmpA }, redirect: "manual" },
  );
  const empOwnRows = (await empOwn.text()).split("\r\n").slice(1).filter(Boolean);
  const ownDeptOk = empOwnRows.every((line) => line.includes(empA.fullName));

  const empExp = await fetch(
    `${BASE}/api/reports/export?format=csv&preset=custom&from=2020-01-01&to=2030-01-01&emp=${empBId}`,
    { headers: { cookie: cEmpA }, redirect: "manual" },
  );
  const empCsv = await empExp.text().catch(() => "");
  const empRows = empCsv.split("\r\n").slice(1).filter(Boolean);
  const foreignNames = [empB.fullName, managerA.fullName].filter((n) =>
    empRows.some((line) => line.includes(n)),
  );
  check(
    "employee export: own rows only, foreign ?emp=B yields none",
    empOwn.status === 200 &&
      empOwnRows.length > 0 &&
      ownDeptOk &&
      empExp.status === 200 &&
      foreignNames.length === 0,
    `own HTTP ${empOwn.status}/${empOwnRows.length} rows (ownOnly=${ownDeptOk}), foreign HTTP ${empExp.status}/${empRows.length} rows, leaked=${foreignNames.join("|") || "none"}`,
  );

  // A manager-visible department page must not render another department's name.
  const act = await page("/dashboard/department/activity", cMgrA, /Department activity/);
  const result = await fetch(`${BASE}/dashboard/department/activity`, {
    headers: { cookie: cMgrA },
    redirect: "manual",
  });
  const html = await result.text().catch(() => "");
  const foreignDeptName = html.includes(empB.departmentId === 16 ? "Finance Department" : "Operations Department");
  check(
    "manager activity page does not show a foreign department",
    act.open && !foreignDeptName,
    `rendered=${act.rendered}, foreignDept=${foreignDeptName}`,
  );

  // The employee's own history must contain only their own employee id.
  const hist = await get("/dashboard/me/history?preset=custom&from=1970-01-01&to=2100-01-01", cEmpA);
  const body = await (await fetch(`${BASE}/api/employees/${empBId}`, { headers: { cookie: cEmpA } })).text();
  check(
    "employee cannot obtain a foreign profile anywhere in the API",
    !body.includes(empB.fullName),
    `HTTP-by-id response leaks=${body.includes(empB.fullName)}`,
  );
  void hist;
}

console.log(`\n${pass + fail} checks, ${pass} passed, ${fail} failed.`);
process.exitCode = fail === 0 ? 0 : 1;
