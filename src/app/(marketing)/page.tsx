import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Surface";
import { DashboardPreview } from "@/components/marketing/DashboardPreview";

export const metadata: Metadata = {
  title: "Workplace activity insight",
  description:
    "WAVE shows how your workplace is actually used — presence, recorded active time and activity trends — through one clear dashboard.",
};

/** The three business outcomes WAVE delivers. */
const BENEFITS = [
  {
    icon: "eye" as const,
    title: "Measure real utilisation",
    body:
      "See which workstations are genuinely in use, instead of relying on bookings or estimates.",
  },
  {
    icon: "chart" as const,
    title: "Spot patterns early",
    body:
      "Daily and weekly trends show how activity changes over time, so capacity and staffing decisions rest on evidence.",
  },
  {
    icon: "shield" as const,
    title: "Respect privacy",
    body:
      "WAVE records activity states, not video, and what each person can see is limited by their role.",
  },
];

/** A short, business-level list of the core product areas. */
const FEATURES = [
  {
    icon: "grid" as const,
    title: "Company dashboard",
    body:
      "Total employees, who is present now, recorded active time and company averages — on a single screen.",
  },
  {
    icon: "activity" as const,
    title: "Activity insights",
    body:
      "Understand daily and weekly trends, and how activity is distributed across your teams.",
  },
  {
    icon: "users" as const,
    title: "Employee activity",
    body:
      "Browse a clear employee directory with each person's recorded active time and activity history.",
  },
  {
    icon: "report" as const,
    title: "Reports and exports",
    body:
      "Filter by date, employee or department and export clean CSV or PDF reports for review.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line bg-surface">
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
                Workplace activity analytics
              </Badge>

              <h1 className="font-display text-[36px] font-semibold leading-[1.1] tracking-[-0.03em] text-primary sm:text-[42px] lg:text-[40px] xl:text-[44px]">
                Know how your workplace
                <br className="hidden sm:block" />{" "}
                <span className="accent-text">actually operates.</span>
              </h1>

              <p className="mt-6 max-w-xl text-[15.5px] leading-relaxed text-ink-700">
                WAVE is a workplace activity platform. It shows how your offices and
                workstations are really used — who is present, how much active time is
                recorded, and how activity differs across employees and departments —
                through one clear dashboard.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <ButtonLink href="/signin" size="lg" iconRight="arrow-right">
                  Sign in
                </ButtonLink>
                <ButtonLink href="/dashboard" size="lg" variant="secondary" icon="activity">
                  Explore the dashboard
                </ButtonLink>
              </div>
            </div>

            <div className="animate-rise [animation-delay:120ms]">
              <DashboardPreview />
            </div>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="border-b border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              Why teams choose WAVE
            </p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-tight tracking-[-0.025em] text-primary">
              Workplace decisions, made on evidence
            </h2>
            <p className="mt-4 text-[14.5px] leading-relaxed text-ink-500">
              Most organisations know how many desks they own, but not how those desks
              are actually used. WAVE closes that gap with clear, measured insight.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {BENEFITS.map((benefit) => (
              <div key={benefit.title} className="card card-hover p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-tint text-secondary">
                  <Icon name={benefit.icon} size={18} />
                </span>
                <h3 className="mt-4 text-[14px] font-semibold text-primary">{benefit.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-500">{benefit.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 lg:py-24">
        <div className="wave-container">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
              What you get
            </p>
            <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight tracking-[-0.025em] text-primary">
              Everything you need to understand workplace activity
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="card card-hover group flex gap-4 p-6">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-cyan-300 transition-colors group-hover:bg-navy-800">
                  <Icon name={feature.icon} size={19} />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold text-primary">{feature.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-500">{feature.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-surface py-16 lg:py-20">
        <div className="pointer-events-none absolute inset-0 dot-backdrop opacity-40" aria-hidden="true" />
        <div className="wave-container relative">
          <div className="overflow-hidden rounded-2xl border border-navy-800 bg-navy-950 px-6 py-12 text-center sm:px-12 lg:py-16">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.025em] text-white sm:text-[32px]">
                Ready to see how your workplace is used?
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-white/60">
                Sign in with your organisation account, or get started with a workspace
                of your own. Every figure in the dashboard comes from recorded activity —
                nothing is simulated.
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
                  href="/dashboard"
                  size="lg"
                  variant="ghost"
                  className="!border-white/20 !text-white hover:!bg-surface/10"
                >
                  Get started
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}