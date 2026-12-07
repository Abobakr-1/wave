import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, PageHeader } from "@/components/ui/Surface";

export const metadata: Metadata = {
  title: "About WAVE",
  description:
    "Why WAVE exists: a clearer, evidence-based way for organisations to understand and plan how their workplaces are used.",
};

const PROBLEMS = [
  {
    icon: "eye" as const,
    title: "Utilisation is estimated, not measured",
    body:
      "Desk bookings and badge logs show intent, not whether a space was actually used. Capacity planning ends up based on assumptions.",
  },
  {
    icon: "list" as const,
    title: "Insight is fragmented",
    body:
      "Occupancy, attendance and space data usually live in separate tools, so pulling a clear picture together is manual work.",
  },
  {
    icon: "clock" as const,
    title: "Answers arrive too late",
    body:
      "Monthly reports cannot inform a decision that has to be made this week. Teams need current, trustworthy numbers.",
  },
  {
    icon: "shield" as const,
    title: "Privacy needs to be visible",
    body:
      "Workplace insight only earns trust when it is clear what is measured, who can see it and how it is protected.",
  },
];

const OUTCOMES = [
  {
    icon: "grid" as const,
    title: "One clear dashboard",
    body: "Headcount, presence, recorded active time and company averages in a single, easy-to-read view.",
  },
  {
    icon: "chart" as const,
    title: "Trends you can act on",
    body: "Daily and weekly activity, department comparisons and reports that support planning conversations.",
  },
  {
    icon: "shield" as const,
    title: "Access that fits the role",
    body: "Administrators, analysts, department managers and employees each see exactly what their responsibilities require — and nothing more.",
  },
];

export default function AboutPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" aria-hidden="true" />
        <div className="wave-container relative py-16 lg:py-20">
          <Badge tone="info" className="mb-5">About WAVE</Badge>
          <h1 className="max-w-3xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-primary sm:text-[46px]">
            A clearer view of the workplace
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-700">
            WAVE — Workplace Activity Vision &amp; Evaluation — is a workplace activity
            platform. It gives organisations an honest, evidence-based picture of how
            their offices and workstations are used, so space, staffing and ways of
            working can be planned on facts rather than guesswork.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/signin" iconRight="arrow-right">
              Sign in
            </ButtonLink>
            <ButtonLink href="/how-it-works" variant="secondary">
              See how it works
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="border-b border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
                The challenge
              </p>
              <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-primary">
                Managing space and time without reliable data
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
                Facility and operations teams are asked to justify space, shifts and
                staffing with records that describe bookings rather than real use. The
                result is predictable: over-provisioned space and decisions that are hard
                to defend.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {PROBLEMS.map((problem) => (
                <div key={problem.title} className="card p-5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-tint text-secondary">
                    <Icon name={problem.icon} size={17} />
                  </span>
                  <h3 className="mt-3.5 text-[13.5px] font-semibold text-primary">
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

      {/* Outcomes */}
      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="What WAVE changes"
            title="Measured insight, presented simply"
            description="Instead of one more report to wade through, WAVE gives every role a clear, current answer to a practical question about the workplace."
          />

          <div className="grid gap-5 md:grid-cols-3">
            {OUTCOMES.map((outcome) => (
              <article key={outcome.title} className="card card-hover p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-cyan-300">
                  <Icon name={outcome.icon} size={18} />
                </span>
                <h3 className="mt-4 text-[14px] font-semibold text-primary">{outcome.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-500">{outcome.body}</p>
              </article>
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
            description="Privacy is part of the product, not fine print. Here is a plain description of the data WAVE works with."
          />
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line bg-emerald-50/60 px-5 py-3">
                <Icon name="check" size={15} className="text-emerald-700" strokeWidth={2.4} />
                <h3 className="text-[13px] font-semibold text-emerald-900">What is recorded</h3>
              </div>
              <ul className="divide-y divide-line">
                {[
                  "Which employee and workstation an activity relates to",
                  "The activity state: Active, Not looking at screen, or Away",
                  "When the activity started and ended, and how long it lasted",
                  "The status and last contact time of each workstation",
                  "Administrative changes, and who made them",
                ].map((item) => (
                  <li key={item} className="px-5 py-3 text-[12.5px] leading-relaxed text-ink-700">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line bg-canvas px-5 py-3">
                <Icon name="close" size={15} className="text-slate-600" strokeWidth={2.4} />
                <h3 className="text-[13px] font-semibold text-slate-800">What is not recorded</h3>
              </div>
              <ul className="divide-y divide-line">
                {[
                  "Video recordings or stored images",
                  "Audio of any kind",
                  "Keystrokes, screen contents or application usage",
                  "Facial or biometric templates",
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
                activity state describes what was observed at a point in time. It does not
                measure productivity, effort or intent, and it should never be used as the
                sole basis for a personnel decision. Deployments should be accompanied by a
                written notice to the people involved.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="scroll-mt-24 py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Security"
            title="Access that is scoped, recorded and accountable"
            description="WAVE is built so that the right people can see the right information — and so that sensitive actions leave a trail."
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: "lock" as const,
                title: "Protected sign-in",
                body: "Accounts use strong passwords, sessions expire automatically, and repeated failed attempts are slowed down.",
              },
              {
                icon: "shield" as const,
                title: "Secure sessions",
                body: "Sign-in is carried in a protected session that the browser cannot read, and it is verified on every request.",
              },
              {
                icon: "users" as const,
                title: "Role-based access",
                body: "Administrator, Analyst, Department Manager and Employee roles each see only what their responsibilities require.",
              },
              {
                icon: "list" as const,
                title: "Accountability",
                body: "Administrative changes and report exports are recorded so activity can be reviewed after the fact.",
              },
            ].map((item) => (
              <div key={item.title} className="card p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-tint text-secondary">
                  <Icon name={item.icon} size={17} />
                </span>
                <h3 className="mt-3.5 text-[13px] font-semibold text-primary">{item.title}</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-500">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-canvas p-5">
            <p className="flex-1 text-[13px] text-ink-700">
              Want to see the workplace insights for yourself? Sign in and explore the
              dashboard your role gives you access to.
            </p>
            <ButtonLink href="/how-it-works" variant="secondary" size="sm">
              How it works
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