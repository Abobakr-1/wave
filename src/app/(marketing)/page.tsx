import type { Metadata } from "next";
import Link from "next/link";
import { Icon, WaveMark } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Surface";
import { DashboardPreview } from "@/components/marketing/DashboardPreview";

export const metadata: Metadata = {
  title: "Workplace Activity Vision & Evaluation",
  description:
    "WAVE converts ESP32-CAM video and PIR/ultrasonic sensor signals into structured workplace activity data, then presents it through a secure analytics dashboard.",
};

const METRICS = [
  { value: "ESP32-CAM", label: "Edge capture device" },
  { value: "MediaPipe", label: "Face-mesh classification" },
  { value: "MySQL", label: "Centralised event store" },
  { value: "RBAC", label: "Three-tier access control" },
];

const FEATURES = [
  {
    icon: "camera" as const,
    title: "Presence detection you can defend",
    body:
      "PIR motion plus ultrasonic ranging confirm that someone is actually at a workstation before a session opens. Distance thresholds suppress corridor traffic and passing reflections.",
    points: ["Dual-sensor confirmation", "Distance-gated sessions", "Automatic session close"],
  },
  {
    icon: "eye" as const,
    title: "Activity classification, not surveillance",
    body:
      "On-device face landmarks produce three plain classifications — Active, Not looking at screen, Away — and each is written as a timed interval with an explicit start and end.",
    points: ["Landmark-based gaze estimate", "Debounced state changes", "Interval-based records"],
  },
  {
    icon: "chart" as const,
    title: "Analytics that answer real questions",
    body:
      "Daily volume, activity distribution, department comparison and hour-of-day concentration are computed directly from the event table — no separate reporting store to drift out of sync.",
    points: ["Daily and weekly trends", "Department rollups", "Hourly concentration"],
  },
  {
    icon: "report" as const,
    title: "Reports your team can act on",
    body:
      "Filter by date, department and activity type, then export the exact result set to CSV for analysis or a paginated PDF for management review.",
    points: ["CSV export", "Paginated PDF", "Date-bounded queries"],
  },
  {
    icon: "device" as const,
    title: "Device health in one place",
    body:
      "Camera status, last communication time, firmware and sensor telemetry are tracked per device so a silent camera is visible before it becomes a data gap.",
    points: ["Heartbeat tracking", "Per-sensor status", "Offline detection"],
  },
  {
    icon: "shield" as const,
    title: "Access control by design",
    body:
      "Sessions are signed, HttpOnly cookies. Every dashboard route and API handler checks a single permission matrix, and administrative actions are written to an audit log.",
    points: ["Signed sessions", "Permission matrix", "Audit trail"],
  },
];

const FLOW = [
  {
    step: "01",
    title: "Sense",
    body: "PIR and ultrasonic sensors establish whether a person is genuinely at the desk.",
    icon: "sensor" as const,
  },
  {
    step: "02",
    title: "Capture",
    body: "The ESP32-CAM streams frames and posts a still image for identification.",
    icon: "camera" as const,
  },
  {
    step: "03",
    title: "Classify",
    body: "MediaPipe face landmarks resolve gaze direction into an activity state.",
    icon: "cpu" as const,
  },
  {
    step: "04",
    title: "Persist",
    body: "Each state change becomes a timed interval in the central MySQL database.",
    icon: "database" as const,
  },
  {
    step: "05",
    title: "Evaluate",
    body: "The dashboard aggregates those intervals into trends and reports.",
    icon: "chart" as const,
  },
];

const STACK = [
  { name: "ESP32-CAM", role: "Edge vision", icon: "camera" as const },
  { name: "PIR + HC-SR04", role: "Presence fusion", icon: "sensor" as const },
  { name: "Python + OpenCV", role: "Frame pipeline", icon: "cpu" as const },
  { name: "MediaPipe", role: "Face landmarks", icon: "eye" as const },
  { name: "MySQL 8", role: "Event store", icon: "database" as const },
  { name: "Next.js", role: "Dashboard", icon: "grid" as const },
];

