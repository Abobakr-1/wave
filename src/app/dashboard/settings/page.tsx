import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { can, ROLE_DESCRIPTION, ROLE_LABEL, permissionsFor, type Role } from "@/lib/roles";
import { listUsers, getSettings } from "@/lib/queries/users";
import { listEmployees } from "@/lib/queries/employees";
import { queryOne, type RowDataPacket } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { PageHeader, Card, CardHeader, Badge } from "@/components/ui/Surface";
import { Icon } from "@/components/ui/Icon";
import { UserManager } from "@/components/dashboard/UserManager";
import { SystemSettings, ProfileForm } from "@/components/dashboard/SettingsForms";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePermission("settings:read", "/dashboard/settings");
  const session = await getSession();

  const canManageUsers = can(user.role, "users:manage");
  const canWriteSettings = can(user.role, "settings:write");

  const [profile, users, settings, employees] = await Promise.all([
    queryOne<RowDataPacket & { full_name: string | null; email: string | null }>(
      `SELECT full_name, email FROM user_account WHERE user_ID = ?`,
      [user.userId],
    ),
    canManageUsers ? listUsers() : Promise.resolve([]),
    getSettings(),
    canManageUsers
      ? listEmployees({ from: "1970-01-01", to: "2100-01-01", preset: "custom" }, {})
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Your profile, account management, access permissions and organisation configuration."
        actions={
          <Badge tone="navy" dot>
            {ROLE_LABEL[user.role]}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader
            icon="user"
            title="Your profile"
            description={`Signed in as @${user.username}${session ? "" : " · session unverified"}`}
            action={
              profile?.email ? (
                <span className="text-[10.5px] text-ink-500">{profile.email}</span>
              ) : undefined
            }
          />
          <ProfileForm
            current={{
              fullName: profile?.full_name ?? user.fullName,
              email: profile?.email ?? null,
              username: user.username,
            }}
          />
        </Card>

        <Card>
          <CardHeader
            icon="shield"
            title="Your access"
            description="Permissions granted by your assigned role"
          />
          <div className="p-5">
            <div className="rounded-lg bg-canvas p-3">
              <p className="text-[12px] font-semibold text-navy-900">{ROLE_LABEL[user.role]}</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">
                {ROLE_DESCRIPTION[user.role]}
              </p>
            </div>
            <p className="mt-4 mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-500">
              Effective permissions
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {permissionsFor(user.role).map((permission) => (
                <li
                  key={permission}
                  className="rounded-md bg-navy-50 px-2 py-1 font-mono text-[10px] text-navy-700 ring-1 ring-inset ring-navy-100"
                >
                  {permission}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      {/* Role matrix reference */}
      <Card>
        <CardHeader
          icon="lock"
          title="Role permission matrix"
          description="Every dashboard route and API handler enforces this matrix server-side"
        />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                  Capability
                </th>
                {(["admin", "analyst", "viewer"] as Role[]).map((role) => (
                  <th
                    key={role}
                    scope="col"
                    className="px-4 py-2.5 text-center text-[10.5px] font-semibold uppercase tracking-wide text-ink-500"
                  >
                    {ROLE_LABEL[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[
                { label: "View overview and analytics", perms: ["overview:read"] },
                { label: "View employee details", perms: ["employees:read"] },
                { label: "View employee identities", perms: ["identity:read"] },
                { label: "View activity timeline", perms: ["monitoring:read"] },
                { label: "Create and edit employees", perms: ["employees:write"] },
                { label: "Generate and export reports", perms: ["reports:export"] },
                { label: "Manage devices", perms: ["devices:write"] },
                { label: "Manage users and settings", perms: ["users:manage"] },
                { label: "Read the audit log", perms: ["audit:read"] },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-canvas/60">
                  <td className="px-4 py-2.5 text-[12px] text-ink-700">{row.label}</td>
                  {(["admin", "analyst", "viewer"] as Role[]).map((role) => {
                    const allowed = row.perms.every((p) =>
                      permissionsFor(role).includes(p as never),
                    );
                    return (
                      <td key={role} className="px-4 py-2.5 text-center">
                        {allowed ? (
                          <Icon
                            name="check"
                            size={14}
                            className="mx-auto text-emerald-600"
                            strokeWidth={2.4}
                          />
                        ) : (
                          <Icon name="close" size={13} className="mx-auto text-slate-300" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* User management */}
      {canManageUsers ? (
        <Card className="overflow-hidden">
          <UserManager
            users={users}
            currentUserId={user.userId}
            employees={employees.map((e) => ({
              value: String(e.employeeId),
              label: e.fullName,
            }))}
          />
        </Card>
      ) : (
        <Card>
          <CardHeader icon="users" title="User management" description="Administrator access required" />
          <div className="flex items-start gap-3 p-5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
              <Icon name="lock" size={16} />
            </span>
            <p className="text-[12px] leading-relaxed text-ink-500">
              Your role can view settings but cannot manage accounts. Contact an
              administrator if you need a role change or a password reset.
            </p>
          </div>
        </Card>
      )}

      {/* System configuration */}
      <Card>
        <CardHeader
          icon="settings"
          title="Organisation configuration"
          description={
            canWriteSettings
              ? "Applies to the whole deployment"
              : "Read-only — Administrator access is required to change these values"
          }
        />
        {canWriteSettings ? (
          <SystemSettings settings={settings} />
        ) : (
          <dl className="divide-y divide-line">
            {Object.entries(settings).map(([key, value]) => (
              <div key={key} className="flex items-baseline justify-between gap-3 px-5 py-2.5">
                <dt className="font-mono text-[11px] text-ink-500">{key}</dt>
                <dd className="text-right text-[11.5px] font-medium text-navy-900">
                  {value || "—"}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Card>

      {/* Account meta */}
      <Card>
        <CardHeader icon="info" title="Session information" description="Current authentication state" />
        <dl className="divide-y divide-line">
          {[
            ["Username", user.username],
            ["Role", ROLE_LABEL[user.role]],
            ["Linked employee", user.empId ? `#${user.empId}` : "Not linked"],
            ["Session type", "Signed JWT in HttpOnly cookie"],
            ["Session lifetime", "8 hours"],
            ["Page rendered", formatDateTime(new Date())],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 px-5 py-2.5">
              <dt className="text-[11.5px] text-ink-500">{label}</dt>
              <dd className="text-right text-[11.5px] font-medium text-navy-900">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}