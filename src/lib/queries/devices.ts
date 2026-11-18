import "server-only";
import { query, queryOne, execute, type RowDataPacket } from "../db";

/** A camera is treated as online only if it reported within this window. */
const ONLINE_WINDOW_MINUTES = 15;

export type DeviceStatus = {
  cameraId: number;
  name: string;
  status: string;
  location: string | null;
  employeeId: number;
  employeeName: string | null;
  deviceUid: string | null;
  ipAddress: string | null;
  firmware: string | null;
  lastSeenAt: string | null;
  online: boolean;
  lastTelemetry: {
    reportedAt: string;
    present: boolean | null;
    distanceCm: number | null;
    pir: boolean | null;
    sessionSeconds: number | null;
  } | null;
  eventsIn24h: number;
};

type DeviceRow = RowDataPacket & {
  camera_ID: number;
  camera_name: string;
  status: string | null;
  location: string | null;
  emp_ID: number;
  employee_name: string | null;
  device_uid: string | null;
  ip_address: string | null;
  firmware: string | null;
  last_seen_at: Date | null;
  online: number;
  events_24h: number;
};

const BASE_SELECT = `
  SELECT c.camera_ID, c.camera_name, c.status, c.location, c.emp_ID,
         e.full_name AS employee_name,
         c.device_uid, c.ip_address, c.firmware, c.last_seen_at,
         CASE WHEN c.status = 'online'
                   AND (c.last_seen_at IS NULL
                        OR c.last_seen_at >= DATE_SUB(NOW(), INTERVAL ${ONLINE_WINDOW_MINUTES} MINUTE))
              THEN 1 ELSE 0 END AS online,
         (SELECT COUNT(*) FROM activity_event ev
           WHERE ev.camera_ID = c.camera_ID
             AND ev.start_time >= DATE_SUB(NOW(), INTERVAL 24 HOUR)) AS events_24h
    FROM camera c
    LEFT JOIN employee e ON e.emp_ID = c.emp_ID
`;

export async function getDeviceStatuses(): Promise<DeviceStatus[]> {
  const rows = await query<DeviceRow>(`${BASE_SELECT} ORDER BY c.camera_name`);

  if (rows.length === 0) return [];

  // Latest telemetry row per camera in a single query.
  const telemetry = await query<
    RowDataPacket & {
      telemetry_ID: number;
      camera_ID: number;
      reported_at: Date;
      present: number | null;
      distance_cm: string | null;
      pir: number | null;
      session_seconds: number | null;
    }
  >(
    `SELECT t.telemetry_ID, t.camera_ID, t.reported_at, t.present, t.distance_cm,
            t.pir, t.session_seconds
       FROM device_telemetry t
       JOIN (
         SELECT camera_ID, MAX(telemetry_ID) AS max_id
           FROM device_telemetry
          GROUP BY camera_ID
       ) latest ON latest.max_id = t.telemetry_ID`,
  );

  const byCamera = new Map(telemetry.map((t) => [t.camera_ID, t]));

  return rows.map((row) => {
    const t = byCamera.get(row.camera_ID);
    return {
      cameraId: Number(row.camera_ID),
      name: row.camera_name,
      status: row.status ?? "offline",
      location: row.location,
      employeeId: Number(row.emp_ID),
      employeeName: row.employee_name,
      deviceUid: row.device_uid,
      ipAddress: row.ip_address,
      firmware: row.firmware,
      lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).toISOString() : null,
      online: Number(row.online) === 1,
      eventsIn24h: Number(row.events_24h ?? 0),
      lastTelemetry: t
        ? {
            reportedAt: new Date(t.reported_at).toISOString(),
            present: t.present === null ? null : Number(t.present) === 1,
            distanceCm: t.distance_cm === null ? null : Number(t.distance_cm),
            pir: t.pir === null ? null : Number(t.pir) === 1,
            sessionSeconds: t.session_seconds,
          }
        : null,
    };
  });
}

export async function getDevice(cameraId: number): Promise<DeviceStatus | null> {
  const all = await getDeviceStatuses();
  return all.find((d) => d.cameraId === cameraId) ?? null;
}

