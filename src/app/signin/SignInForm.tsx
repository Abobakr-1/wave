"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const nextFieldErrors: { username?: string; password?: string } = {};
    if (!username.trim()) nextFieldErrors.username = "Enter your username.";
    if (!password) nextFieldErrors.password = "Enter your password.";
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setPending(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const payload = await res.json();

      if (!res.ok || !payload.ok) {
        const message =
          payload?.error?.message ?? "Sign-in failed. Please check your details.";
        setError(message);
        toast.error("Unable to sign in", message);
        setPending(false);
        return;
      }

      toast.success("Signed in", "Loading your dashboard.");
      // The server tells us the role-appropriate landing page; an explicit
      // ?next= target still wins when the user was sent here from a page.
      const target = next && next !== "/dashboard" ? next : payload?.data?.redirect ?? next;
      router.replace(target);
      router.refresh();
    } catch {
      const message = "Network error. Check that the server is reachable.";
      setError(message);
      toast.error("Connection failed", message);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5"
        >
          <Icon name="alert" size={15} className="mt-0.5 shrink-0 text-red-600" />
          <p className="text-[12.5px] leading-relaxed text-red-800">{error}</p>
        </div>
      )}

      <Input
        label="Username"
        name="username"
        autoComplete="username"
        autoFocus
        required
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        error={fieldErrors.username}
        placeholder="your.username"
        disabled={pending}
        leadingIcon={<Icon name="user" size={15} />}
      />

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="password" className="text-[12.5px] font-medium text-ink-700">
            Password
          </label>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="text-[11px] font-medium text-ink-500 hover:text-primary"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <Icon name="lock" size={15} />
          </span>
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={pending}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={fieldErrors.password ? "password-error" : undefined}
            placeholder="••••••••••••"
            className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm text-primary placeholder:text-ink-400 transition-colors hover:border-ink-300 focus:border-cyan-600 focus:outline-none focus:ring-4 focus:ring-cyan-600/10 disabled:bg-canvas"
          />
        </div>
        {fieldErrors.password && (
          <p id="password-error" className="mt-1.5 text-[11.5px] text-red-600">
            {fieldErrors.password}
          </p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={pending}
        iconRight={pending ? undefined : "arrow-right"}
      >
        {pending ? "Verifying…" : "Sign in"}
      </Button>
    </form>
  );
}