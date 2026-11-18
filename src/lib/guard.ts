import "server-only";
import { redirect } from "next/navigation";
import { getSession, type SessionUser } from "./auth";
import { can, type Permission, type Role } from "./roles";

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

export function assertRole(user: SessionUser, allowed: Role[]): void {
  if (!allowed.includes(user.role)) {
    throw new ApiError(403, "forbidden", "Your role does not permit this action.");
  }
}