/** Resolve the camera that a device payload belongs to. */
export async function resolveCamera(identifier: {
  deviceUid?: string | null;
  cameraName?: string | null;
}): Promise<{ cameraId: number; employeeId: number } | null> {
  if (identifier.deviceUid) {
    const row = await queryOne<RowDataPacket & { camera_ID: number; emp_ID: number }>(
      `SELECT camera_ID, emp_ID FROM camera WHERE device_uid = ? LIMIT 1`,
      [identifier.deviceUid],
    );
    if (row) return { cameraId: Number(row.camera_ID), employeeId: Number(row.emp_ID) };
  }
  if (identifier.cameraName) {
    const row = await queryOne<RowDataPacket & { camera_ID: number; emp_ID: number }>(
      `SELECT camera_ID, emp_ID FROM camera WHERE camera_name = ? LIMIT 1`,
      [identifier.cameraName],
    );
    if (row) return { cameraId: Number(row.camera_ID), employeeId: Number(row.emp_ID) };
  }
  return null;
}

/** Mark a device as seen and record its reported metadata. */
export async function touchDevice(
  cameraId: number,
  meta: { ipAddress?: string | null; firmware?: string | null; online?: boolean },
): Promise<void> {
  await execute(
    `UPDATE camera
        SET status = ?, last_seen_at = NOW(),
            ip_address = COALESCE(?, ip_address),
            firmware = COALESCE(?, firmware)
      WHERE camera_ID = ?`,
    [meta.online === false ? "offline" : "online", meta.ipAddress ?? null, meta.firmware ?? null, cameraId],
  );
}

export async function recordTelemetry(params: {
  cameraId: number;
  reportedAt: Date;
  present: boolean | null;
  distanceCm: number | null;
  pir: boolean | null;
  sessionSeconds: number | null;
  payload?: unknown;
}): Promise<void> {
  await execute(
    `INSERT INTO device_telemetry
       (camera_ID, reported_at, present, distance_cm, pir, session_seconds, payload)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      params.cameraId,
      params.reportedAt,
      params.present === null ? null : params.present ? 1 : 0,
      params.distanceCm,
      params.pir === null ? null : params.pir ? 1 : 0,
      params.sessionSeconds,
      params.payload ? JSON.stringify(params.payload) : null,
    ],
  );
}

/** Register a new camera. Administrative action. */
export async function createDevice(input: {
  name: string;
  location: string | null;
  employeeId: number;
  deviceUid: string | null;
  ipAddress: string | null;
}): Promise<number> {
  const result = await execute(
    `INSERT INTO camera (camera_name, status, location, emp_ID, device_uid, ip_address)
     VALUES (?, 'offline', ?, ?, ?, ?)`,
    [input.name, input.location, input.employeeId, input.deviceUid, input.ipAddress],
  );
  return Number(result.insertId);
}

export async function updateDevice(
  cameraId: number,
  input: {
    name: string;
    location: string | null;
    employeeId: number;
    deviceUid: string | null;
    ipAddress: string | null;
    firmware: string | null;
  },
): Promise<void> {
  await execute(
    `UPDATE camera
        SET camera_name = ?, location = ?, emp_ID = ?, device_uid = ?,
            ip_address = ?, firmware = ?
      WHERE camera_ID = ?`,
    [
      input.name,
      input.location,
      input.employeeId,
      input.deviceUid,
      input.ipAddress,
      input.firmware,
      cameraId,
    ],
  );
}

export async function deleteDevice(cameraId: number): Promise<void> {
  // Refuse to orphan historical events: the FK on activity_event has no cascade.
  const linked = await queryOne<RowDataPacket & { n: number }>(
    `SELECT COUNT(*) AS n FROM activity_event WHERE camera_ID = ?`,
    [cameraId],
  );
  if (Number(linked?.n ?? 0) > 0) {
    throw new Error("This device has recorded activity and cannot be deleted.");
  }
  await execute(`DELETE FROM device_telemetry WHERE camera_ID = ?`, [cameraId]);
  await execute(`DELETE FROM camera WHERE camera_ID = ?`, [cameraId]);
}