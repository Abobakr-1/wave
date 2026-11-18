import type { Metadata } from "next";
import { requireUser } from "@/lib/guard";
import { permissionsFor } from "@/lib/roles";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar } from "@/components/dashboard/Topbar";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser("/dashboard");
  const permissions = permissionsFor(user.role);

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar
        user={{ username: user.username, fullName: user.fullName, role: user.role }}
        permissions={permissions}
      />
      <div className="lg:pl-[var(--sidebar-w)]">
        <Topbar
          user={{ username: user.username, fullName: user.fullName, role: user.role }}
          lastSync={new Date().toISOString()}
        />
        <main id="main" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}