import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { fail, ok, handleApiError } from "@/lib/http";
import { resolveCamera, touchDevice } from "@/lib/queries/devices";
import { execute, queryOne } from "@/lib/db";
import { recordAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Device authentication. The ESP32 firmware sends a shared token. When no token
 * is configured, writes are refused outright rather than accepting anonymous
 * activity into the system of record.
 */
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

/** Payload emitted by esp32cam_attendance.ino sendEvent(). */
const EventBody = z.object({
  type: z.enum(["check_in", "check_out"]),
  employee: z.string().trim().max(150).optional(),
  time: z.string().trim().max(40).optional(),
  session_seconds: z.number().int().min(0).max(86_400).optional(),
  device_uid: z.string().trim().max(80).optional(),
  camera_name: z.string().trim().max(100).optional(),
});

/**
 * Map firmware events onto the activity types the vision service uses:
 *   check_in  -> Active, with an open interval (end_time NULL)
 *   check_out -> Away,   closed interval carrying the session duration
 */
export async function POST(request: Request) {
  try {
    const auth = authorized(request);
    if (!auth.ok) return fail(401, "unauthorized_device", auth.reason);

    const json = await request.json().catch(() => null);
    const parsed = EventBody.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_payload", "The event payload did not match the expected shape.", {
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

    const activityName = body.type === "check_in" ? "Active" : "Away";
    const activity = await queryOne<RowDataPacket & { activity_type_ID: number }>(
      `SELECT activity_type_ID FROM activity_type
        WHERE activity_name = ?
        ORDER BY activity_type_ID LIMIT 1`,
      [activityName],
    );

    if (!activity) {
      return fail(
        500,
        "missing_activity_type",
        `The activity type "${activityName}" is not defined in the database.`,
      );
    }

    const parsedTime = body.time ? new Date(body.time) : new Date();
    const reportedAt = Number.isNaN(parsedTime.getTime()) ? new Date() : parsedTime;

    const duration =
      body.type === "check_out" ? Math.max(0, body.session_seconds ?? 0) : null;

    // For a check-out the session began (reportedAt - duration) seconds ago.
    const startTime =
      body.type === "check_out"
        ? new Date(reportedAt.getTime() - (duration ?? 0) * 1000)
        : reportedAt;

    const insert = await execute(
      `INSERT INTO activity_event
         (emp_ID, camera_ID, activity_type_ID, start_time, end_time, duration_seconds)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        camera.employeeId,
        camera.cameraId,
        activity.activity_type_ID,
        startTime,
        body.type === "check_out" ? reportedAt : null,
        duration,
      ],
    );

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "device";
    await touchDevice(camera.cameraId, { ipAddress: ip, online: true });
    await recordAudit({
      action: `device.${body.type}`,
      entity: "activity_event",
      entityId: Number(insert.insertId),
      detail: `${body.employee ?? "unknown"} · ${duration ?? 0}s`,
      ip,
    });

    return ok({
      recorded: true,
      eventId: Number(insert.insertId),
      activity: activityName,
      cameraId: camera.cameraId,
      employeeId: camera.employeeId,
    });
  } catch (error) {
    return handleApiError(error);
  }
}