import "server-only";
import type { Scope } from "./roles";

/* ============================================================
   Row-level scope predicates.

   A Scope is resolved on the server from the session (see roles.ts).
   These helpers turn it into a SQL fragment so every query enforces
   the same rule, and provide the in-memory checks used when a single
   record is fetched by id.
   ============================================================ */

export type ScopeClause = { clause: string; params: unknown[] };

/**
 * Build a WHERE fragment for a scope.
 * @param empIdCol expression that yields the employee id of a row (e.g. "e.emp_ID")
 * @param depIdCol expression that yields the department id of a row (e.g. "em.dep_ID")
 */
export function scopeClause(
  scope: Scope,
  cols: { empId: string; depId: string },
): ScopeClause {
  switch (scope.kind) {
    case "all":
      return { clause: "1 = 1", params: [] };
    case "self":
      return { clause: `${cols.empId} = ?`, params: [scope.employeeId] };
    case "department":
      return { clause: `${cols.depId} = ?`, params: [scope.departmentId] };
  }
}

/** True when the scope is allowed to read the given employee record. */
export function canAccessEmployee(
  scope: Scope,
  target: { employeeId: number; departmentId: number },
): boolean {
  if (scope.kind === "all") return true;
  if (scope.kind === "self") return target.employeeId === scope.employeeId;
  return target.departmentId === scope.departmentId;
}

/** True when the scope is allowed to read the given department's records. */
export function canAccessDepartment(scope: Scope, departmentId: number): boolean {
  if (scope.kind === "all") return true;
  if (scope.kind === "department") return departmentId === scope.departmentId;
  return false;
}

/**
 * A JOIN to bring the owning employee's department into scope, needed whenever
 * the query must filter by department. Empty for the unrestricted scope.
 */
export function scopeEmployeeJoin(scope: Scope): string {
  return scope.kind === "all" ? "" : "JOIN employee em ON em.emp_ID = e.emp_ID";
}

/**
 * WHERE fragment for queries over `activity_event e` (optionally joined to
 * `employee em`). Used to constrain whole-workspace aggregates to the caller's
 * department or to their own records.
 */
export function scopeEventWhere(scope: Scope): ScopeClause {
  switch (scope.kind) {
    case "all":
      return { clause: "1 = 1", params: [] };
    case "self":
      return { clause: "e.emp_ID = ?", params: [scope.employeeId] };
    case "department":
      return { clause: "em.dep_ID = ?", params: [scope.departmentId] };
  }
}

