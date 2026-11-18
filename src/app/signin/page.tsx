import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { SignInForm } from "./SignInForm";
import { WaveMark, Icon } from "@/components/ui/Icon";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to the WAVE workplace activity dashboard.",
  robots: { index: false, follow: false },
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const session = await getSession();
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") ? params.next : "/dashboard";

  if (session) redirect(next);

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      {/* Form panel */}
      <div className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-[380px]">
          <Link href="/" className="mb-10 inline-flex items-center gap-2.5" aria-label="WAVE home">
            <WaveMark size={32} />
            <span className="flex flex-col leading-none">
              <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-navy-900">
                WAVE
              </span>
              <span className="mt-0.5 text-[9.5px] font-medium uppercase tracking-[0.1em] text-ink-500">
                Workplace Insight
              </span>
            </span>
          </Link>

          <h1 className="font-display text-[27px] font-semibold leading-tight tracking-[-0.025em] text-navy-900">
            Sign in to your workspace
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-500">
            Access is scoped by role. Administrator, Analyst and Viewer accounts each see
            a different surface.
          </p>

          {params.reason === "expired" && (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-800">
              Your session expired. Please sign in again.
            </div>
          )}

          <SignInForm next={next} />

          <div className="mt-8 border-t border-line pt-6">
            <p className="text-[11.5px] leading-relaxed text-ink-500">
              Account access is provisioned by an administrator. Sessions last eight hours
              and are stored in an HttpOnly cookie.
            </p>
          </div>

          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-navy-900"
          >
            <Icon name="arrow-right" size={13} className="rotate-180" />
            Back to website
          </Link>
        </div>
      </div>

      {/* Brand panel */}
      <div className="relative hidden overflow-hidden border-l border-line bg-navy-950 lg:block">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "52px 52px",
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-cyan-500/15 blur-[110px]"
          aria-hidden="true"
        />

        <div className="relative flex h-full flex-col justify-center px-14 xl:px-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-400">
            Workplace Activity Vision &amp; Evaluation
          </p>
          <h2 className="mt-5 max-w-md font-display text-[34px] font-semibold leading-[1.15] tracking-[-0.025em] text-white">
            Presence, activity and utilisation — measured, not estimated.
          </h2>
          <p className="mt-5 max-w-sm text-[13.5px] leading-relaxed text-white/55">
            Every figure in the dashboard is an aggregate over recorded activity
            intervals. Nothing is simulated.
          </p>

          <ul className="mt-10 space-y-4">
            {[
              { icon: "shield" as const, text: "Signed sessions · role-scoped queries" },
              { icon: "database" as const, text: "Direct reads from the event store" },
              { icon: "list" as const, text: "Audit trail on administrative actions" },
            ].map((item) => (
              <li key={item.text} className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-cyan-300 ring-1 ring-inset ring-white/10">
                  <Icon name={item.icon} size={15} />
                </span>
                <span className="text-[12.5px] text-white/70">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}