"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Modal, Select } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { ROLE_DESCRIPTION, ROLE_LABEL, ROLES, type Role } from "@/lib/roles";
import type { ManagedUser } from "@/lib/queries/users";

type Option = { value: string; label: string };

type FormState = {
  username: string;
  fullName: string;
  email: string;
  role: Role;
  employeeId: string;
  password: string;
};

const EMPTY: FormState = {
  username: "",
  fullName: "",
  email: "",
  role: "viewer",
  employeeId: "",
  password: "",
};

/** Generate a strong password client-side so it is never derived server-side. */
function suggestPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const specials = "!@#$%^&*-_=+";
  const bytes = new Uint32Array(20);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 16; i++) out += alphabet[bytes[i] % alphabet.length];
  out += specials[bytes[16] % specials.length];
  out += specials[bytes[17] % specials.length];
  out += String(bytes[18] % 10);
  out += String(bytes[19] % 10);
  return out;
}

export function UserManager({
  users,
  employees,
  currentUserId,
}: {
  users: ManagedUser[];
  employees: Option[];
  currentUserId: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, password: suggestPassword() });
    setErrors({});
    setShowPassword(true);
    setOpen(true);
  }

  function openEdit(user: ManagedUser) {
    setEditing(user);
    setForm({
      username: user.username,
      fullName: user.fullName,
      email: user.email ?? "",
      role: (ROLES as readonly string[]).includes(user.role) ? (user.role as Role) : "viewer",
      employeeId: user.employeeId ? String(user.employeeId) : "",
      password: "",
    });
    setErrors({});
    setShowPassword(false);
    setOpen(true);
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!editing && !/^[A-Za-z0-9._-]{3,100}$/.test(form.username)) {
      nextErrors.username = "Use 3–100 letters, digits, dot, dash or underscore.";
    }
    if (!form.fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!editing && form.password.length < 12) {
      nextErrors.password = "Use at least 12 characters.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      const res = await fetch(
        editing ? `/api/users/${editing.userId}` : "/api/users",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(editing ? {} : { username: form.username.trim(), password: form.password }),
            fullName: form.fullName.trim(),
            email: form.email.trim() || null,
            role: form.role,
            employeeId: form.employeeId ? Number(form.employeeId) : null,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        const message = json?.error?.message ?? "The user could not be saved.";
        setErrors({ fullName: message });
        toast.error("Save failed", message);
        setPending(false);
        return;
      }
      toast.success(editing ? "User updated" : "User created");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond.");
      setPending(false);
    }
  }

  async function toggleActive(user: ManagedUser) {
    if (user.userId === currentUserId) {
      toast.error("Not permitted", "You cannot deactivate your own account.");
      return;
    }
    const res = await fetch(`/api/users/${user.userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      toast.error("Update failed", json?.error?.message ?? "Could not change status.");
      return;
    }
    toast.success(user.isActive ? "User deactivated" : "User reactivated");
    router.refresh();
  }

  async function resetPassword(user: ManagedUser) {
    const password = suggestPassword();
    const res = await fetch(`/api/users/${user.userId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      toast.error("Reset failed", json?.error?.message ?? "Could not reset the password.");
      return;
    }
    try {
      await navigator.clipboard.writeText(password);
      toast.success("Password reset", "The new password was copied to your clipboard.");
    } catch {
      toast.info("Password reset", `New password: ${password} (copy it now)`);
    }
    router.refresh();
  }

  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <div>
          <h2 className="text-[13.5px] font-semibold text-navy-900">User accounts</h2>
          <p className="mt-0.5 text-[11px] text-ink-500">
            {users.length} account{users.length === 1 ? "" : "s"} · role determines dashboard access
          </p>
        </div>
        <Button size="sm" icon="plus" onClick={openCreate}>
          Add user
        </Button>
      </div>

      <div className="overflow-x-auto scroll-thin">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-line bg-canvas">
              <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">User</th>
              <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Role</th>
              <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Employee link</th>
              <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Last sign-in</th>
              <th scope="col" className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">Status</th>
              <th scope="col" className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((user) => (
              <tr key={user.userId} className="hover:bg-canvas/60">
                <td className="px-4 py-3">
                  <p className="text-[12.5px] font-semibold text-navy-900">
                    {user.fullName}
                    {user.userId === currentUserId && (
                      <span className="ml-1.5 rounded bg-cyan-50 px-1.5 py-0.5 text-[9px] font-medium text-cyan-800">
                        you
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-ink-500">
                    @{user.username}
                    {user.email ? ` · ${user.email}` : ""}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex rounded-full bg-navy-50 px-2 py-0.5 text-[10.5px] font-medium text-navy-700 ring-1 ring-inset ring-navy-200">
                    {ROLE_LABEL[user.role as Role] ?? user.role}
                  </span>
                </td>
                <td className="px-4 py-3 text-[11.5px] text-ink-700">
                  {user.employeeName ?? <span className="text-slate-400">Not linked</span>}
                </td>
                <td className="px-4 py-3 text-[11px] text-ink-500">
                  {user.lastLoginAt
                    ? new Date(user.lastLoginAt).toISOString().replace("T", " ").slice(0, 16)
                    : "never"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${
                      user.isActive
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-slate-200"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${user.isActive ? "bg-emerald-500" : "bg-slate-400"}`} />
                    {user.isActive ? "active" : "inactive"}
                  </span>
                  {user.lockedUntil && new Date(user.lockedUntil) > new Date() && (
                    <span className="ml-1 text-[9.5px] text-amber-700">locked</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => resetPassword(user)}
                      title="Reset password"
                      aria-label={`Reset password for ${user.username}`}
                      className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-navy-50 hover:text-navy-900"
                    >
                      <Icon name="lock" size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(user)}
                      title={user.isActive ? "Deactivate" : "Reactivate"}
                      aria-label={`${user.isActive ? "Deactivate" : "Reactivate"} ${user.username}`}
                      className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-navy-50 hover:text-navy-900"
                    >
                      <Icon name={user.isActive ? "close" : "check"} size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(user)}
                      title="Edit user"
                      aria-label={`Edit ${user.username}`}
                      className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-navy-50 hover:text-navy-900"
                    >
                      <Icon name="edit" size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit user" : "Add user"}
        description={
          editing
            ? "Changes apply immediately. The user's session is validated on every request."
            : "New accounts must change their password at first sign-in."
        }
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" size="sm" loading={pending}>
              {editing ? "Save changes" : "Create user"}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={submit} className="space-y-3.5" noValidate>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input
              label="Username"
              required
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
              error={errors.username}
              disabled={Boolean(editing) || pending}
              placeholder="j.smith"
            />
            <Input
              label="Full name"
              required
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              error={errors.fullName}
              disabled={pending}
            />
          </div>

          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            error={errors.email}
            disabled={pending}
            placeholder="name@company.com"
          />

          <Select
            label="Role"
            value={form.role}
            onChange={(e) => set("role", e.target.value as Role)}
            disabled={pending}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]}</option>
            ))}
          </Select>
          <p className="rounded-lg bg-canvas px-3 py-2 text-[11px] leading-relaxed text-ink-500">
            {ROLE_DESCRIPTION[form.role]}
          </p>

          <Select
            label="Linked employee"
            value={form.employeeId}
            onChange={(e) => set("employeeId", e.target.value)}
            disabled={pending}
          >
            <option value="">Not linked</option>
            {employees.map((e) => (
              <option key={e.value} value={e.value}>{e.label}</option>
            ))}
          </Select>

          {!editing && (
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor="user-password" className="text-[12.5px] font-medium text-ink-700">
                  Initial password <span className="text-red-600">*</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => set("password", suggestPassword())}
                    className="text-[11px] font-medium text-cyan-700 hover:text-cyan-800"
                  >
                    Generate
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[11px] font-medium text-ink-500 hover:text-navy-900"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  id="user-password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  disabled={pending}
                  autoComplete="new-password"
                  aria-describedby={errors.password ? "user-password-error" : undefined}
                  className="h-10 w-full rounded-[10px] border border-line bg-white px-3 font-mono text-[12.5px] text-navy-900 hover:border-navy-300 focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-600/10"
                />
              </div>
              {errors.password && (
                <p id="user-password-error" className="mt-1.5 text-[11.5px] text-red-600">
                  {errors.password}
                </p>
              )}
              <p className="mt-1 text-[10.5px] text-ink-500">
                Share this once, securely. It is stored only as a bcrypt hash.
              </p>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}