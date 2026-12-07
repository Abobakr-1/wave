/** Presentation helpers. Pure functions, safe on both server and client. */

/**
 * Display timezone. The database stores DATETIME in the server's local
 * timezone (as written by the Python pipeline and MySQL NOW()), so instants are
 * read back in that zone and rendered here in the organisation's zone.
 */
/**
 * Fixed at build time so server-rendered and client-rendered timestamps always
 * agree. Set NEXT_PUBLIC_DISPLAY_TZ to change it. Using the runtime-resolved
 * zone here would risk a hydration mismatch when server and browser differ.
 */
export const DISPLAY_TIME_ZONE = process.env.NEXT_PUBLIC_DISPLAY_TZ || "Africa/Cairo";

function zoneLabel(zone: string): string {
  return zone === "UTC" ? "UTC" : zone.split("/").pop()?.replace(/_/g, " ") ?? zone;
}

/** Compact duration: 45s, 12m 30s, 3h 05m. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || Number.isNaN(seconds)) return "—";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h}h ${String(mm).padStart(2, "0")}m`;
}

/** Long-form duration used in reports: 3h 05m 12s. */
export function formatDurationLong(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

/** Hours with one decimal, for analytics totals. */
export function toHours(seconds: number | null | undefined): number {
  if (!seconds) return 0;
  return Math.round((seconds / 3600) * 10) / 10;
}

export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatPercent(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

/**
 * Deterministic date+time formatting.
 * Renders in the configured display zone so server and client agree, and so
 * recorded times read as the local time they were captured at.
 */
export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  const date = d.toLocaleDateString("en-GB", {
    timeZone: DISPLAY_TIME_ZONE, day: "2-digit", month: "short", year: "numeric",
  });
  const time = d.toLocaleTimeString("en-GB", {
    timeZone: DISPLAY_TIME_ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  return `${date} · ${time}`;
}

/** Time with an explicit zone label, for table headers and detail rows. */
export function formatDateTimeZoned(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return `${formatDateTime(d)} ${zoneLabel(DISPLAY_TIME_ZONE)}`;
}

export function formatDate(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    timeZone: DISPLAY_TIME_ZONE, day: "2-digit", month: "short", year: "numeric",
  });
}

export function formatTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", {
    timeZone: DISPLAY_TIME_ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

/** "3 minutes ago" style relative time, computed from an absolute instant. */
export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "never";
  const diff = Math.max(0, Math.floor((now - then) / 1000));
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
  const days = Math.floor(diff / 86400);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function shortDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", {
    timeZone: "UTC", day: "2-digit", month: "short",
  });
}

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/** Stable, muted palette for categorical charts. */
export const CHART_COLORS = [
  "#0891b2", "#35497c", "#5e8ab4", "#7dd3c0", "#c2a15a", "#8b6f9e", "#4a7c66", "#a4707a",
] as const;

export function colorAt(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length];
}

/** Semantic tone for an activity classification. Informational, never a score. */
export function activityTone(name: string): {
  dot: string;
  badge: string;
  label: string;
} {
  const key = name.toLowerCase();
  if (key.includes("active") && !key.includes("not")) {
    return {
      dot: "bg-emerald-500",
      badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      label: name,
    };
  }
  if (key.includes("not looking")) {
    return {
      dot: "bg-amber-500",
      badge: "bg-amber-50 text-amber-700 ring-amber-200",
      label: name,
    };
  }
  if (key.includes("away")) {
    return {
      dot: "bg-slate-400",
      badge: "bg-slate-100 text-slate-600 ring-slate-200",
      label: name,
    };
  }
  return {
    dot: "bg-navy-400",
    badge: "bg-navy-50 text-navy-700 ring-navy-200",
    label: name,
  };
}
/**
 * Choose a human greeting name from a full name, or null when the name is
 * entirely role words (e.g. "System Administrator", "Read-only Viewer").
 *
 * Administrative accounts frequently carry a role as their display name.
 * Returning null lets the caller render a neutral greeting rather than
 * "Welcome back, System".
 */
const ROLE_WORDS = new Set([
  'system', 'admin', 'administrator', 'operations', 'operation', 'super',
  'superuser', 'root', 'user', 'account', 'default', 'primary', 'readonly',
  'read-only', 'read', 'only', 'test', 'demo', 'main', 'office', 'employee',
  'analyst', 'operator', 'staff', 'team', 'support', 'manager',
]);

export function greetingName(fullName: string): string | null {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;

  const candidate = parts.find((p) => !ROLE_WORDS.has(p.toLowerCase()));
  if (!candidate) return null;
  return candidate;
}

/** Null-safe page title for the overview greeting. */
export function greetingTitle(fullName: string): string {
  const name = greetingName(fullName);
  return name ? `Welcome back, ${name}` : "Workspace overview";
}
