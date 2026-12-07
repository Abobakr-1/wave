"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Switch } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { Icon } from "@/components/ui/Icon";
import type { AppSettings } from "@/lib/queries/users";

/** Organisation-level configuration. Administrator only. */
export function SystemSettings({ settings }: { settings: AppSettings }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({
    org_name: settings.org_name ?? "WAVE",
    org_timezone: settings.org_timezone ?? "Africa/Cairo",
    retention_days: settings.retention_days ?? "365",
    privacy_show_identity: settings.privacy_show_identity === "true",
    privacy_frame_capture: settings.privacy_frame_capture === "true",
  });
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.org_name.trim()) nextErrors.org_name = "Organisation name is required.";
    const days = Number(form.retention_days);
    if (!Number.isInteger(days) || days < 30 || days > 3650) {
      nextErrors.retention_days = "Between 30 and 3650 days.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          org_name: form.org_name.trim(),
          org_timezone: form.org_timezone,
          retention_days: String(days),
          privacy_show_identity: String(form.privacy_show_identity),
          privacy_frame_capture: String(form.privacy_frame_capture),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast.error("Save failed", json?.error?.message ?? "The settings could not be saved.");
        setPending(false);
        return;
      }
      toast.success("Settings saved", "Organisation configuration updated.");
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Organisation name"
          value={form.org_name}
          onChange={(e) => setForm({ ...form, org_name: e.target.value })}
          error={errors.org_name}
          disabled={pending}
        />
        <Select
          label="Reporting timezone"
          value={form.org_timezone}
          onChange={(e) => setForm({ ...form, org_timezone: e.target.value })}
          disabled={pending}
        >
          <option value="Africa/Cairo">Africa/Cairo (EET)</option>
          <option value="UTC">UTC</option>
          <option value="Europe/London">Europe/London</option>
          <option value="Europe/Berlin">Europe/Berlin</option>
          <option value="Asia/Dubai">Asia/Dubai</option>
        </Select>
      </div>

      <Input
        label="Data retention (days)"
        type="number"
        min={30}
        max={3650}
        value={form.retention_days}
        onChange={(e) => setForm({ ...form, retention_days: e.target.value })}
        error={errors.retention_days}
        hint="Policy target — enforcement is a scheduled task, not automatic"
        disabled={pending}
      />

      <div className="space-y-1 border-t border-line pt-4">
        <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-500">
          Privacy controls
        </p>
        <Switch
          checked={form.privacy_show_identity}
          onChange={(v) => setForm({ ...form, privacy_show_identity: v })}
          label="Show employee identities to Analyst role"
          description="When off, Analysts see records by internal ID only. Administrator access is unaffected."
          disabled={pending}
        />
        <Switch
          checked={form.privacy_frame_capture}
          onChange={(v) => setForm({ ...form, privacy_frame_capture: v })}
          label="Allow frame capture for diagnostics"
          description="Reserved for debugging. When off, the platform stores classifications only and never retains image frames."
          disabled={pending}
        />
        {form.privacy_frame_capture && (
          <p className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
            <Icon name="alert" size={13} className="mt-0.5 shrink-0" />
            Frame capture is a diagnostics capability. Enabling it changes the privacy
            posture of the deployment and should be documented in your employee notice.
          </p>
        )}
      </div>

      <div className="flex justify-end border-t border-line pt-4">
        <Button type="submit" size="sm" loading={pending}>
          Save settings
        </Button>
      </div>
    </form>
  );
}

/** Self-service profile update for the signed-in user. */
export function ProfileForm({
  current,
}: {
  current: { fullName: string; email: string | null; username: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [fullName, setFullName] = useState(current.fullName);
  const [email, setEmail] = useState(current.email ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (password) {
      if (password.length < 12) nextErrors.password = "Use at least 12 characters.";
      else if (password !== confirm) nextErrors.confirm = "Passwords do not match.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim() || null,
          ...(password ? { password } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast.error("Save failed", json?.error?.message ?? "Your profile could not be saved.");
        setPending(false);
        return;
      }
      toast.success(
        "Profile updated",
        password ? "Your password was changed. It applies at next sign-in." : "Your details were saved.",
      );
      setPassword("");
      setConfirm("");
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save}>
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <Input
          label="Username"
          value={current.username}
          disabled
          hint="Cannot be changed"
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={errors.fullName}
            disabled={pending}
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={pending}
          />
        </div>

        <div className="border-t border-line pt-5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-500">
            Change password
          </p>
          <p className="mb-3.5 mt-1 text-[11.5px] leading-relaxed text-ink-500">
            Leave both fields blank to keep your current password.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              label="New password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              autoComplete="new-password"
              disabled={pending}
              placeholder="At least 12 characters"
            />
            <Input
              label="Confirm password"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={errors.confirm}
              autoComplete="new-password"
              disabled={pending}
            />
          </div>
        </div>
      </div>
      <div className="flex justify-end border-t border-line bg-canvas px-5 py-3.5 sm:px-6">
        <Button type="submit" size="sm" loading={pending}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
