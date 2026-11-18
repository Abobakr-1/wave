import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { fail, ok, handleApiError } from "@/lib/http";
import { resolveCamera, touchDevice, recordTelemetry } from "@/lib/queries/devices";

export const dynamic = "force-dynamic";

function authorized(request: Request): { ok: true } | { ok: false; reason: string } {
  const expected = process.env.DEVICE_INGEST_TOKEN;
  if (!expected || expected.length < 16) {
    return {
      ok: false,
      reason: "Device ingest is disabled: DEVICE_INGEST_TOKEN is not configured.",
    };
  }
  const provided = request.headers.get("x-device-token") ?? "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return { ok: false, reason: "Invalid device token." };
  if (!timingSafeEqual(a, b)) return { ok: false, reason: "Invalid device token." };
  return { ok: true };
}

/**
 * Accepts the JSON that the firmware's /status endpoint already produces:
 *   { time, present, employee, session, distance_cm, pir, today[] }
 * The payload is stored as a snapshot and refreshes the device heartbeat.
 */
const TelemetryBody = z.object({
  device_uid: z.string().trim().max(80).optional(),
  camera_name: z.string().trim().max(100).optional(),
  time: z.string().trim().max(40).optional(),
  present: z.boolean().optional(),
  employee: z.string().trim().max(150).optional(),
  session: z.string().trim().max(32).optional(),
  distance_cm: z.number().min(0).max(1000).nullable().optional(),
  pir: z.boolean().optional(),
  firmware: z.string().trim().max(40).optional(),
  today: z
    .array(z.object({ name: z.string().max(150), worked: z.string().max(32) }))
    .max(20)
    .optional(),
});

/** Parse the firmware's "HH:MM:SS" session string into seconds. */
function parseHms(value: string | undefined): number | null {
  if (!value) return null;
  const parts = value.split(":").map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return null;
  if (parts.length !== 3) return null;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

export async function POST(request: Request) {
  try {
    const auth = authorized(request);
    if (!auth.ok) return fail(401, "unauthorized_device", auth.reason);

    const json = await request.json().catch(() => null);
    const parsed = TelemetryBody.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_payload", "The telemetry payload did not match the expected shape.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const body = parsed.data;
    const camera = await resolveCamera({
      deviceUid: body.device_uid ?? null,
      cameraName: body.camera_name ?? null,
    });
    if (!camera) {
      return fail(
        404,
        "unknown_device",
        "No registered camera matches that device_uid or camera_name.",
      );
    }

    const parsedTime = body.time ? new Date(body.time) : new Date();
    const reportedAt = Number.isNaN(parsedTime.getTime()) ? new Date() : parsedTime;

    await recordTelemetry({
      cameraId: camera.cameraId,
      reportedAt,
      present: body.present ?? null,
      distanceCm: body.distance_cm ?? null,
      pir: body.pir ?? null,
      sessionSeconds: parseHms(body.session),
      payload: body,
    });

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
    await touchDevice(camera.cameraId, {
      ipAddress: ip,
      firmware: body.firmware ?? null,
      online: true,
    });

    return ok({ recorded: true, cameraId: camera.cameraId });
  } catch (error) {
    return handleApiError(error);
  }
}