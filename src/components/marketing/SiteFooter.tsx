import Link from "next/link";
import { WaveMark, Icon } from "@/components/ui/Icon";

const PRODUCT = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/technology", label: "Technology" },
];

const COMPANY = [
  { href: "/about", label: "About WAVE" },
  { href: "/about#objectives", label: "Objectives" },
  { href: "/about#roadmap", label: "Roadmap" },
];

const TRUST = [
  { href: "/about#privacy", label: "Privacy approach" },
  { href: "/about#security", label: "Security model" },
  { href: "/technology#architecture", label: "Architecture" },
];

export function SiteFooter() {
  const year = new Date().getUTCFullYear();
  return (
    <footer className="border-t border-line bg-white">
      <div className="wave-container py-12 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="flex items-center gap-2.5" aria-label="WAVE home">
              <WaveMark size={32} />
              <span className="font-display text-[15px] font-semibold text-navy-900">WAVE</span>
            </Link>
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-ink-500">
              Workplace Activity Vision &amp; Evaluation. Camera and sensor signals
              turned into clear, privacy-conscious operational insight.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-navy-700 ring-1 ring-inset ring-navy-100">
                <Icon name="shield" size={12} />
                Role-based access
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-navy-700 ring-1 ring-inset ring-navy-100">
                <Icon name="database" size={12} />
                Centralised records
              </span>
            </div>
          </div>

          <FooterColumn title="Product" links={PRODUCT} />
          <FooterColumn title="Company" links={COMPANY} />
          <FooterColumn title="Trust" links={TRUST} />
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 text-[12px] text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} WAVE. Workplace Activity Vision &amp; Evaluation.</p>
          <p className="text-[11.5px]">
            Activity classifications are informational signals, not performance judgements.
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
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-900">
        {title}
      </p>
      <ul className="mt-3.5 space-y-2.5">
        {links.map((link) => (
          <li key={`${title}-${link.label}`}>
            <Link
              href={link.href}
              className="text-[13px] text-ink-500 transition-colors hover:text-navy-900"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}