"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/components/ui/cn";
import { ROLE_LABEL, type Permission, type Role } from "@/lib/roles";
import { initials } from "@/lib/format";

type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  permission: Permission;
  description: string;
};

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: "grid", permission: "overview:read", description: "Headline metrics" },
  { href: "/dashboard/employees", label: "Employees", icon: "users", permission: "employees:read", description: "Directory and profiles" },
  { href: "/dashboard/monitoring", label: "Activity monitoring", icon: "activity", permission: "monitoring:read", description: "Event timeline" },
  { href: "/dashboard/analytics", label: "Analytics", icon: "chart", permission: "analytics:read", description: "Trends and distribution" },
  { href: "/dashboard/reports", label: "Reports", icon: "report", permission: "reports:read", description: "Exports and downloads" },
  { href: "/dashboard/devices", label: "Devices", icon: "device", permission: "devices:read", description: "Cameras and sensors" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings", permission: "settings:read", description: "Profile and configuration" },
  { href: "/dashboard/audit", label: "Audit log", icon: "list", permission: "audit:read", description: "Recorded actions" },
];

export function Sidebar({
  user,
  permissions,
}: {
  user: { username: string; fullName: string; role: Role };
  permissions: Permission[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => setMobileOpen(false), [pathname]);

  const visible = NAV.filter((item) => permissions.includes(item.permission));

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/signin");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  const nav = (
    <nav aria-label="Dashboard" className="flex h-full flex-col">
      <div className="flex h-[var(--header-h)] shrink-0 items-center gap-2.5 border-b border-white/10 px-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="WAVE home">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-400/15 text-cyan-300 ring-1 ring-inset ring-cyan-400/25">
            <Icon name="wave" size={17} strokeWidth={2.2} />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-[14px] font-semibold text-white">WAVE</span>
            <span className="mt-0.5 text-[8.5px] font-medium uppercase tracking-[0.1em] text-white/40">
              Workplace Insight
            </span>
          </span>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-4 scroll-thin">
        <p className="px-2 pb-2 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/35">
          Workspace
        </p>
        <ul className="space-y-0.5">
          {visible.map((item) => {
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors",
                    active
                      ? "bg-white/[0.09] text-white"
                      : "text-white/60 hover:bg-white/[0.05] hover:text-white/90",
                  )}
                >
                  <Icon
                    name={item.icon}
                    size={16}
                    className={active ? "text-cyan-300" : "text-white/40 group-hover:text-white/70"}
                  />
                  <span className="truncate">{item.label}</span>
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-400" />}
                </Link>
              </li>
            );
          })}
        </ul>

        {visible.length < NAV.length && (
          <p className="mt-4 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[10.5px] leading-relaxed text-white/40">
            {NAV.length - visible.length} section{NAV.length - visible.length === 1 ? " is" : "s are"} hidden
            for the {ROLE_LABEL[user.role]} role.
          </p>
        )}
      </div>

      <div className="shrink-0 border-t border-white/10 p-2.5">
        <div className="rounded-lg bg-white/[0.05] p-2.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cyan-400/15 text-[11px] font-semibold text-cyan-200 ring-1 ring-inset ring-cyan-400/25">
              {initials(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium text-white">{user.fullName}</p>
              <p className="truncate text-[10px] text-white/40">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-white/10 py-1.5 text-[11px] font-medium text-white/60 transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
          >
            <Icon name="logout" size={12} />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] bg-navy-950 lg:block">
        {nav}
      </aside>

      {/* Mobile trigger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
        className="fixed bottom-5 left-5 z-30 grid h-11 w-11 place-items-center rounded-full bg-navy-950 text-white shadow-[var(--shadow-float)] lg:hidden"
      >
        <Icon name="menu" size={18} />
      </button>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            role="presentation"
          />
          <div className="animate-fade absolute inset-y-0 left-0 w-[var(--sidebar-w)] bg-navy-950">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
            >
              <Icon name="close" size={16} />
            </button>
            {nav}
          </div>
        </div>
      )}
    </>
  );
}