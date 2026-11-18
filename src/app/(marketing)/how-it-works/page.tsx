import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, PageHeader } from "@/components/ui/Surface";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "The WAVE signal path: sensor fusion, gaze classification, interval persistence and analytics — with the actual threshold values used by the system.",
};

const STAGES = [
  {
    num: "01",
    icon: "sensor" as const,
    title: "Sensors establish presence",
    summary:
      "PIR motion and ultrasonic distance are read continuously. A session opens only when both signals agree that a person is physically at the workstation.",
    details: [
      { k: "PIR poll", v: "Continuous digital read on GPIO 13" },
      { k: "Ultrasonic ranging", v: "HC-SR04 every 200 ms, median of 3 reads" },
      { k: "Presence threshold", v: "Distance below 120 cm" },
      { k: "Motion hold", v: "PIR counts as recent for 10 s" },
      { k: "Session close", v: "5 min with no PIR and no near reading" },
    ],
  },
  {
    num: "02",
    icon: "camera" as const,
    title: "The camera captures a frame",
    summary:
      "The ESP32-CAM takes a still frame and posts it to the identification service. The frame exists only long enough to resolve a name.",
    details: [
      { k: "Transport", v: "HTTP POST image/jpeg" },
      { k: "Re-identification", v: "Every 30 s while unknown, 15 min when identified" },
      { k: "Failure handling", v: "Frames discarded; session continues as unidentified" },
      { k: "Retention", v: "No frame is written to the database" },
    ],
  },
  {
    num: "03",
    icon: "cpu" as const,
    title: "Vision classifies the activity state",
    summary:
      "MediaPipe Face Landmarker locates the face mesh. Iris position relative to the eye corners yields a gaze direction, which maps to an activity state.",
    details: [
      { k: "Model", v: "MediaPipe Face Landmarker, single face" },
      { k: "Confidence floor", v: "0.5 detection, presence and tracking" },
      { k: "Gaze estimate", v: "Horizontal and vertical iris ratios" },
      { k: "States", v: "Active · Not looking at screen · Away" },
      { k: "Debounce", v: "5 s stable period before a state change is committed" },
    ],
  },
  {
    num: "04",
    icon: "database" as const,
    title: "Intervals are persisted",
    summary:
      "A state change closes the previous interval and opens a new one. Each row records a start time, an end time and a computed duration.",
    details: [
      { k: "Event row", v: "employee, camera, activity type, start, end, duration" },
      { k: "Close semantics", v: "End time is set when the state actually changed" },
      { k: "Duration", v: "Whole seconds between start and end" },
      { k: "Reporting view", v: "activity_report joins employee, camera and type" },
      { k: "Referential safety", v: "Foreign keys on employee, camera and activity type" },
    ],
  },
  {
    num: "05",
    icon: "chart" as const,
    title: "Analytics are computed from records",
    summary:
      "The dashboard aggregates the event table directly. There is no separate warehouse, so reported numbers cannot drift from what was recorded.",
    details: [
      { k: "Headline metrics", v: "Employee counts, presence, event totals" },
      { k: "Trends", v: "Daily series over the selected range" },
      { k: "Distribution", v: "Share of recorded time per activity type" },
      { k: "Comparison", v: "Per-department rollup" },
      { k: "Concentration", v: "Events grouped by hour of day" },
    ],
  },
  {
    num: "06",
    icon: "shield" as const,
    title: "Access is filtered by role",
    summary:
      "Before any record leaves the server, the session and the caller's role are verified against a single permission matrix.",
    details: [
      { k: "Session", v: "Signed JWT in an HttpOnly cookie, 8-hour expiry" },
      { k: "Roles", v: "Administrator · Analyst · Viewer" },
      { k: "Identity fields", v: "Withheld from Viewer role responses" },
      { k: "Administrative actions", v: "Written to the audit log" },
      { k: "Exports", v: "Requires explicit export permission" },
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" aria-hidden="true" />
        <div className="wave-container relative py-16 lg:py-20">
          <Badge tone="info" className="mb-5">System workflow</Badge>
          <h1 className="max-w-3xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-navy-900 sm:text-[46px]">
            From a sensor reading to a decision you can defend
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-700">
            WAVE is a six-stage pipeline. Each stage below lists the concrete mechanism
            and threshold used by the running implementation, so the behaviour is
            inspectable rather than implied.
          </p>
        </div>
      </section>

      {/* Pipeline overview strip */}
      <section className="border-b border-line bg-navy-950 py-8">
        <div className="wave-container">
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {STAGES.map((stage, i) => (
              <li key={stage.num} className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-400/10 text-cyan-300 ring-1 ring-inset ring-cyan-400/20">
                  <Icon name={stage.icon} size={15} />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[9.5px] text-cyan-400/70">{stage.num}</p>
                  <p className="truncate text-[11.5px] font-medium text-white">{stage.title}</p>
                </div>
                {i < STAGES.length - 1 && (
                  <span className="sr-only">then</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Stage detail */}
      <section className="py-16 lg:py-20">
        <div className="wave-container space-y-4">
          {STAGES.map((stage) => (
            <article key={stage.num} className="card overflow-hidden">
              <div className="grid lg:grid-cols-[1.05fr_1fr]">
                <div className="p-6 lg:p-8">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-cyan-300">
                      <Icon name={stage.icon} size={18} />
                    </span>
                    <div>
                      <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-cyan-700">
                        Stage {stage.num}
                      </p>
                      <h2 className="text-[16px] font-semibold leading-tight text-navy-900">
                        {stage.title}
                      </h2>
                    </div>
                  </div>
                  <p className="mt-4 text-[13.5px] leading-relaxed text-ink-500">
                    {stage.summary}
                  </p>
                </div>

                <div className="border-t border-line bg-canvas p-6 lg:border-l lg:border-t-0 lg:p-8">
                  <p className="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-ink-500">
                    Implementation detail
                  </p>
                  <dl className="space-y-2.5">
                    {stage.details.map((detail) => (
                      <div key={detail.k} className="flex items-baseline justify-between gap-4 border-b border-line/70 pb-2.5 last:border-0 last:pb-0">
                        <dt className="shrink-0 text-[11.5px] text-ink-500">{detail.k}</dt>
                        <dd className="text-right text-[12px] font-medium text-navy-900">
                          {detail.v}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Data model */}
      <section className="border-y border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Data model"
            title="Six tables carry the entire system"
            description="The schema is small on purpose. A single event table with three lookup tables makes every dashboard metric a straightforward join."
          />

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                name: "activity_event",
                primary: true,
                columns: [
                  ["event_ID", "BIGINT · PK"],
                  ["emp_ID", "FK → employee"],
                  ["camera_ID", "FK → camera"],
                  ["activity_type_ID", "FK → activity_type"],
                  ["start_time", "DATETIME · indexed"],
                  ["end_time", "DATETIME · nullable"],
                  ["duration_seconds", "INT · computed"],
                ],
              },
              {
                name: "employee",
                columns: [
                  ["emp_ID", "INT · PK"],
                  ["full_name", "VARCHAR(150)"],
                  ["dep_ID", "FK → department"],
                  ["job_title", "VARCHAR(100)"],
                  ["email", "VARCHAR(150) · unique"],
                  ["status", "VARCHAR(20)"],
                ],
              },
              {
                name: "camera",
                columns: [
                  ["camera_ID", "INT · PK"],
                  ["camera_name", "VARCHAR(100)"],
                  ["status", "online / offline"],
                  ["location", "VARCHAR(150)"],
                  ["emp_ID", "FK → employee"],
                  ["last_seen_at", "DATETIME"],
                ],
              },
              {
                name: "activity_type",
                columns: [
                  ["activity_type_ID", "INT · PK"],
                  ["activity_name", "VARCHAR(100)"],
                  ["description", "TEXT"],
                ],
              },
              {
                name: "department",
                columns: [
                  ["dep_ID", "INT · PK"],
                  ["dep_name", "VARCHAR(100)"],
                  ["dep_description", "TEXT"],
                ],
              },
              {
                name: "user_account",
                columns: [
                  ["user_ID", "INT · PK"],
                  ["username", "VARCHAR(100) · unique"],
                  ["password_hash", "bcrypt · cost 12"],
                  ["role", "admin / analyst / viewer"],
                  ["is_active", "TINYINT(1)"],
                  ["locked_until", "DATETIME · lockout"],
                ],
              },
            ].map((table) => (
              <div
                key={table.name}
                className={`card overflow-hidden ${table.primary ? "ring-1 ring-cyan-200" : ""}`}
              >
                <div className="flex items-center justify-between border-b border-line bg-navy-950 px-4 py-2.5">
                  <span className="flex items-center gap-1.5 font-mono text-[11.5px] font-medium text-white">
                    <Icon name="database" size={12} className="text-cyan-400" />
                    {table.name}
                  </span>
                  {table.primary && (
                    <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-cyan-300">
                      core
                    </span>
                  )}
                </div>
                <ul className="divide-y divide-line">
                  {table.columns.map(([col, type]) => (
                    <li key={col} className="flex items-baseline justify-between gap-3 px-4 py-1.5">
                      <span className="font-mono text-[11px] text-navy-900">{col}</span>
                      <span className="text-right text-[10px] text-ink-500">{type}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-start gap-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-cyan-50 text-cyan-700">
                <Icon name="info" size={17} />
              </span>
              <div className="min-w-[240px] flex-1">
                <p className="text-[13px] font-semibold text-navy-900">
                  Why intervals instead of samples
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink-500">
                  Storing one row per state <em>change</em> rather than one row per frame
                  keeps the table proportional to behaviour, not frame rate. A full day for
                  one workstation produces a handful of rows, which is why aggregation
                  stays fast as history grows.
                </p>
              </div>
              <ButtonLink href="/technology" variant="secondary" size="sm" iconRight="arrow-right">
                Technology stack
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* Thresholds table */}
      <section className="py-16 lg:py-20">
        <div className="wave-container grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              Tuning
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
              Behaviour is controlled by explicit constants
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
              Detection quality depends on the physical environment. Rather than hide
              that in a model, the system exposes named constants that a deployer can
              adjust for desk distance, lighting and traffic.
            </p>
          </div>

          <div className="card overflow-hidden">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                    Constant
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                    Default
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                    Effect
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[
                  ["PRESENCE_DISTANCE_CM", "120 cm", "Closer than this counts as at the desk"],
                  ["PIR_HOLD_MS", "10 s", "How long motion is treated as recent"],
                  ["NEAR_HOLD_MS", "5 s", "How long a near reading stays valid"],
                  ["ABSENT_TIMEOUT_MS", "5 min", "Silence before the session closes"],
                  ["CHANGE_DELAY", "5 s", "Stable period before committing a state"],
                  ["REVERIFY_EVERY_MS", "15 min", "Face re-check cadence while present"],
                ].map(([name, value, effect]) => (
                  <tr key={name}>
                    <td className="px-4 py-2.5 font-mono text-[10.5px] text-navy-900">{name}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-[11.5px] font-medium text-cyan-700">
                      {value}
                    </td>
                    <td className="px-4 py-2.5 text-[11.5px] text-ink-500">{effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-canvas py-14">
        <div className="wave-container flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-700">
            Ready to see the output of this pipeline? The dashboard aggregates the live
            event table and shows exactly what each role is permitted to view.
          </p>
          <div className="flex gap-2">
            <ButtonLink href="/technology" variant="secondary" size="md">
              Technology
            </ButtonLink>
            <ButtonLink href="/signin" size="md" iconRight="arrow-right">
              Sign in
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}