import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, PageHeader } from "@/components/ui/Surface";

export const metadata: Metadata = {
  title: "About WAVE",
  description:
    "Why WAVE exists: the workplace visibility problem, the proposed solution, project objectives, vision and development roadmap.",
};

const PROBLEMS = [
  {
    icon: "eye" as const,
    title: "Utilisation is estimated, not measured",
    body:
      "Desk bookings and badge logs describe intent and entry, not whether a person was actually present and working at a workstation.",
  },
  {
    icon: "list" as const,
    title: "Activity data is fragmented",
    body:
      "Attendance systems, camera footage and occupancy sensors rarely share a model, so cross-referencing them is manual work.",
  },
  {
    icon: "clock" as const,
    title: "Insight arrives too late",
    body:
      "Monthly exports cannot inform a same-week staffing decision, and continuous video review is not a realistic workflow.",
  },
  {
    icon: "shield" as const,
    title: "Monitoring without a boundary",
    body:
      "Always-on video raises legitimate concerns. Without explicit retention rules and access control, adoption stalls.",
  },
];

const OBJECTIVES = [
  {
    id: "O1",
    title: "Detect genuine presence",
    body:
      "Combine PIR motion with ultrasonic distance so a session only opens when a person is physically at the workstation, reducing false positives from passing traffic.",
  },
  {
    id: "O2",
    title: "Classify activity states",
    body:
      "Derive gaze direction from face landmarks and map it to three auditable states: Active, Not looking at screen, and Away.",
  },
  {
    id: "O3",
    title: "Persist interval records",
    body:
      "Write every state change as a start/end interval with a computed duration into a relational schema that supports reliable aggregation.",
  },
  {
    id: "O4",
    title: "Present operational analytics",
    body:
      "Expose daily trends, activity distribution, department comparison and hour-of-day concentration without a separate reporting pipeline.",
  },
  {
    id: "O5",
    title: "Enforce access boundaries",
    body:
      "Sign sessions, scope every query by role, and keep an audit trail of administrative actions.",
  },
  {
    id: "O6",
    title: "Stay affordable",
    body:
      "Use commodity ESP32 hardware and open libraries so a single unit can be deployed for the cost of a sensor kit.",
  },
];

const ROADMAP = [
  {
    phase: "Delivered",
    tone: "success" as const,
    items: [
      "ESP32-CAM capture with PIR and ultrasonic presence fusion",
      "MediaPipe gaze classification into three activity states",
      "MySQL event store with interval records and reporting view",
      "Secure dashboard with role-based access and audit logging",
      "CSV and PDF reporting from live queries",
    ],
  },
  {
    phase: "In progress",
    tone: "info" as const,
    items: [
      "Multi-person identification and per-employee session attribution",
      "Device heartbeat monitoring with offline alerting",
      "Configurable retention windows",
    ],
  },
  {
    phase: "Planned",
    tone: "neutral" as const,
    items: [
      "On-premise deployment package for pilot sites",
      "Anonymised aggregate mode for space planning",
      "Longitudinal capacity and utilisation modelling",
    ],
  },
];

