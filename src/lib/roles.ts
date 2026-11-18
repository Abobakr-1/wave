export const ROLES = ["admin", "analyst", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  analyst: "Analyst",
  viewer: "Viewer",
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  admin: "Full control: people, devices, users, configuration and exports.",
  analyst: "Views all activity data and generates reports and exports.",
  viewer: "Read-only aggregate dashboards. No employee identities or exports.",
};

/**
 * Permission matrix. Every dashboard page and API handler checks this,
 * so access rules live in exactly one place.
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
  | "identity:read";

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
  viewer: [
    "overview:read", "monitoring:read", "analytics:read",
  ],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(permission) ?? false;
}

export function permissionsFor(role: Role): Permission[] {
  return [...MATRIX[role]];
}
