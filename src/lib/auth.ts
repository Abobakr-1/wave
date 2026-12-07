import "server-only";
import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { queryOne, execute, type RowDataPacket } from "./db";
import { isRole, type Role } from "./roles";

const COOKIE = "wave_session";
const MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours
const LOCK_THRESHOLD = 6;
const LOCK_MINUTES = 15;

/**
 * Whether the session cookie is marked Secure.
 *
 * A Secure cookie is only stored by the browser over HTTPS. The documented
 * deployment has the dashboard served over plain HTTP on a LAN address
 * (the ESP32-CAM posts to `http://<server-ip>:3100`), so an unconditional
 * `secure: true` would make sign-in silently fail outside localhost.
 *
 * The default is therefore: Secure when actually served over TLS, which is
 * detected from the request scheme. `WAVE_COOKIE_SECURE` overrides it when the
 * app sits behind a reverse proxy that terminates TLS.
 *
 * Set `WAVE_COOKIE_SECURE=true` whenever the dashboard is reachable over
 * HTTPS. Leaving it false on an HTTP origin is a deployment choice, not a bug:
 * the session token must not be transmitted in cleartext over an untrusted
 * network either way.
 */
async function useSecureCookie(): Promise<boolean> {
  const override = process.env.WAVE_COOKIE_SECURE;
  if (override === "true") return true;
  if (override === "false") return false;
  try {
    const h = await headers();
    const proto = h.get("x-forwarded-proto")?.split(",")[0].trim();
    if (proto) return proto === "https";
    // No proxy headers: this is a direct HTTP connection (`next start` serves
    // plain HTTP), so a Secure cookie would never be stored.
    return false;
  } catch {
    // Outside a request scope (e.g. build-time); default to the safe path.
    return process.env.NODE_ENV === "production";
  }
}

export type SessionUser = {
  userId: number;
  username: string;
  fullName: string;
  role: Role;
  empId: number | null;
  /** Department this account manages. Non-null only for the manager role. */
  departmentId: number | null;
};

type UserRow = RowDataPacket & {
  user_ID: number;
  username: string;
  full_name: string | null;
  email: string | null;
  password_hash: string;
  role: string;
  emp_ID: number | null;
  is_active: number;
  must_change_pw: number;
  failed_logins: number;
  locked_until: Date | null;
};

function secret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error(
      "AUTH_SECRET must be set to at least 32 characters. Generate one with: openssl rand -base64 48",
    );
  }
  return new TextEncoder().encode(value);
}

export function validateSecretOrThrow(): void {
  secret();
}

/** Create a signed session cookie for a verified user. */
export async function createSession(user: SessionUser): Promise<void> {
  const token = await new SignJWT({
    uid: user.userId,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    empId: user.empId,
    depId: user.departmentId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer("wave")
    .setAudience("wave-dashboard")
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secret());

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await useSecureCookie(),
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  // Must match the attributes used when the cookie was written, otherwise
  // browsers keep the original cookie and sign-out appears to do nothing.
  jar.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: await useSecureCookie(),
    path: "/",
    maxAge: 0,
  });
}

/** Read and verify the current session. Returns null when absent or invalid. */
export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: "wave",
      audience: "wave-dashboard",
      algorithms: ["HS256"],
    });
    const role = isRole(payload.role) ? payload.role : null;
    if (!role || typeof payload.uid !== "number" || typeof payload.username !== "string") {
      return null;
    }
    return {
      userId: payload.uid,
      username: payload.username,
      fullName: typeof payload.fullName === "string" ? payload.fullName : payload.username,
      role,
      empId: typeof payload.empId === "number" ? payload.empId : null,
      departmentId: typeof payload.depId === "number" ? payload.depId : null,
    };
  } catch {
    return null;
  }
}

export type LoginResult =
  | { ok: true; user: SessionUser; mustChangePassword: boolean }
  | { ok: false; error: "invalid" | "inactive" | "locked"; message: string };

/**
 * Verify credentials with a constant-ish time response and account lockout.
 * Never reveals whether the username exists.
 */
export async function verifyCredentials(
  username: string,
  password: string,
): Promise<LoginResult> {
  const row = await queryOne<UserRow>(
    `SELECT user_ID, username, full_name, email, password_hash, role, emp_ID, dep_ID,
            is_active, must_change_pw, failed_logins, locked_until
       FROM user_account WHERE username = ? LIMIT 1`,
    [username],
  );

  const genericFailure: LoginResult = {
    ok: false,
    error: "invalid",
    message: "Incorrect username or password.",
  };

  if (!row) {
    // Equalise timing against a real hash so user enumeration is harder.
    await bcrypt.compare(password, "$2b$12$C6UzMDM.H6dfI/f/IKcEe.9r0M7v0U6Z8d2w6kyg4XQcK3r1oSbGu");
    return genericFailure;
  }

  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return {
      ok: false,
      error: "locked",
      message: "This account is temporarily locked after repeated failed attempts. Try again later.",
    };
  }

  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) {
    const attempts = row.failed_logins + 1;
    const lock = attempts >= LOCK_THRESHOLD
      ? new Date(Date.now() + LOCK_MINUTES * 60_000)
      : null;
    await execute(
      `UPDATE user_account SET failed_logins = ?, locked_until = ? WHERE user_ID = ?`,
      [attempts, lock, row.user_ID],
    );
    return genericFailure;
  }

  if (row.is_active === 0) {
    return {
      ok: false,
      error: "inactive",
      message: "This account has been deactivated. Contact an administrator.",
    };
  }

  if (!isRole(row.role)) {
    return genericFailure;
  }

  await execute(
    `UPDATE user_account
        SET failed_logins = 0, locked_until = NULL, last_login_at = NOW()
      WHERE user_ID = ?`,
    [row.user_ID],
  );

  return {
    ok: true,
    mustChangePassword: row.must_change_pw === 1,
    user: {
      userId: row.user_ID,
      username: row.username,
      fullName: row.full_name || row.username,
      role: row.role,
      empId: row.emp_ID ?? null,
      departmentId: row.dep_ID ?? null,
    },
  };
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

/** Best-effort client IP for the audit trail. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 60);
  return h.get("x-real-ip")?.slice(0, 60) ?? "local";
}
