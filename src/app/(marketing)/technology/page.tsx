import type { Metadata } from "next";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, PageHeader } from "@/components/ui/Surface";

export const metadata: Metadata = {
  title: "Technology",
  description:
    "The WAVE technology stack: ESP32-CAM firmware, PIR and ultrasonic sensor fusion, Python and MediaPipe vision processing, MySQL 8 storage and a Next.js analytics dashboard.",
};

type Layer = {
  id: string;
  label: string;
  title: string;
  description: string;
  items: Array<{ name: string; role: string; icon: IconName; detail: string }>;
};

const LAYERS: Layer[] = [
  {
    id: "edge",
    label: "Layer 01 · Edge",
    title: "Capture and presence hardware",
    description:
      "A single ESP32 board owns the sensor loop. It runs continuously without a host PC, which means the capture path survives a dashboard outage.",
    items: [
      {
        name: "ESP32-CAM (OV2640)",
        role: "Vision capture",
        icon: "camera",
        detail: "JPEG capture over Wi-Fi; posts frames to the identification endpoint.",
      },
      {
        name: "PIR motion sensor",
        role: "Presence gate",
        icon: "sensor",
        detail: "Detects gross motion; held for 10 s so brief stillness does not end a session.",
      },
      {
        name: "HC-SR04 ultrasonic",
        role: "Distance gate",
        icon: "sensor",
        detail: "Median of three reads every 200 ms; below 120 cm counts as at the desk.",
      },
    ],
  },
  {
    id: "processing",
    label: "Layer 02 · Processing",
    title: "Vision and classification",
    description:
      "A Python service consumes frames and turns eye geometry into a small, fixed set of activity states with explicit debouncing.",
    items: [
      {
        name: "Python 3",
        role: "Service runtime",
        icon: "cpu",
        detail: "Long-running loop with explicit start/end interval handling.",
      },
      {
        name: "OpenCV",
        role: "Frame handling",
        icon: "eye",
        detail: "Decodes the MJPEG stream and prepares frames for landmark detection.",
      },
      {
        name: "MediaPipe Face Landmarker",
        role: "Face mesh",
        icon: "sparkles",
        detail: "478-point mesh with iris landmarks; single face, 0.5 confidence floor.",
      },
      {
        name: "Gaze classifier",
        role: "State mapping",
        icon: "activity",
        detail: "Iris-to-eye-corner ratios yield left, right, up, down or screen-facing.",
      },
    ],
  },
  {
    id: "storage",
    label: "Layer 03 · Storage",
    title: "Centralised event store",
    description:
      "MySQL holds the system of record. The dashboard, the reporting view and the processing service all agree on one schema.",
    items: [
      {
        name: "MySQL 8.4",
        role: "Relational store",
        icon: "database",
        detail: "InnoDB with foreign keys across employee, camera and activity type.",
      },
      {
        name: "activity_event",
        role: "System of record",
        icon: "list",
        detail: "One row per state change — start, end and computed duration.",
      },
      {
        name: "activity_report view",
        role: "Reporting layer",
        icon: "file",
        detail: "Pre-joined projection of events, employees, cameras and activity types.",
      },
      {
        name: "audit_log",
        role: "Accountability",
        icon: "shield",
        detail: "Append-only record of administrative actions with actor and timestamp.",
      },
    ],
  },
  {
    id: "dashboard",
    label: "Layer 04 · Application",
    title: "Dashboard and API",
    description:
      "A server-rendered application that queries MySQL directly on each request, with authorization enforced before any record is serialised.",
    items: [
      {
        name: "Next.js 15",
        role: "Application framework",
        icon: "grid",
        detail: "React Server Components render aggregates on the server; no client data fabrication.",
      },
      {
        name: "TypeScript",
        role: "Type safety",
        icon: "cpu",
        detail: "Strict mode across queries, API handlers and components.",
      },
      {
        name: "Tailwind CSS 4",
        role: "Design system",
        icon: "sparkles",
        detail: "Token-driven theme: navy primary, cyan accent, near-white surfaces.",
      },
      {
        name: "mysql2 + bcrypt + jose",
        role: "Data and security",
        icon: "lock",
        detail: "Pooled parameterised queries, cost-12 password hashing, signed sessions.",
      },
    ],
  },
];

const ARCHITECTURE = [
  { tier: "Device", content: ["ESP32-CAM", "PIR", "HC-SR04"], tone: "dark" },
  { tier: "Ingest", content: ["/api/device/event", "Token check", "Employee resolve"], tone: "mid" },
  { tier: "Process", content: ["Python service", "MediaPipe", "Gaze state"], tone: "mid" },
  { tier: "Store", content: ["MySQL 8.4", "activity_event", "audit_log"], tone: "mid" },
  { tier: "Serve", content: ["Next.js RSC", "Permission matrix", "CSV · PDF"], tone: "dark" },
];

