import { z } from "zod";
import { requireApiUser } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp, hashPassword } from "@/lib/auth";
import { fail, ok, handleApiError } from "@/lib/http";
import { execute } from "@/lib/db";

export const dynamic = "force-dynamic";

const Body = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(150),
  email: z.string().trim().email("Enter a valid email address.").max(190).nullable().optional(),
  password: z.string().min(12, "Use at least 12 characters.").max(200).optional(),
});

/** Self-service profile update for the authenticated user. */
export async function PATCH(request: Request) {
  try {
    const user = await requireApiUser();
    const json = await request.json().catch(() => null);
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    if (data.password) {
      await execute(
        `UPDATE user_account
            SET full_name = ?, email = ?, password_hash = ?,
                failed_logins = 0, locked_until = NULL
          WHERE user_ID = ?`,
        [data.fullName, data.email ?? null, await hashPassword(data.password), user.userId],
      );
    } else {
      await execute(
        `UPDATE user_account SET full_name = ?, email = ? WHERE user_ID = ?`,
        [data.fullName, data.email ?? null, user.userId],
      );
    }

    const ip = await clientIp();
    await recordAudit({
      user,
      action: data.password ? "profile.password_change" : "profile.update",
      entity: "user_account",
      entityId: user.userId,
      detail: user.username,
      ip,
    });

    return ok({
      saved: true,
      // The session cookie carries the previous name; refresh the UI.
      reloadRecommended: true,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Duplicate entry")) {
      return fail(409, "duplicate_email", "That email address is already in use.");
    }
    return handleApiError(error);
  }
}