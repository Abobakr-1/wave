import { z } from "zod";
import { verifyCredentials, createSession, clientIp } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { recordAudit } from "@/lib/audit";
import { fail, ok, handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

const Body = z.object({
  username: z.string().trim().min(1, "Username is required.").max(100),
  password: z.string().min(1, "Password is required.").max(200),
});

/** Simple in-process rate limiter to blunt credential stuffing. */
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;

function rateLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

export async function POST(request: Request) {
  try {
    const ip = await clientIp();
    if (rateLimited(ip)) {
      return fail(429, "rate_limited", "Too many sign-in attempts. Wait a minute and try again.");
    }

    const json = await request.json().catch(() => null);
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_input", "Enter a username and password.");
    }

    const result = await verifyCredentials(parsed.data.username, parsed.data.password);

    if (!result.ok) {
      await recordAudit({
        action: "auth.login_failed",
        entity: "user_account",
        entityId: parsed.data.username,
        detail: result.error,
        ip,
      });
      const status = result.error === "locked" ? 423 : result.error === "inactive" ? 403 : 401;
      return fail(status, result.error, result.message);
    }

    await createSession(result.user);
    await recordAudit({
      user: result.user,
      action: "auth.login",
      entity: "user_account",
      entityId: result.user.userId,
      ip,
    });

    return ok({
      user: result.user,
      mustChangePassword: result.mustChangePassword,
      redirect: homeFor(result.user.role),
    });
  } catch (error) {
    return handleApiError(error);
  }
}