export default function TechnologyPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" aria-hidden="true" />
        <div className="wave-container relative py-16 lg:py-20">
          <Badge tone="info" className="mb-5">Technology</Badge>
          <h1 className="max-w-3xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-navy-900 sm:text-[46px]">
            Four layers, each independently replaceable
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-700">
            WAVE is deliberately built from mainstream components. Nothing in the stack
            requires a proprietary service, and the boundary between layers is an HTTP
            call or a SQL query — both of which can be reimplemented.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: "Hardware", v: "ESP32-CAM + sensors" },
              { k: "Vision", v: "MediaPipe landmarks" },
              { k: "Storage", v: "MySQL 8.4" },
              { k: "Application", v: "Next.js + TypeScript" },
            ].map((item) => (
              <div key={item.k} className="rounded-xl border border-line bg-canvas px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500">
                  {item.k}
                </p>
                <p className="mt-1 text-[12.5px] font-medium text-navy-900">{item.v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Layers */}
      <section className="py-16 lg:py-20">
        <div className="wave-container space-y-12">
          {LAYERS.map((layer) => (
            <div key={layer.id}>
              <div className="mb-6 max-w-2xl">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-cyan-700">
                  {layer.label}
                </p>
                <h2 className="mt-2 font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-navy-900">
                  {layer.title}
                </h2>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-500">
                  {layer.description}
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {layer.items.map((item) => (
                  <article key={item.name} className="card card-hover group p-5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700 transition-colors group-hover:bg-navy-900 group-hover:text-cyan-300">
                        <Icon name={item.icon} size={17} />
                      </span>
                      <span className="rounded-full bg-canvas px-2 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-ink-500 ring-1 ring-inset ring-line">
                        {item.role}
                      </span>
                    </div>
                    <h3 className="mt-3.5 text-[13.5px] font-semibold leading-snug text-navy-900">
                      {item.name}
                    </h3>
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-500">
                      {item.detail}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Architecture */}
      <section id="architecture" className="scroll-mt-24 border-y border-line bg-navy-950 py-16 lg:py-20">
        <div className="wave-container">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-400">
              Architecture
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-white">
              One direction of data flow
            </h2>
            <p className="mt-4 text-[13.5px] leading-relaxed text-white/55">
              Readings travel in one direction. The dashboard never writes activity
              records; the processing service never renders. That separation is what makes
              the authorisation boundary meaningful.
            </p>
          </div>

          <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {ARCHITECTURE.map((tier, i) => (
              <li key={tier.tier} className="relative">
                <div
                  className={`h-full rounded-xl border p-4 ${
                    tier.tone === "dark"
                      ? "border-cyan-400/25 bg-cyan-400/[0.07]"
                      : "border-white/10 bg-white/[0.04]"
                  }`}
                >
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.15em] text-cyan-300/80">
                    Tier {i + 1}
                  </p>
                  <p className="mt-1 text-[13px] font-semibold text-white">{tier.tier}</p>
                  <ul className="mt-3 space-y-1">
                    {tier.content.map((c) => (
                      <li key={c} className="truncate font-mono text-[10.5px] text-white/50">
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
                {i < ARCHITECTURE.length - 1 && (
                  <Icon
                    name="chevron-right"
                    size={14}
                    className="absolute -right-2.5 top-1/2 hidden -translate-y-1/2 text-cyan-400/40 lg:block"
                  />
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Integration points */}
      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Integration"
            title="Documented endpoints, not hidden plumbing"
            description="Each integration point is a versioned HTTP endpoint or a named table. Anything below marked as available is implemented and reachable in this build."
          />

          <div className="card overflow-hidden">
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-line bg-canvas">
                    <th scope="col" className="px-5 py-3 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Endpoint</th>
                    <th scope="col" className="px-5 py-3 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Method</th>
                    <th scope="col" className="px-5 py-3 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Purpose</th>
                    <th scope="col" className="px-5 py-3 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[
                    ["/api/device/event", "POST", "Accept check-in / check-out events from the ESP32", "available"],
                    ["/api/device/telemetry", "POST", "Record sensor snapshot and refresh device heartbeat", "available"],
                    ["/api/employees", "GET · POST", "Employee directory reads and administrative creation", "available"],
                    ["/api/employees/[id]", "PATCH · DELETE", "Update or remove an employee record", "available"],
                    ["/api/devices", "POST", "Register a camera and bind it to an employee", "available"],
                    ["/api/monitoring/live", "GET", "Poll the current activity state for the live view", "available"],
                    ["/api/reports/export", "GET", "Export the filtered event set as CSV or PDF", "available"],
                    ["/api/auth/session", "GET", "Return the current session and effective permissions", "available"],
                    ["/api/users", "GET · POST", "Administrator-only account management", "available"],
                  ].map(([endpoint, method, purpose, status]) => (
                    <tr key={endpoint as string} className="hover:bg-canvas/60">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[11.5px] text-navy-900">
                        {endpoint}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[10.5px] text-cyan-700">
                        {method}
                      </td>
                      <td className="px-5 py-3 text-[12px] text-ink-500">{purpose}</td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: "lock" as const,
                title: "Device authentication",
                body: "Device endpoints accept a shared ingest token from the environment. When no token is configured the endpoint refuses writes rather than accepting anonymous data.",
              },
              {
                icon: "shield" as const,
                title: "Session authentication",
                body: "Dashboard endpoints require a verified session cookie. Role checks run before any query executes.",
              },
              {
                icon: "filter" as const,
                title: "Input validation",
                body: "Every request body is parsed against a schema; a malformed payload returns a structured 400 rather than a database error.",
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
        </div>
      </section>

      <section className="border-t border-line bg-canvas py-14">
        <div className="wave-container flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-700">
            The technology only matters if it produces a usable surface. Sign in and
            inspect the dashboard, or read the workflow that connects these layers.
          </p>
          <div className="flex gap-2">
            <ButtonLink href="/how-it-works" variant="secondary" size="md">
              How it works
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