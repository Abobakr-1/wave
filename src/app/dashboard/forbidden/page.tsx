import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = {
  title: "Access denied",
  robots: { index: false, follow: false },
};

export default async function ForbiddenPage() {
  const user = await getSession();

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200">
          <Icon name="lock" size={24} />
        </span>
        <h1 className="mt-5 font-display text-[24px] font-semibold text-navy-900">
          This section is not available for your role
        </h1>
        <p className="mt-2.5 text-[13px] leading-relaxed text-ink-500">
          {user
            ? `You are signed in as ${ROLE_LABEL[user.role]}. This page requires a higher level of access.`
            : "You do not have permission to view this page."}
        </p>

        <div className="mt-6 rounded-xl border border-line bg-canvas p-4 text-left">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">
            What you can do
          </p>
          <ul className="mt-2 space-y-1.5">
            {[
              "Open the overview to see aggregate metrics",
              "Return to sections your role permits",
              "Ask an administrator to adjust your role",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2 text-[12px] text-ink-700">
                <Icon name="check" size={13} className="mt-0.5 shrink-0 text-cyan-600" strokeWidth={2.4} />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex justify-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
          >
            <Icon name="arrow-right" size={15} className="rotate-180" />
            Back to overview
          </Link>
          <Link
            href="/dashboard/settings"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-white px-4 text-sm font-medium text-navy-800 hover:border-navy-300"
          >
            View my access
          </Link>
        </div>
      </div>
    </div>
  );
}