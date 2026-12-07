import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, PageHeader } from "@/components/ui/Surface";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How WAVE turns workplace activity into clear answers: what gets measured, who can see it, and how it becomes insight you can act on.",
};

const STEPS = [
  {
    num: "01",
    icon: "activity" as const,
    title: "Activity is recorded at the workstation",
    summary:
      "Each workstation reports when someone is present and the activity state observed at that moment — Active, Not looking at screen, or Away.",
    points: [
      "Presence is detected automatically",
      "Each state is stored with a clear start and end time",
      "No video or images are kept",
    ],
  },
  {
    num: "02",
    icon: "grid" as const,
    title: "Records are organised for reporting",
    summary:
      "Recorded activity is stored as simple intervals — who, where, which state, how long — so it can be summarised reliably from any angle.",
    points: [
      "Employee and department context is attached",
      "Durations are calculated consistently",
      "Data stays current as new activity arrives",
    ],
  },
  {
    num: "03",
    icon: "chart" as const,
    title: "Insight is calculated from real records",
    summary:
      "The dashboard aggregates those intervals into the numbers that matter: total employees, who is present, recorded active time and company averages.",
    points: [
      "Daily and weekly trends",
      "Activity distribution and department comparisons",
      "Peak hours and averages at a glance",
    ],
  },
  {
    num: "04",
    icon: "report" as const,
    title: "You turn insight into decisions",
    summary:
      "Filter by date, employee or department, then export a clean CSV or PDF for review — so planning conversations start from the same evidence.",
    points: [
      "Reports by date, employee and department",
      "CSV for analysis, PDF for review",
      "Exports respect the same access rules",
    ],
  },
];

const QUESTIONS = [
  "How active is our workplace right now?",
  "How much active time is being recorded?",
  "What is the average activity across the company?",
  "How does activity differ between employees and departments?",
  "Where can management get insight from the recorded data?",
];

const ROLES = [
  {
    icon: "eye" as const,
    title: "Employee",
    scope: "Only themselves",
    body: "Sees their own profile, their own activity history and their own reports — no colleague, no department total, no company figures.",
    points: ["Own presence and active time", "Own history and reports"],
  },
  {
    icon: "building" as const,
    title: "Manager",
    scope: "Their department only",
    body: "Sees the employees, activity and reports of the department they manage, so they can support their team — and nothing outside it.",
    points: ["Department employees and activity", "Department reports and exports"],
  },
  {
    icon: "users" as const,
    title: "CEO",
    scope: "All departments",
    body: "Sees every department and the whole company side by side, to compare how activity differs across the organisation.",
    points: ["All departments and employees", "Company-wide trend and comparison"],
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" aria-hidden="true" />
        <div className="wave-container relative py-16 lg:py-20">
          <Badge tone="info" className="mb-5">How it works</Badge>
          <h1 className="max-w-3xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-primary sm:text-[46px]">
            From workplace activity to clear decisions
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-700">
            WAVE keeps things simple: it records workplace activity, organises it so it
            can be trusted, and turns it into insight you can act on — without asking you
            to learn how it is built.
          </p>
        </div>
      </section>

      {/* Steps */}
      <section className="py-16 lg:py-20">
        <div className="wave-container space-y-4">
          {STEPS.map((step) => (
            <article key={step.num} className="card overflow-hidden">
              <div className="grid lg:grid-cols-[1.1fr_1fr]">
                <div className="p-6 lg:p-8">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-cyan-300">
                      <Icon name={step.icon} size={18} />
                    </span>
                    <div>
                      <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-cyan-700">
                        Step {step.num}
                      </p>
                      <h2 className="text-[16px] font-semibold leading-tight text-primary">
                        {step.title}
                      </h2>
                    </div>
                  </div>
                  <p className="mt-4 text-[13.5px] leading-relaxed text-ink-500">
                    {step.summary}
                  </p>
                </div>

                <div className="border-t border-line bg-canvas p-6 lg:border-l lg:border-t-0 lg:p-8">
                  <p className="mb-3 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-ink-500">
                    What this means
                  </p>
                  <ul className="space-y-2.5">
                    {step.points.map((point) => (
                      <li key={point} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-700">
                        <Icon
                          name="check"
                          size={14}
                          className="mt-0.5 shrink-0 text-cyan-600"
                          strokeWidth={2.4}
                        />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Questions it answers */}
      <section className="border-y border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              The questions it answers
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-primary">
              Practical answers, from recorded data
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-ink-500">
              WAVE is built around the questions management actually asks. Each one is
              answered from recorded activity — never from estimation or simulation.
            </p>
            <ButtonLink href="/signin" className="mt-6" iconRight="arrow-right">
              Sign in to explore
            </ButtonLink>
          </div>

          <ul className="grid gap-3">
            {QUESTIONS.map((question) => (
              <li key={question} className="card flex items-start gap-3 p-4">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200">
                  <Icon name="check" size={13} strokeWidth={2.4} />
                </span>
                <span className="text-[13px] leading-relaxed text-ink-700">{question}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Access note */}
      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Who sees what"
            title="Three roles, three views"
            description="WAVE works with three roles only. Each one sees exactly as far as its responsibility reaches — an employee sees only themselves, a manager sees only their department, and the CEO sees all departments."
          />
          <div className="grid gap-4 md:grid-cols-3">
            {ROLES.map((role, index) => (
              <div key={role.title} className="card flex flex-col p-6">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-tint text-secondary">
                    <Icon name={role.icon} size={18} />
                  </span>
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-cyan-700">
                    {index === 0 ? "Self" : index === 1 ? "Department" : "Company"}
                  </span>
                </div>
                <h3 className="mt-4 text-[14px] font-semibold text-primary">{role.title}</h3>
                <p className="mt-1 text-[11.5px] font-medium uppercase tracking-[0.1em] text-cyan-700">
                  {role.scope}
                </p>
                <p className="mt-2.5 text-[13px] leading-relaxed text-ink-500">{role.body}</p>
                <ul className="mt-4 space-y-2 border-t border-line pt-4">
                  {role.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-700"
                    >
                      <Icon
                        name="check"
                        size={14}
                        className="mt-0.5 shrink-0 text-cyan-600"
                        strokeWidth={2.4}
                      />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-3 rounded-xl border border-line bg-canvas p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12.5px] leading-relaxed text-ink-700">
              Scope widens with responsibility: nothing is visible to a role outside
              the line above it.
            </p>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-500">
              <span className="rounded-full bg-surface px-2.5 py-1 ring-1 ring-inset ring-line">Self</span>
              <Icon name="chevron-right" size={12} />
              <span className="rounded-full bg-surface px-2.5 py-1 ring-1 ring-inset ring-line">Department</span>
              <Icon name="chevron-right" size={12} />
              <span className="rounded-full bg-surface px-2.5 py-1 ring-1 ring-inset ring-line">Company</span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-canvas py-14">
        <div className="wave-container flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-[13.5px] leading-relaxed text-ink-700">
            The best way to understand WAVE is to use it. Sign in and explore the
            dashboard your role gives you access to.
          </p>
          <div className="flex gap-2">
            <ButtonLink href="/about" variant="secondary" size="md">
              About WAVE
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
