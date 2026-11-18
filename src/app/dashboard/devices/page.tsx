import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { can } from "@/lib/roles";
import { getDeviceStatuses } from "@/lib/queries/devices";
import { listEmployees, listDepartments } from "@/lib/queries/employees";
import { query, type RowDataPacket } from "@/lib/db";
import { PageHeader, Card, CardHeader, Badge, EmptyState, StatusDot } from "@/components/ui/Surface";
import { StatCard } from "@/components/ui/StatCard";
import { Icon } from "@/components/ui/Icon";
import { DevicesView } from "@/components/dashboard/DevicesView";
import { formatDuration, relativeTime } from "@/lib/format";

export const metadata: Metadata = { title: "Devices" };
export const dynamic = "force-dynamic";

export type TelemetryPoint = {
  cameraId: number;
  reportedAt: string;
  present: boolean | null;
  distanceCm: number | null;
  pir: boolean | null;
  sessionSeconds: number | null;
};

export default async function DevicesPage() {
  const user = await requirePermission("devices:read", "/dashboard/devices");

  const [devices, employees, departments, telemetry] = await Promise.all([
    getDeviceStatuses(),
    listEmployees(
      { from: "1970-01-01", to: "2100-01-01", preset: "custom" },
      { sort: "name" },
    ),
    listDepartments(),
    query<
      RowDataPacket & {
        camera_ID: number;
        reported_at: Date;
        present: number | null;
        distance_cm: string | null;
        pir: number | null;
        session_seconds: number | null;
      }
    >(
      `SELECT t.camera_ID, t.reported_at, t.present, t.distance_cm, t.pir, t.session_seconds
         FROM device_telemetry t
         JOIN (
           SELECT camera_ID, MAX(telemetry_ID) AS max_id
             FROM device_telemetry
            GROUP BY camera_ID
         ) latest ON latest.max_id = t.telemetry_ID`,
    ),
  ]);

  const canWrite = can(user.role, "devices:write");
  const online = devices.filter((d) => d.online).length;
  const telemetryByCamera: Record<number, TelemetryPoint> = {};
  for (const t of telemetry) {
    telemetryByCamera[Number(t.camera_ID)] = {
      cameraId: Number(t.camera_ID),
      reportedAt: new Date(t.reported_at).toISOString(),
      present: t.present === null ? null : Number(t.present) === 1,
      distanceCm: t.distance_cm === null ? null : Number(t.distance_cm),
      pir: t.pir === null ? null : Number(t.pir) === 1,
      sessionSeconds: t.session_seconds,
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hardware"
        title="Devices"
        description="ESP32-CAM units and their sensor telemetry. A camera is considered online only when it has reported within the last 15 minutes."
        actions={
          canWrite ? (
            <DevicesView
              employees={employees.map((e) => ({
                value: String(e.employeeId),
                label: e.fullName,
              }))}
              departments={departments.map((d) => ({
                value: String(d.departmentId),
                label: d.name,
              }))}
              mode="register"
            />
          ) : (
            <Badge tone="neutral">Read-only</Badge>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered devices" value={devices.length} icon="device" tone="navy" />
        <StatCard
          label="Online now"
          value={online}
          icon="wifi"
          tone="emerald"
          hint={`${devices.length - online} offline`}
        />
        <StatCard
          label="Recording today"
          value={devices.filter((d) => d.eventsIn24h > 0).length}
          icon="activity"
          tone="cyan"
          hint="devices with events in 24h"
        />
        <StatCard
          label="Telemetry coverage"
          value={`${Object.keys(telemetryByCamera).length}/${devices.length || 0}`}
          icon="sensor"
          tone="amber"
          hint="devices reporting sensor state"
        />
      </div>

      {devices.length === 0 ? (
        <Card>
          <CardHeader icon="device" title="No devices registered" />
          <EmptyState
            icon="camera"
            title="No capture devices yet"
            description="Register an ESP32-CAM to start recording activity. The device will post events and telemetry to the ingest endpoints."
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {devices.map((device) => {
            const telem = telemetryByCamera[device.cameraId] ?? null;
            return (
              <Card key={device.cameraId} className="overflow-hidden">
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
                  <div className="flex items-start gap-3">
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                        device.online ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <Icon name="camera" size={18} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-[14px] font-semibold text-navy-900">
                        {device.name}
                      </h2>
                      <p className="mt-0.5 truncate text-[11px] text-ink-500">
                        {device.location ?? "No location set"}
                      </p>
                    </div>
                  </div>
                  <StatusDot
                    online={device.online}
                    label={device.online ? "Online" : "Offline"}
                    pulse={device.online}
                  />
                </div>

                <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
                  <div className="px-5 py-3">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-ink-500">
                      Last communication
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium text-navy-900">
                      {relativeTime(device.lastSeenAt)}
                    </p>
                  </div>
                  <div className="px-5 py-3">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-ink-500">
                      Events (24h)
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium tabular-nums text-navy-900">
                      {device.eventsIn24h}
                    </p>
                  </div>
                </div>

                {/* Sensor status */}
                <div className="space-y-2 border-b border-line px-5 py-3">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-ink-500">
                    Sensor state
                  </p>
                  {telem ? (
                    <div className="grid grid-cols-3 gap-2">
                      <SensorChip
                        label="PIR motion"
                        active={telem.pir === true}
                        unavailable={telem.pir === null}
                      />
                      <SensorChip
                        label="Presence"
                        active={telem.present === true}
                        unavailable={telem.present === null}
                      />
                      <div className="rounded-lg bg-canvas px-2 py-1.5 ring-1 ring-inset ring-line">
                        <p className="text-[9px] uppercase tracking-wide text-ink-500">Distance</p>
                        <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-navy-900">
                          {telem.distanceCm === null ? "—" : `${telem.distanceCm.toFixed(0)} cm`}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-ink-500">
                      No telemetry received yet. The device will populate this after its first
                      status post.
                    </p>
                  )}
                  {telem && (
                    <p className="text-[10px] text-ink-500">
                      Reported {relativeTime(telem.reportedAt)}
                      {telem.sessionSeconds !== null && (
                        <> · session {formatDuration(telem.sessionSeconds)}</>
                      )}
                    </p>
                  )}
                </div>

                <dl className="space-y-1.5 px-5 py-3">
                  {[
                    ["Assigned to", device.employeeName ?? "Unassigned"],
                    ["Device UID", device.deviceUid ?? "—"],
                    ["IP address", device.ipAddress ?? "—"],
                    ["Firmware", device.firmware ?? "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-3">
                      <dt className="text-[10.5px] text-ink-500">{k}</dt>
                      <dd className="max-w-[60%] truncate text-right font-mono text-[10.5px] text-navy-900">
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>

                {canWrite && (
                  <div className="border-t border-line bg-canvas px-5 py-2.5">
                    <DevicesView
                      device={device}
                      employees={employees.map((e) => ({
                        value: String(e.employeeId),
                        label: e.fullName,
                      }))}
                      departments={departments.map((d) => ({
                        value: String(d.departmentId),
                        label: d.name,
                      }))}
                      mode="row-actions"
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader
          icon="info"
          title="Device integration"
          description="How the ESP32 firmware connects to this dashboard"
        />
        <div className="space-y-3 p-5">
          <div className="rounded-lg border border-line bg-canvas p-3">
            <p className="mb-1.5 font-mono text-[10.5px] font-semibold text-navy-900">
              POST /api/device/event
            </p>
            <pre className="overflow-x-auto text-[10px] leading-relaxed text-ink-700 scroll-thin">
{`{
  "type": "check_in" | "check_out",
  "employee": "Full Name",
  "time": "2026-11-18T09:14:03",
  "session_seconds": 0,
  "device_uid": "ESP32-CAM-1"
}`}
            </pre>
          </div>
          <div className="rounded-lg border border-line bg-canvas p-3">
            <p className="mb-1.5 font-mono text-[10.5px] font-semibold text-navy-900">
              POST /api/device/telemetry
            </p>
            <pre className="overflow-x-auto text-[10px] leading-relaxed text-ink-700 scroll-thin">
{`{
  "device_uid": "ESP32-CAM-1",
  "present": true,
  "distance_cm": 84.5,
  "pir": true,
  "session_seconds": 312
}`}
            </pre>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-500">
            Both endpoints require the <code className="rounded bg-navy-50 px-1 py-0.5 font-mono text-[10px]">x-device-token</code>{" "}
            header to match the <code className="rounded bg-navy-50 px-1 py-0.5 font-mono text-[10px]">DEVICE_INGEST_TOKEN</code>{" "}
            environment value. When no token is configured, writes are refused so unauthenticated
            data can never be recorded.
          </p>
        </div>
      </Card>
    </div>
  );
}

function SensorChip({
  label,
  active,
  unavailable,
}: {
  label: string;
  active: boolean;
  unavailable: boolean;
}) {
  return (
    <div className="rounded-lg bg-canvas px-2 py-1.5 ring-1 ring-inset ring-line">
      <p className="text-[9px] uppercase tracking-wide text-ink-500">{label}</p>
      <p
        className={`mt-0.5 flex items-center gap-1 text-[11px] font-semibold ${
          unavailable ? "text-slate-400" : active ? "text-emerald-700" : "text-slate-500"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            unavailable ? "bg-slate-300" : active ? "bg-emerald-500" : "bg-slate-400"
          }`}
        />
        {unavailable ? "n/a" : active ? "detected" : "none"}
      </p>
    </div>
  );
}