export default function HomePage() {
  return (
    <>
      {/* ------------------------------------------------ Hero */}
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-70" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-cyan-200/25 blur-[120px]"
          aria-hidden="true"
        />
        <div className="wave-container relative py-16 lg:py-24">
          <div className="grid items-center gap-14 lg:grid-cols-[1.12fr_1fr]">
            <div className="animate-rise">
              <Badge tone="info" className="mb-5">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-600" />
                Computer vision · Sensor fusion · Analytics
              </Badge>

              <h1 className="font-display text-[36px] font-semibold leading-[1.1] tracking-[-0.03em] text-navy-900 sm:text-[42px] lg:text-[40px] xl:text-[44px]">
                Know how your workplace
                <br className="hidden sm:block" />{" "}
                <span className="accent-text">actually operates.</span>
              </h1>

              <p className="mt-6 max-w-xl text-[15.5px] leading-relaxed text-ink-700">
                WAVE turns camera frames and sensor readings into structured activity
                intervals, then presents them as operational insight. Presence is
                confirmed by two independent sensors, every event carries a real
                timestamp, and access is scoped by role.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <ButtonLink href="/dashboard" size="lg" iconRight="arrow-right">
                  Open the dashboard
                </ButtonLink>
                <ButtonLink href="/how-it-works" size="lg" variant="secondary" icon="activity">
                  See how it works
                </ButtonLink>
              </div>

              <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-7 sm:grid-cols-4">
                {METRICS.map((metric) => (
                  <div key={metric.label}>
                    <dt className="text-[13px] font-semibold text-navy-900">{metric.value}</dt>
                    <dd className="mt-0.5 text-[11.5px] leading-snug text-ink-500">
                      {metric.label}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="animate-rise [animation-delay:120ms]">
              <DashboardPreview />
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Problem */}
      <section className="border-b border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              The operating gap
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
              Workplace decisions are still made on estimates
            </h2>
            <p className="mt-4 text-[14.5px] leading-relaxed text-ink-500">
              Most organisations know how many desks they own, but not how those desks
              are actually used. Without reliable presence and activity data, capacity
              planning, shift design and space decisions rely on recollection.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: "clock" as const,
                title: "Invisible utilisation",
                body: "Occupancy is inferred from bookings, not from measured presence.",
              },
              {
                icon: "list" as const,
                title: "Fragmented records",
                body: "Attendance and activity live in separate tools that never reconcile.",
              },
              {
                icon: "shield" as const,
                title: "Unclear boundaries",
                body: "Monitoring without explicit access rules erodes trust.",
              },
            ].map((item) => (
              <div key={item.title} className="card card-hover p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700">
                  <Icon name={item.icon} size={17} />
                </span>
                <h3 className="mt-3.5 text-[13.5px] font-semibold text-navy-900">{item.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Features */}
      <section className="py-16 lg:py-24">
        <div className="wave-container">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              Capabilities
            </p>
            <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
              A complete pipeline, from sensor edge to decision
            </h2>
            <p className="mt-4 text-[14.5px] leading-relaxed text-ink-500">
              Each capability below is implemented in the running system: the hardware
              firmware, the processing service and the dashboard all operate on the same
              event model.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="card card-hover group p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-cyan-300 transition-colors group-hover:bg-navy-800">
                  <Icon name={feature.icon} size={18} />
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-navy-900">{feature.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-500">{feature.body}</p>
                <ul className="mt-4 space-y-1.5 border-t border-line pt-4">
                  {feature.points.map((point) => (
                    <li key={point} className="flex items-center gap-2 text-[12px] text-ink-700">
                      <Icon name="check" size={13} className="shrink-0 text-cyan-600" strokeWidth={2.4} />
                      {point}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Flow */}
      <section className="border-y border-line bg-navy-950 py-16 lg:py-24">
        <div className="wave-container">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-400">
                Signal path
              </p>
              <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight tracking-[-0.025em] text-white">
                How a moment becomes a measurable interval
              </h2>
            </div>
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-cyan-300 hover:text-cyan-200"
            >
              Full technical walkthrough
              <Icon name="arrow-right" size={15} />
            </Link>
          </div>

          <ol className="mt-12 grid gap-3 md:grid-cols-5">
            {FLOW.map((stage, i) => (
              <li key={stage.step} className="relative">
                <div className="h-full rounded-xl border border-white/10 bg-white/[0.04] p-5 transition-colors hover:border-cyan-400/30 hover:bg-white/[0.07]">
                  <div className="flex items-center justify-between">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-400/10 text-cyan-300">
                      <Icon name={stage.icon} size={16} />
                    </span>
                    <span className="font-mono text-[11px] text-white/30">{stage.step}</span>
                  </div>
                  <h3 className="mt-4 text-[13.5px] font-semibold text-white">{stage.title}</h3>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-white/55">{stage.body}</p>
                </div>
                {i < FLOW.length - 1 && (
                  <Icon
                    name="chevron-right"
                    size={14}
                    className="absolute -right-2.5 top-1/2 hidden -translate-y-1/2 text-white/20 md:block"
                  />
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------ Stack */}
      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
                Technology
              </p>
              <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
                Deliberately boring infrastructure
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
                Affordable hardware, a well-understood vision library and a relational
                database. Every component can be replaced independently without
                invalidating historical records.
              </p>
              <ButtonLink
                href="/technology"
                variant="secondary"
                className="mt-6"
                iconRight="arrow-right"
              >
                Explore the stack
              </ButtonLink>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {STACK.map((item) => (
                <div
                  key={item.name}
                  className="card flex flex-col justify-between gap-3 p-4 transition-all hover:border-navy-200 hover:shadow-[var(--shadow-raised)]"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-canvas text-navy-700">
                    <Icon name={item.icon} size={16} />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-navy-900">{item.name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-500">{item.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Privacy */}
      <section className="border-t border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              Privacy &amp; security
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
              Monitoring with an explicit contract
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
              WAVE records <strong className="font-semibold text-navy-900">classifications and intervals</strong>,
              not video archives. Frames are processed to determine state and are not
              stored by the platform. Activity labels describe what the camera observed;
              they are informational signals, not assessments of employee performance.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/about#privacy" variant="secondary" size="sm">
                Read the privacy approach
              </ButtonLink>
              <ButtonLink href="/about#security" variant="ghost" size="sm" iconRight="arrow-right">
                Security model
              </ButtonLink>
            </div>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              { icon: "lock" as const, title: "No frame retention", body: "The database stores events, not images." },
              { icon: "shield" as const, title: "Role-scoped views", body: "Viewers never see employee identities." },
              { icon: "list" as const, title: "Audit trail", body: "Administrative actions are recorded." },
              { icon: "info" as const, title: "Clear language", body: "Classifications are labelled as signals." },
            ].map((item) => (
              <li key={item.title} className="card p-4">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-navy-700 ring-1 ring-inset ring-line">
                  <Icon name={item.icon} size={15} />
                </span>
                <p className="mt-3 text-[12.5px] font-semibold text-navy-900">{item.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------ CTA */}
      <section className="relative overflow-hidden bg-white py-16 lg:py-20">
        <div className="pointer-events-none absolute inset-0 dot-backdrop opacity-40" aria-hidden="true" />
        <div className="wave-container relative">
          <div className="overflow-hidden rounded-2xl border border-navy-800 bg-navy-950 px-6 py-12 text-center sm:px-12 lg:py-16">
            <div className="mx-auto max-w-2xl">
              <WaveMark size={44} className="mx-auto" />
              <h2 className="mt-6 font-display text-[28px] font-semibold leading-tight tracking-[-0.025em] text-white sm:text-[32px]">
                See the platform with real records
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-white/60">
                The dashboard reads directly from the WAVE database. Sign in with an
                administrator, analyst or viewer account to see exactly what each role
                is permitted to access.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <ButtonLink
                  href="/signin"
                  size="lg"
                  className="!border-cyan-400 !bg-cyan-400 !text-navy-950 hover:!bg-cyan-300"
                  iconRight="arrow-right"
                >
                  Sign in
                </ButtonLink>
                <ButtonLink
                  href="/about"
                  size="lg"
                  variant="ghost"
                  className="!border-white/20 !text-white hover:!bg-white/10"
                >
                  About the project
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}