"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, WaveMark } from "@/components/ui/Icon";
import { buttonClass } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/technology", label: "Technology" },
];

export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-200",
        scrolled
          ? "border-line bg-white/85 shadow-[0_1px_2px_rgb(15_23_42/0.04)] backdrop-blur-xl"
          : "border-transparent bg-canvas/60 backdrop-blur-sm",
      )}
    >
      <div className="wave-container flex h-[var(--header-h)] items-center justify-between gap-4">
        <Link href="/" className="group flex items-center gap-2.5" aria-label="WAVE home">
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

        <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
          {LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
                  active
                    ? "text-navy-900"
                    : "text-ink-500 hover:text-navy-900",
                )}
              >
                {link.label}
                {active && (
                  <span className="absolute inset-x-3 -bottom-[13px] h-[2px] rounded-full bg-cyan-500" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link href="/signin" className={buttonClass("ghost", "sm")}>
            Sign in
          </Link>
          <Link href="/dashboard" className={buttonClass("primary", "sm")}>
            Open dashboard
            <Icon name="arrow-right" size={15} />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-white text-navy-800 md:hidden"
        >
          <Icon name={open ? "close" : "menu"} size={18} />
        </button>
      </div>

      {open && (
        <div id="mobile-nav" className="animate-fade border-t border-line bg-white md:hidden">
          <nav aria-label="Mobile" className="wave-container flex flex-col py-3">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-sm font-medium",
                  pathname === link.href ? "bg-navy-50 text-navy-900" : "text-ink-700",
                )}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-3 flex gap-2 border-t border-line pt-3">
              <Link href="/signin" className={buttonClass("secondary", "md", "flex-1")}>
                Sign in
              </Link>
              <Link href="/dashboard" className={buttonClass("primary", "md", "flex-1")}>
                Dashboard
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}