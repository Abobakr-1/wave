import "server-only";
import { redirect } from "next/navigation";
import { getSession, type SessionUser } from "./auth";
import { can, canAny, scopeFor, type Permission, type Role, type Scope } from "./roles";

/** Server-component guard: redirects to sign-in when unauthenticated. */
export async function requireUser(returnTo?: string): Promise<SessionUser> {
  const user = await getSession();
  if (!user) {
    const target = returnTo ? `?next=${encodeURIComponent(returnTo)}` : "";
    redirect(`/signin${target}`);
  }
  return user;
}

/** Server-component guard: requires a permission, else renders forbidden. */
export async function requirePermission(
  permission: Permission,
  returnTo?: string,
): Promise<SessionUser> {
  const user = await requireUser(returnTo);
  if (!can(user.role, permission)) {
    redirect("/dashboard/forbidden");
  }
  return user;
}

/**
 * Server-component guard that additionally resolves the caller's data scope.
 * A role that requires a link the account does not have (a manager without a
 * department, an employee without an employee record) is sent to the
 * forbidden page rather than silently degraded to a wider scope.
 */
export async function requireScope(
  permission: Permission,
  returnTo?: string,
): Promise<{ user: SessionUser; scope: Scope }> {
  const user = await requirePermission(permission, returnTo);
  const scope = scopeFor({
    role: user.role,
    empId: user.empId,
    departmentId: user.departmentId,
  });
  if (!scope) redirect("/dashboard/forbidden");
  return { user, scope };
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** API guard: throws ApiError(401/403) that route handlers translate to JSON. */
export async function requireApiUser(permission?: Permission): Promise<SessionUser> {
  const user = await getSession();
  if (!user) throw new ApiError(401, "unauthenticated", "Sign-in required.");
  if (permission && !can(user.role, permission)) {
    throw new ApiError(403, "forbidden", "Your role does not permit this action.");
  }
  return user;
}

/**
 * API guard that also resolves the caller's data scope. Handlers build their
 * queries from the returned scope — never from request parameters — so an
 * employee or manager cannot widen their view by editing an id.
 *
 * Accepts one permission or a list; any one is sufficient to open the surface.
 * The scope still decides which rows come back.
 */
export async function requireApiScope(
  permission: Permission | Permission[],
): Promise<{ user: SessionUser; scope: Scope }> {
  const user = await requireApiUser();
  const perms = Array.isArray(permission) ? permission : [permission];
  if (!canAny(user.role, perms)) {
    throw new ApiError(403, "forbidden", "Your role does not permit this action.");
  }
  const scope = scopeFor({
    role: user.role,
    empId: user.empId,
    departmentId: user.departmentId,
  });
  if (!scope) {
    throw new ApiError(
      403,
      "unlinked_account",
      "Your account is not linked to the records this role requires. Contact an administrator.",
    );
  }
  return { user, scope };
}

export function assertRole(user: SessionUser, allowed: Role[]): void {
  if (!allowed.includes(user.role)) {
    throw new ApiError(403, "forbidden", "Your role does not permit this action.");
  }
}
