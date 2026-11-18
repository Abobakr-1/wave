import { getSession } from "@/lib/auth";
import { permissionsFor } from "@/lib/roles";
import { ok, handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Returns the effective session and permission list for the caller. */
export async function GET() {
  try {
    const user = await getSession();
    if (!user) return ok({ authenticated: false, user: null, permissions: [] });
    return ok({
      authenticated: true,
      user,
      permissions: permissionsFor(user.role),
    });
  } catch (error) {
    // Missing AUTH_SECRET surfaces here rather than crashing the page.
    return handleApiError(error);
  }
}