export default function AboutPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" aria-hidden="true" />
        <div className="wave-container relative py-16 lg:py-20">
          <Badge tone="info" className="mb-5">About the project</Badge>
          <h1 className="max-w-3xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-navy-900 sm:text-[46px]">
            A measurement layer for the physical workplace
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-700">
            WAVE — Workplace Activity Vision &amp; Evaluation — is a monitoring and
            analytics platform that converts camera and sensor signals into structured
            activity records. It was built as a graduation project with a commercial
            standard: real hardware, a real database, and a dashboard that reports what
            the sensors actually observed.
          </p>
          <dl className="mt-10 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-6 border-t border-line pt-8 sm:grid-cols-4">
            {[
              { k: "Domain", v: "Workplace operations" },
              { k: "Hardware", v: "ESP32-CAM" },
              { k: "Processing", v: "Python · MediaPipe" },
              { k: "Storage", v: "MySQL 8" },
            ].map((item) => (
              <div key={item.k}>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                  {item.k}
                </dt>
                <dd className="mt-1 text-[13.5px] font-medium text-navy-900">{item.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Problem */}
      <section className="border-b border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
                The business problem
              </p>
              <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
                Organisations are managing space and time blind
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
                Facility and operations teams are asked to justify space, shifts and
                staffing with data that describes bookings rather than behaviour. The
                result is predictable: over-provisioned space, under-informed rosters
                and decisions that cannot be defended when challenged.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {PROBLEMS.map((problem) => (
                <div key={problem.title} className="card p-5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700">
                    <Icon name={problem.icon} size={17} />
                  </span>
                  <h3 className="mt-3.5 text-[13.5px] font-semibold text-navy-900">
                    {problem.title}
                  </h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">
                    {problem.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Solution */}
      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Proposed solution"
            title="Measure presence and activity at the source"
            description="Rather than instrument an entire building, WAVE places a single low-cost unit at a workstation. That unit resolves presence locally, classifies activity, and writes only structured intervals to the central database."
          />

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                step: "Edge",
                title: "Local sensing",
                body:
                  "The ESP32 board reads PIR and ultrasonic sensors every 200 ms and only wakes the camera path when a person is genuinely at the desk.",
                icon: "sensor" as const,
              },
              {
                step: "Service",
                title: "Vision processing",
                body:
                  "A Python service consumes frames, runs MediaPipe face landmarks, debounces state transitions over a five-second window, and writes intervals.",
                icon: "cpu" as const,
              },
              {
                step: "Surface",
                title: "Secure analytics",
                body:
                  "The dashboard queries the same tables the pipeline writes to, so what a manager sees is always the current record set — never a stale copy.",
                icon: "chart" as const,
              },
            ].map((layer) => (
              <article key={layer.title} className="card card-hover overflow-hidden">
                <div className="border-b border-line bg-navy-950 px-5 py-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-400">
                    {layer.step}
                  </p>
                  <h3 className="mt-1 text-[14px] font-semibold text-white">{layer.title}</h3>
                </div>
                <div className="p-5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700">
                    <Icon name={layer.icon} size={17} />
                  </span>
                  <p className="mt-3.5 text-[12.5px] leading-relaxed text-ink-500">
                    {layer.body}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Objectives */}
      <section id="objectives" className="scroll-mt-24 border-y border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Objectives"
            title="Six objectives, each traceable to the implementation"
            description="These are engineering objectives, not marketing claims. Each one maps to code that runs in the delivered system."
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {OBJECTIVES.map((objective) => (
              <div key={objective.id} className="card card-hover p-5">
                <div className="flex items-center gap-2">
                  <span className="grid h-6 min-w-6 place-items-center rounded-md bg-navy-900 px-1.5 font-mono text-[10px] font-semibold text-cyan-300">
                    {objective.id}
                  </span>
                  <h3 className="text-[13.5px] font-semibold text-navy-900">{objective.title}</h3>
                </div>
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-500">
                  {objective.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Vision + roadmap */}
      <section id="roadmap" className="scroll-mt-24 py-16 lg:py-20">
        <div className="wave-container grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              Vision
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
              Workplace analytics that people can accept
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
              The long-term goal is a platform where an organisation can answer
              utilisation questions with evidence, while employees can see precisely what
              is recorded about them. That means three commitments:
            </p>
            <ul className="mt-6 space-y-4">
              {[
                {
                  title: "Record conclusions, not footage",
                  body: "The system stores classifications and durations. Video is a transient input, not a retained asset.",
                },
                {
                  title: "Make the boundary visible",
                  body: "Every role sees a different surface, and the limits of what is recorded are stated in the product itself.",
                },
                {
                  title: "Keep the data portable",
                  body: "A relational schema and plain CSV export mean an organisation is never locked into this implementation.",
                },
              ].map((item, i) => (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cyan-50 font-mono text-[10px] font-semibold text-cyan-700 ring-1 ring-inset ring-cyan-200">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-navy-900">{item.title}</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-500">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            {ROADMAP.map((group) => (
              <div key={group.phase} className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-3">
                  <h3 className="text-[13px] font-semibold text-navy-900">{group.phase}</h3>
                  <Badge tone={group.tone}>
                    {group.items.length} item{group.items.length === 1 ? "" : "s"}
                  </Badge>
                </div>
                <ul className="divide-y divide-line">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 px-5 py-2.5">
                      <Icon
                        name={group.tone === "success" ? "check" : group.tone === "info" ? "clock" : "plus"}
                        size={14}
                        className="mt-0.5 shrink-0 text-cyan-600"
                        strokeWidth={2.2}
                      />
                      <span className="text-[12.5px] leading-relaxed text-ink-700">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy */}
      <section id="privacy" className="scroll-mt-24 border-t border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Privacy"
            title="What WAVE records — and what it does not"
            description="This is a precise description of the data model, because vague privacy language is not useful to anyone."
          />
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line bg-emerald-50/60 px-5 py-3">
                <Icon name="check" size={15} className="text-emerald-700" strokeWidth={2.4} />
                <h3 className="text-[13px] font-semibold text-emerald-900">Recorded</h3>
              </div>
              <ul className="divide-y divide-line">
                {[
                  "Employee identifier and the workstation device that observed the event",
                  "Activity classification (Active, Not looking at screen, Away)",
                  "Interval start time, end time and computed duration in seconds",
                  "Device status, firmware version and last communication timestamp",
                  "Administrative actions: who changed what, and when",
                ].map((item) => (
                  <li key={item} className="px-5 py-3 text-[12.5px] leading-relaxed text-ink-700">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line bg-slate-50 px-5 py-3">
                <Icon name="close" size={15} className="text-slate-600" strokeWidth={2.4} />
                <h3 className="text-[13px] font-semibold text-slate-800">Not recorded</h3>
              </div>
              <ul className="divide-y divide-line">
                {[
                  "Video recordings or retained image frames",
                  "Audio of any kind",
                  "Keystrokes, screen contents or application usage",
                  "Biometric templates — identification returns a name, not a face signature",
                  "Performance scores, rankings or automated judgements",
                ].map((item) => (
                  <li key={item} className="px-5 py-3 text-[12.5px] leading-relaxed text-ink-700">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-5">
            <div className="flex gap-3">
              <Icon name="info" size={17} className="mt-0.5 shrink-0 text-amber-700" />
              <p className="text-[12.5px] leading-relaxed text-amber-900">
                <strong className="font-semibold">Interpretation matters.</strong> An
                activity classification states what the camera observed at a moment in
                time. It does not measure productivity, effort or intent, and it should
                never be used as the sole basis for a personnel decision. Any deployment
                should be accompanied by a written notice to the people being observed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="scroll-mt-24 py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Security model"
            title="Authentication, authorisation and accountability"
            description="Security controls are implemented in the application layer and verified by automated checks against the running service."
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: "lock" as const,
                title: "Credential handling",
                body: "Passwords are stored as bcrypt hashes at cost factor 12. Failed attempts trigger temporary lockout, and login errors never reveal whether a username exists.",
              },
              {
                icon: "shield" as const,
                title: "Session integrity",
                body: "Sessions are HS256-signed JWTs in HttpOnly, SameSite cookies with an eight-hour expiry, verified on every request.",
              },
              {
                icon: "users" as const,
                title: "Permission matrix",
                body: "Three roles — Administrator, Analyst and Viewer — map to an explicit permission list checked in every page and API handler.",
              },
              {
                icon: "list" as const,
                title: "Audit trail",
                body: "Employee, device, user and configuration changes are appended to an audit table with actor, target, detail and timestamp.",
              },
            ].map((item) => (
              <div key={item.title} className="card p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700">
                  <Icon name={item.icon} size={17} />
                </span>
                <h3 className="mt-3.5 text-[13px] font-semibold text-navy-900">{item.title}</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-500">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-canvas p-5">
            <p className="flex-1 text-[13px] text-ink-700">
              Review the implementation details, or sign in and inspect the access
              boundaries for each role.
            </p>
            <ButtonLink href="/technology" variant="secondary" size="sm">
              Technology overview
            </ButtonLink>
            <ButtonLink href="/signin" size="sm" iconRight="arrow-right">
              Sign in
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}