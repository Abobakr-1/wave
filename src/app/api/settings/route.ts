import { z } from "zod";
import { requireApiUser } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { fail, ok, handleApiError } from "@/lib/http";
import { getSettings, saveSettings } from "@/lib/queries/users";

export const dynamic = "force-dynamic";

const Body = z.object({
  org_name: z.string().trim().min(1, "Organisation name is required.").max(120),
  org_timezone: z.string().trim().max(60),
  retention_days: z.string().regex(/^\d{2,4}$/, "Enter a number of days."),
  privacy_show_identity: z.enum(["true", "false"]),
  privacy_frame_capture: z.enum(["true", "false"]),
});

export async function GET() {
  try {
    await requireApiUser("settings:read");
    return ok({ settings: await getSettings() });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireApiUser("settings:write");
    const json = await request.json().catch(() => null);
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const days = Number(parsed.data.retention_days);
    if (days < 30 || days > 3650) {
      return fail(400, "invalid_retention", "Retention must be between 30 and 3650 days.");
    }

    await saveSettings(parsed.data);

    const ip = await clientIp();
    await recordAudit({
      user,
      action: "settings.update",
      entity: "app_setting",
      detail: Object.entries(parsed.data)
        .map(([k, v]) => `${k}=${v}`)
        .join(" ")
        .slice(0, 400),
      ip,
    });

    return ok({ saved: true });
  } catch (error) {
    return handleApiError(error);
  }
}