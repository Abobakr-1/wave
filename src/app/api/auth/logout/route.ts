import { destroySession, getSession, clientIp } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { ok, handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await getSession();
    const ip = await clientIp();
    await destroySession();
    if (user) {
      await recordAudit({
        user,
        action: "auth.logout",
        entity: "user_account",
        entityId: user.userId,
        ip,
      });
    }
    return ok({ signedOut: true });
  } catch (error) {
    return handleApiError(error);
  }
}