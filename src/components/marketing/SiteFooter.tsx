import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";

const PRODUCT = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/how-it-works", label: "How it works" },
];

const COMPANY = [
  { href: "/about", label: "About WAVE" },
  { href: "/about#privacy", label: "Privacy approach" },
  { href: "/about#security", label: "Security" },
];

const GET_STARTED = [
  { href: "/signin", label: "Sign in" },
  { href: "/dashboard", label: "Open your workspace" },
  { href: "/#contact", label: "Talk to us" },
];

export function SiteFooter() {
  const year = new Date().getUTCFullYear();
  return (
    <footer className="border-t border-line bg-surface">
      <div className="wave-container py-12 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Logo height={30} />
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-ink-500">
              WAVE gives organisations a clear, evidence-based view of workplace
              activity — presence, recorded active time and the trends that matter.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-tint px-2.5 py-1 text-[11px] font-medium text-secondary ring-1 ring-inset ring-line">
                <Icon name="shield" size={12} />
                Role-based access
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-tint px-2.5 py-1 text-[11px] font-medium text-secondary ring-1 ring-inset ring-line">
                <Icon name="lock" size={12} />
                Privacy-minded
              </span>
            </div>
          </div>

          <FooterColumn title="Product" links={PRODUCT} />
          <FooterColumn title="Company" links={COMPANY} />
          <FooterColumn title="Get started" links={GET_STARTED} />
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 text-[12px] text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} WAVE. Workplace activity insight.</p>
          <p className="text-[11.5px]">
            Activity classifications are informational observations, not performance judgements.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: Array<{ href: string; label: string }>;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
        {title}
      </p>
      <ul className="mt-3.5 space-y-2.5">
        {links.map((link) => (
          <li key={`${title}-${link.label}`}>
            <Link
              href={link.href}
              className="text-[13px] text-ink-500 transition-colors hover:text-primary"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
