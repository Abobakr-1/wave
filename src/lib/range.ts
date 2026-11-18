export type RangePreset = "today" | "7d" | "30d" | "90d" | "month" | "custom";

export type DateRange = {
  from: string; // YYYY-MM-DD (inclusive), in the server's local calendar
  to: string;   // YYYY-MM-DD (inclusive)
  preset: RangePreset;
};

/**
 * Format a Date as YYYY-MM-DD using the server's LOCAL calendar day.
 *
 * The activity_event table stores DATETIME in local time (written by the Python
 * pipeline and MySQL NOW()), so range filters must be built on local days too.
 * Using toISOString() here would shift the boundary by the UTC offset and
 * silently include or exclude a day's records.
 */
function localDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Resolve a preset into concrete inclusive local date bounds. */
export function resolveRange(
  preset: RangePreset = "30d",
  from?: string | null,
  to?: string | null,
): DateRange {
  const now = new Date();
  const today = localDay(now);
  const minus = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - days);
    return localDay(d);
  };

  switch (preset) {
    case "today":
      return { from: today, to: today, preset };
    case "7d":
      return { from: minus(6), to: today, preset };
    case "90d":
      return { from: minus(89), to: today, preset };
    case "month": {
      const d = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: localDay(d), to: today, preset };
    }
    case "custom": {
      const validFrom = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : minus(29);
      const validTo = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : today;
      return validFrom <= validTo
        ? { from: validFrom, to: validTo, preset }
        : { from: validTo, to: validFrom, preset };
    }
    case "30d":
    default:
      return { from: minus(29), to: today, preset: "30d" };
  }
}

/** SQL WHERE fragment + params for an inclusive datetime range. */
export function sqlRange(range: DateRange, column = "e.start_time") {
  return {
    clause: `${column} >= ? AND ${column} < DATE_ADD(?, INTERVAL 1 DAY)`,
    params: [range.from, range.to],
  };
}

/**
 * Inclusive list of YYYY-MM-DD days for chart axes. Iterates on local calendar
 * days so a DST transition cannot skip or duplicate a date.
 */
export function eachDay(from: string, to: string, maxDays = 400): string[] {
  const out: string[] = [];
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const start = new Date(fy, fm - 1, fd);
  const end = new Date(ty, tm - 1, td);

  for (let d = start, i = 0; d <= end && i < maxDays; i++) {
    out.push(localDay(d));
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return out;
}