export const ROLES = ["admin", "analyst", "manager", "employee"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  analyst: "Analyst",
  manager: "Department Manager",
  employee: "Employee",
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  admin: "Full control: people, devices, users, configuration and exports.",
  analyst: "Views all activity data and generates reports and exports.",
  manager: "Sees the employees, activity and reports of their own department only.",
  employee: "Sees only their own profile, activity and reports.",
};

/**
 * Permission matrix. Every dashboard page and API handler checks this,
 * so access rules live in exactly one place.
 *
 * Note what is deliberately NOT a permission: "which rows may I see?".
 * A permission answers "may this role open this surface at all"; the row-level
 * answer comes from the role's data scope (see `scopeFor`), resolved on the
 * server from the session — never from a client-supplied id.
 *
 *   overview / analytics / monitoring / employees / devices  -> whole workspace
 *   department:read   -> the manager's own department only
 *   self:read         -> the signed-in employee's own records only
 */
export type Permission =
  | "overview:read"
  | "employees:read"
  | "employees:write"
  | "monitoring:read"
  | "analytics:read"
  | "reports:read"
  | "reports:export"
  | "devices:read"
  | "devices:write"
  | "settings:read"
  | "settings:write"
  | "users:manage"
  | "audit:read"
  | "identity:read"
  | "department:read"
  | "self:read";

const MATRIX: Record<Role, Permission[]> = {
  admin: [
    "overview:read", "employees:read", "employees:write", "monitoring:read",
    "analytics:read", "reports:read", "reports:export", "devices:read",
    "devices:write", "settings:read", "settings:write", "users:manage",
    "audit:read", "identity:read",
  ],
  analyst: [
    "overview:read", "employees:read", "monitoring:read", "analytics:read",
    "reports:read", "reports:export", "devices:read", "settings:read",
    "identity:read",
  ],
  manager: [
    "department:read", "settings:read", "identity:read",
  ],
  employee: [
    "self:read", "settings:read",
  ],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(permission) ?? false;
}

/**
 * True when the role holds at least one of the given permissions.
 *
 * A surface can be legitimately opened by more than one role for different
 * reasons: the employee directory is read through `employees:read` for the
 * whole-workspace roles, and through `department:read` / `self:read` for the
 * scoped roles. The permission list only decides who may open the surface at
 * all; the caller's data scope (see `scopeFor`) still decides which rows come
 * back, so this never widens what a role can see.
 */
export function canAny(role: Role | undefined | null, permissions: Permission[]): boolean {
  return permissions.some((permission) => can(role, permission));
}

export function permissionsFor(role: Role): Permission[] {
  return [...MATRIX[role]];
}

/* ============================================================
   Data scope.

   Determines *which rows* a role may touch. It is derived from the
   session on the server and is never influenced by request input.
   ============================================================ */
export type Scope =
  | { kind: "all" }
  | { kind: "department"; departmentId: number }
  | { kind: "self"; employeeId: number };

/**
 * Resolve a session's data scope from its role and linked records.
 * Returns null when the role requires a link the account does not have
 * (a manager with no department, or an employee with no employee record) —
 * the caller must deny access rather than fall back to a wider scope.
 */
/** The landing page for a role once signed in. */
export function homeFor(role: Role): string {
  switch (role) {
    case "employee":
      return "/dashboard/me";
    case "manager":
      return "/dashboard/department";
    default:
      return "/dashboard";
  }
}

/**
 * Resolve a session's data scope from its role and linked records.
 * Returns null when the role requires a link the account does not have
 * (a manager with no department, or an employee with no employee record) —
 * the caller must deny access rather than fall back to a wider scope.
 */
export function scopeFor(user: {
  role: Role;
  empId: number | null;
  departmentId: number | null;
}): Scope | null {
  switch (user.role) {
    case "admin":
    case "analyst":
      return { kind: "all" };
    case "manager":
      return user.departmentId != null
        ? { kind: "department", departmentId: user.departmentId }
        : null;
    case "employee":
      return user.empId != null ? { kind: "self", employeeId: user.empId } : null;
    default:
      return null;
  }
}
