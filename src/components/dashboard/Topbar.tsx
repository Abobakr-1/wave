"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/components/ui/cn";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { initials } from "@/lib/format";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/me": "My dashboard",
  "/dashboard/me/history": "My activity",
  "/dashboard/me/reports": "My reports",
  "/dashboard/department": "Department overview",
  "/dashboard/department/employees": "My team",
  "/dashboard/department/activity": "Department activity",
  "/dashboard/department/reports": "Department reports",
  "/dashboard/employees": "Employees",
  "/dashboard/monitoring": "Activity monitoring",
  "/dashboard/analytics": "Analytics",
  "/dashboard/reports": "Reports",
  "/dashboard/devices": "Devices",
  "/dashboard/settings": "Settings",
  "/dashboard/audit": "Audit log",
};

export function Topbar({
  user,
}: {
  user: { username: string; fullName: string; role: Role };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const title =
    TITLES[pathname] ??
    (pathname.startsWith("/dashboard/employees/") ? "Employee profile" : "Dashboard");

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/signin");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="sticky top-0 z-20 flex h-[var(--header-h)] items-center justify-between gap-4 border-b border-line bg-surface/85 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/dashboard"
          className="hidden items-center gap-1.5 text-[12px] font-medium text-ink-500 hover:text-primary sm:flex"
        >
          Workspace
          <Icon name="chevron-right" size={12} />
        </Link>
        <h1 className="truncate text-[14px] font-semibold text-primary">{title}</h1>
      </div>

      <div className="flex items-center gap-2">
        <span className="hidden rounded-full bg-tint px-2.5 py-1 text-[10.5px] font-medium text-secondary ring-1 ring-inset ring-line sm:inline-flex">
          {ROLE_LABEL[user.role]}
        </span>

        <ThemeToggle label="Toggle light or dark theme" />

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 transition-colors hover:border-ink-300"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-navy-900 text-[10.5px] font-semibold text-white">
              {initials(user.fullName)}
            </span>
            <span className="hidden max-w-[110px] truncate text-[12px] font-medium text-primary sm:block">
              {user.fullName}
            </span>
            <Icon name="chevron-down" size={13} className="text-ink-500" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setMenuOpen(false)}
                role="presentation"
              />
              <div
                role="menu"
                className="animate-fade absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow-float)]"
              >
                <div className="border-b border-line px-3.5 py-3">
                  <p className="truncate text-[12.5px] font-semibold text-primary">
                    {user.fullName}
                  </p>
                  <p className="truncate text-[11px] text-ink-500">@{user.username}</p>
                  <span className="mt-1.5 inline-flex rounded-full bg-tint px-2 py-0.5 text-[10px] font-medium text-secondary ring-1 ring-inset ring-line">
                    {ROLE_LABEL[user.role]}
                  </span>
                </div>
                <div className="p-1">
                  <Link
                    href="/dashboard/settings"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-ink-700 hover:bg-canvas"
                  >
                    <Icon name="user" size={14} className="text-ink-500" />
                    Profile &amp; settings
                  </Link>
                  <Link
                    href="/"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-ink-700 hover:bg-canvas"
                  >
                    <Icon name="arrow-right" size={14} className="text-ink-500" />
                    Public website
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={signOut}
                    disabled={busy}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-red-600 hover:bg-red-50",
                      busy && "opacity-50",
                    )}
                  >
                    <Icon name="logout" size={14} />
                    {busy ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
