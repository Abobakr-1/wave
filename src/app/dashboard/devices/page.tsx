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

/** A reading older than this is shown as a past observation, never as live. */
const FRESH_WINDOW_MS = 15 * 60 * 1000;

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
        eyebrow="Workstations"
        title="Devices"
        description="Workstations that record workplace activity. A workstation is considered online only when it has reported within the last 15 minutes."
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
        <StatCard label="Registered workstations" value={devices.length} icon="device" tone="navy" />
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
          hint="workstations with activity in 24h"
        />
        <StatCard
          label="Presence sensor coverage"
          value={`${Object.keys(telemetryByCamera).length}/${devices.length || 0}`}
          icon="sensor"
          tone="amber"
          hint="workstations with sensor readings"
        />
      </div>

      {devices.length === 0 ? (
        <Card>
          <CardHeader icon="device" title="No workstations registered" />
          <EmptyState
            icon="camera"
            title="No workstations yet"
            description="Add a workstation to start recording workplace activity."
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {devices.map((device) => {
            const telem = telemetryByCamera[device.cameraId] ?? null;
            const stale =
              telem !== null && Date.now() - new Date(telem.reportedAt).getTime() > FRESH_WINDOW_MS;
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
                      <h2 className="truncate text-[14px] font-semibold text-primary">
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
                      Last reported
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium text-primary">
                      {relativeTime(device.lastSeenAt)}
                    </p>
                  </div>
                  <div className="px-5 py-3">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-ink-500">
                      Activities (24h)
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium tabular-nums text-primary">
                      {device.eventsIn24h}
                    </p>
                  </div>
                </div>

                {/* Sensor status */}
                <div className="space-y-2 border-b border-line px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-ink-500">
                      Presence sensor
                    </p>
                    {telem && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ring-1 ring-inset ${
                          stale
                            ? "bg-slate-100 text-slate-600 ring-slate-200"
                            : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        }`}
                      >
                        {!stale && <span className="live-dot h-1 w-1 rounded-full bg-emerald-500" />}
                        {stale ? "Not live" : "Live"}
                      </span>
                    )}
                  </div>
                  {telem ? (
                    <div className="grid grid-cols-3 gap-2">
                      <SensorChip
                        label="Movement"
                        active={telem.pir === true}
                        unavailable={telem.pir === null}
                        stale={stale}
                      />
                      <SensorChip
                        label="Presence"
                        active={telem.present === true}
                        unavailable={telem.present === null}
                        stale={stale}
                      />
                      <div className="rounded-lg bg-canvas px-2 py-1.5 ring-1 ring-inset ring-line">
                        <p className="text-[9px] uppercase tracking-wide text-ink-500">Distance</p>
                        <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-primary">
                          {telem.distanceCm === null ? "—" : `${telem.distanceCm.toFixed(0)} cm`}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-ink-500">
                      No sensor readings yet. This workstation will report its status shortly.
                    </p>
                  )}
                  {telem && (
                    <p className="text-[10px] text-ink-500">
                      {stale ? "Last reading" : "Reported"} {relativeTime(telem.reportedAt)}
                      {telem.sessionSeconds !== null && (
                        <> · session {formatDuration(telem.sessionSeconds)}</>
                      )}
                      {stale && <> · this is a past reading, not a live state</>}
                    </p>
                  )}
                </div>

                <dl className="space-y-1.5 px-5 py-3">
                  {[
                    ["Assigned to", device.employeeName ?? "Unassigned"],
                    ["Location", device.location ?? "Not set"],
                    ["Last contact", relativeTime(device.lastSeenAt)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-3">
                      <dt className="text-[10.5px] text-ink-500">{k}</dt>
                      <dd className="max-w-[60%] truncate text-right text-[10.5px] text-primary">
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
          title="How workstations report"
          description="A short, non-technical overview of how workstation data reaches your dashboard"
        />
        <div className="space-y-4 p-5">
          <ul className="space-y-3">
            {[
              "Each workstation records presence and activity state locally.",
              "It sends activity and a status update to WAVE on a regular basis.",
              "A workstation that has not reported in 15 minutes is shown as offline.",
              "Sensor readings older than 15 minutes are shown as past readings, not live.",
              "No video, images or audio are stored at any stage.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-ink-700">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-cyan-600" strokeWidth={2.4} />
                {item}
              </li>
            ))}
          </ul>
          <p className="rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-[11.5px] leading-relaxed text-ink-500">
            Workstations are registered by an administrator. Only authorised devices can
            send activity to WAVE.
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
  stale,
}: {
  label: string;
  active: boolean;
  unavailable: boolean;
  stale: boolean;
}) {
  // Stale readings are never presented with live "detected" styling.
  const tone = unavailable
    ? "text-slate-400"
    : stale
      ? "text-slate-500"
      : active
        ? "text-emerald-700"
        : "text-slate-500";
  const dot = unavailable
    ? "bg-slate-300"
    : stale
      ? "bg-slate-300"
      : active
        ? "bg-emerald-500"
        : "bg-slate-400";
  const text = unavailable ? "n/a" : active ? "detected" : "none";

  return (
    <div className="rounded-lg bg-canvas px-2 py-1.5 ring-1 ring-inset ring-line">
      <p className="text-[9px] uppercase tracking-wide text-ink-500">{label}</p>
      <p className={`mt-0.5 flex items-center gap-1 text-[11px] font-semibold ${tone}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {text}
      </p>
    </div>
  );
}