"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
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

/**
 * Navigation is grouped so a long sidebar can be scanned by task rather than
 * read top to bottom. Sections with nothing visible for the current role are
 * dropped entirely, so no role ever sees an empty heading.
 */
const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "My workspace",
    items: [
      { href: "/dashboard/me", label: "My dashboard", icon: "grid", permission: "self:read", description: "Your own activity" },
      { href: "/dashboard/me/history", label: "My activity", icon: "activity", permission: "self:read", description: "Your activity history" },
      { href: "/dashboard/me/reports", label: "My reports", icon: "report", permission: "self:read", description: "Your summary report" },
      { href: "/dashboard/department", label: "Department overview", icon: "grid", permission: "department:read", description: "Your team's activity" },
      { href: "/dashboard/department/employees", label: "My team", icon: "users", permission: "department:read", description: "Department employees" },
      { href: "/dashboard/department/activity", label: "Department activity", icon: "activity", permission: "department:read", description: "Team activity timeline" },
      { href: "/dashboard/department/reports", label: "Department reports", icon: "report", permission: "department:read", description: "Team reports" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: "grid", permission: "overview:read", description: "Headline metrics" },
      { href: "/dashboard/employees", label: "Employees", icon: "users", permission: "employees:read", description: "Directory and profiles" },
      { href: "/dashboard/monitoring", label: "Activity monitoring", icon: "activity", permission: "monitoring:read", description: "Event timeline" },
    ],
  },
  {
    title: "Analysis",
    items: [
      { href: "/dashboard/analytics", label: "Analytics", icon: "chart", permission: "analytics:read", description: "Trends and distribution" },
      { href: "/dashboard/analysis", label: "Data analysis", icon: "database", permission: "analytics:read", description: "Dataset profile and breakdowns" },
      { href: "/dashboard/reports", label: "Reports", icon: "report", permission: "reports:read", description: "Exports and downloads" },
    ],
  },
  {
    title: "Configuration",
    items: [
      { href: "/dashboard/devices", label: "Devices", icon: "device", permission: "devices:read", description: "Workstations" },
      { href: "/dashboard/settings", label: "Settings", icon: "settings", permission: "settings:read", description: "Profile and configuration" },
      { href: "/dashboard/audit", label: "Audit log", icon: "list", permission: "audit:read", description: "Recorded actions" },
    ],
  },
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
      <div className="flex h-[var(--header-h)] shrink-0 items-center gap-2.5 border-b border-line px-4">
        <Logo href="/" height={28} tagline="Workplace Insight" />
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-4 scroll-thin">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => permissions.includes(item.permission));
          if (items.length === 0) return null;
          return (
            <div key={group.title} className="mb-3 last:mb-0">
              <p className="px-2 pb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-500">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={item.description}
                        className={cn(
                          "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors",
                          active
                            ? "bg-tint-strong text-primary"
                            : "text-ink-700 hover:bg-tint hover:text-primary",
                        )}
                      >
                        <Icon
                          name={item.icon}
                          size={16}
                          className={active ? "text-cyan-600" : "text-ink-500 group-hover:text-primary"}
                        />
                        <span className="truncate">{item.label}</span>
                        {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-500" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="shrink-0 border-t border-line p-2.5">
        <div className="rounded-lg bg-tint p-2.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy-900 text-[11px] font-semibold text-cyan-300 ring-1 ring-inset ring-cyan-500/25">
              {initials(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium text-primary">{user.fullName}</p>
              <p className="truncate text-[10px] text-ink-500">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-line py-1.5 text-[11px] font-medium text-ink-500 transition-colors hover:border-ink-300 hover:bg-surface hover:text-primary disabled:opacity-50"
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
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] border-r border-line bg-rail lg:block">
        {nav}
      </aside>

      {/* Mobile trigger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
        className="fixed bottom-5 left-5 z-30 grid h-11 w-11 place-items-center rounded-full bg-navy-900 text-white shadow-[var(--shadow-float)] lg:hidden"
      >
        <Icon name="menu" size={18} />
      </button>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-navy-950/45 backdrop-blur-sm dark:bg-black/60"
            onClick={() => setMobileOpen(false)}
            role="presentation"
          />
          <div className="animate-fade absolute inset-y-0 left-0 w-[var(--sidebar-w)] border-r border-line bg-rail">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-tint hover:text-primary"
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
