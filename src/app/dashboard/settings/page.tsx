import type { Metadata } from "next";
import { requirePermission } from "@/lib/guard";
import { ROLE_LABEL } from "@/lib/roles";
import { queryOne, type RowDataPacket } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { PageHeader, Card, CardHeader, Badge } from "@/components/ui/Surface";
import { ProfileForm } from "@/components/dashboard/SettingsForms";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePermission("settings:read", "/dashboard/settings");
  const session = await getSession();

  const profile = await queryOne<RowDataPacket & { full_name: string | null; email: string | null }>(
    `SELECT full_name, email FROM user_account WHERE user_ID = ?`,
    [user.userId],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Your profile — the name, contact address and password tied to this account."
      />

      <Card className="overflow-hidden">
        <CardHeader
          icon="user"
          title="Profile"
          description={`Signed in as @${user.username}${session ? "" : " · session unverified"}`}
          action={
            <Badge tone="navy" dot>
              {ROLE_LABEL[user.role]}
            </Badge>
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
    </div>
  );
}
