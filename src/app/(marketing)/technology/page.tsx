import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { ButtonLink } from "@/components/ui/Button";
import { Badge, PageHeader } from "@/components/ui/Surface";

export const metadata: Metadata = {
  title: "Platform",
  description:
    "The WAVE platform at a glance: what it does for the business, the capabilities included, and how access and data are handled.",
};

const CAPABILITIES = [
  {
    icon: "grid" as const,
    title: "Company dashboard",
    body: "Total employees, who is present, recorded active time and company averages on one screen.",
  },
  {
    icon: "users" as const,
    title: "Employee activity",
    body: "A clear directory with each person's recorded active time and activity history, filterable by department and date.",
  },
  {
    icon: "chart" as const,
    title: "Analytics",
    body: "Daily and weekly trends, activity distribution, department comparisons and peak activity hours.",
  },
  {
    icon: "report" as const,
    title: "Reports and exports",
    body: "Build a report by date, employee and department, then export it as CSV or PDF.",
  },
  {
    icon: "device" as const,
    title: "Workstation status",
    body: "See which workstations are online and reporting recently, so gaps in recorded activity are visible.",
  },
  {
    icon: "shield" as const,
    title: "Roles and access",
    body: "Administrator, Analyst, Department Manager and Employee roles, each with a clear, enforced boundary on what they can see.",
  },
];

const TRUST = [
  {
    icon: "lock" as const,
    title: "Privacy-minded by design",
    body: "WAVE records activity states and durations — not video, images or audio.",
  },
  {
    icon: "users" as const,
    title: "Role-based access",
    body: "Every view is checked against the signed-in user's role before any data is shown.",
  },
  {
    icon: "list" as const,
    title: "Accountability",
    body: "Administrative actions and report exports are recorded for later review.",
  },
  {
    icon: "database" as const,
    title: "Real, current data",
    body: "Dashboards are calculated from recorded activity, so figures never drift from what happened.",
  },
];

export default function PlatformPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" aria-hidden="true" />
        <div className="wave-container relative py-16 lg:py-20">
          <Badge tone="info" className="mb-5">Platform</Badge>
          <h1 className="max-w-3xl font-display text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-primary sm:text-[46px]">
            One platform for workplace activity insight
          </h1>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-700">
            WAVE brings presence, recorded active time, trends and reporting together in
            one secure workspace. Your teams get clear answers to practical questions,
            with access shaped by their role.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/signin" iconRight="arrow-right">
              Sign in
            </ButtonLink>
            <ButtonLink href="/how-it-works" variant="secondary">
              How it works
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="What's included"
            title="Everything a workplace team needs"
            description="A focused set of capabilities, each built around the questions organisations ask about their space and people."
          />
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((capability) => (
              <article key={capability.title} className="card card-hover group p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-cyan-300 transition-colors group-hover:bg-navy-800">
                  <Icon name={capability.icon} size={18} />
                </span>
                <h3 className="mt-4 text-[14px] font-semibold text-primary">{capability.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-500">{capability.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="border-y border-line bg-canvas py-16 lg:py-20">
        <div className="wave-container">
          <PageHeader
            eyebrow="Trust and data"
            title="Built to be trusted with workplace data"
            description="WAVE is designed around clarity: what is measured, who can see it, and how it is protected."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((item) => (
              <div key={item.title} className="card p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-tint text-secondary">
                  <Icon name={item.icon} size={17} />
                </span>
                <h3 className="mt-3.5 text-[13px] font-semibold text-primary">{item.title}</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-500">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20">
        <div className="wave-container">
          <div className="overflow-hidden rounded-2xl border border-line bg-navy-950 px-6 py-12 text-center sm:px-12 lg:py-16">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.025em] text-white sm:text-[32px]">
                See the platform with your own data
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-white/60">
                Sign in to explore the dashboard your role gives you access to — or get
                started with a workspace and see your workplace activity come to life.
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
                  Open the dashboard
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}