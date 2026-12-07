import "server-only";
import type { ReportRow } from "./queries/reports";
import { DISPLAY_TIME_ZONE } from "./format";

/**
 * Narrative report composition.
 *
 * The dashboard answers "what happened" with tables and charts. A PDF that
 * reprints those tables in portrait adds nothing for the reader — it is the
 * same surface, squeezed. This module turns the same records into a written
 * briefing instead: what the period held, how time divided across
 * classifications, how work concentrated across people, and what deserves
 * attention next.
 *
 * Written for two audiences with genuinely different questions:
 *   - An employee reviewing their own period.
 *   - A manager reviewing the department they are responsible for.
 *
 * The tone is deliberately observational. Activity classifications describe
 * what a camera observed, never how well someone performed, and the wording
 * is chosen so a report cannot be read as a productivity score.
 */

export type NarrativeAudience = "employee" | "manager";

export type NarrativeSummary = {
  byActivity: Array<{ name: string; events: number; seconds: number }>;
  byDepartment: Array<{ name: string; events: number; seconds: number }>;
  totals: { events: number; seconds: number; employees: number; devices: number };
};

export type NarrativeInput = {
  audience: NarrativeAudience;
  subject: string;
  rows: ReportRow[];
  summary: NarrativeSummary;
  rangeFrom: string;
  rangeTo: string;
  generatedBy: string;
  generatedAt: Date;
  truncated: boolean;
  filters: { employee?: string; department?: string; activity?: string };
};

export type NarrativeSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type NarrativeDocument = {
  title: string;
  subtitle: string;
  headline: string;
  sections: NarrativeSection[];
};

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

export function formatSpan(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

function count(n: number): string {
  return n.toLocaleString("en-GB");
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

/** "31 October 2026" — stable across server locales. */
function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

function dayCount(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00Z`).getTime();
  const b = new Date(`${to}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1);
}

/** Headline observations lifted from the actual record set. */
type Period = {
  days: number;
  spanDays: number;
  busiestHour: { hour: number; events: number } | null;
  busiestDay: { day: string; events: number } | null;
  openRecords: number;
  medianMinutes: number | null;
  longest: ReportRow | null;
};

function analysePeriod(rows: ReportRow[], rangeFrom: string, rangeTo: string): Period {
  const days = dayCount(rangeFrom, rangeTo);
  const activeDays = new Set<string>();
  const byHour = new Map<number, number>();
  const byDay = new Map<string, number>();
  const durations: number[] = [];
  let openRecords = 0;
  let longest: ReportRow | null = null;

  for (const row of rows) {
    const start = new Date(row.startTime);
    if (Number.isNaN(start.getTime())) continue;

    // Local wall-clock hour drives "when does activity happen", so use the
    // same display timezone the PDF stamps use.
    const localHour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: DISPLAY_TIME_ZONE,
        hour: "2-digit",
        hour12: false,
      }).format(start),
    );
    byHour.set(localHour, (byHour.get(localHour) ?? 0) + 1);

    const dayKey = row.startTime.slice(0, 10);
    activeDays.add(dayKey);
    byDay.set(dayKey, (byDay.get(dayKey) ?? 0) + 1);

    if (row.durationSeconds === null) {
      openRecords += 1;
    } else {
      durations.push(row.durationSeconds);
      if (!longest || row.durationSeconds > (longest.durationSeconds ?? 0)) {
        longest = row;
      }
    }
  }

  durations.sort((a, b) => a - b);
  const medianMinutes =
    durations.length === 0
      ? null
      : Math.round((durations[Math.floor(durations.length / 2)] ?? 0) / 60);

  const busiestHour =
    byHour.size === 0
      ? null
      : [...byHour.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([hour, events]) => ({ hour, events }))[0];

  const busiestDay =
    byDay.size === 0
      ? null
      : [...byDay.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([day, events]) => ({ day, events }))[0];

  return {
    days,
    spanDays: activeDays.size,
    busiestHour,
    busiestDay,
    openRecords,
    medianMinutes,
    longest,
  };
}

function hourLabel(hour: number): string {
  const suffix = hour < 12 ? "am" : "pm";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */

export function composeNarrative(input: NarrativeInput): NarrativeDocument {
  const { summary, rows, audience, subject } = input;
  const isManager = audience === "manager";
  const period = analysePeriod(rows, input.rangeFrom, input.rangeTo);
  const totalSeconds = summary.totals.seconds;

  const sections: NarrativeSection[] = [];

  /* --- 1. Overview ------------------------------------------------- */

  const overview: string[] = [];
  const spanLabel = `${longDate(input.rangeFrom)} to ${longDate(input.rangeTo)}`;

  if (rows.length === 0) {
    overview.push(
      `No activity was recorded for ${isManager ? subject : "your account"} between ${spanLabel}. ` +
        `That is an empty period rather than an error: nothing was captured, so there is nothing ` +
        `to describe. If activity was expected, check that the workstation was running and ` +
        `reporting during this window.`,
    );
  } else if (isManager) {
    overview.push(
      `Across ${spanLabel}, ${count(summary.totals.employees)} ` +
        `${summary.totals.employees === 1 ? "person" : "people"} in ${subject} generated ` +
        `${count(summary.totals.events)} recorded activity ` +
        `${summary.totals.events === 1 ? "interval" : "intervals"}, totalling ` +
        `${formatSpan(totalSeconds)} of observed time. Records came from ` +
        `${count(summary.totals.devices)} ${summary.totals.devices === 1 ? "workstation" : "workstations"}.`,
    );
    overview.push(
      `Activity was present on ${period.spanDays} of the ${period.days} days in the period. ` +
        `${period.days > 0 ? `That is ${pct(period.spanDays, period.days)}% daily coverage.` : ""} ` +
        `Coverage describes when the capture pipeline had something to record; quiet days are ` +
        `normal and are not by themselves a signal.`,
    );
  } else {
    overview.push(
      `Between ${spanLabel}, ${count(summary.totals.events)} activity ` +
        `${summary.totals.events === 1 ? "interval was" : "intervals were"} recorded for your account, ` +
        `totalling ${formatSpan(totalSeconds)} of observed time across ` +
        `${count(summary.totals.devices)} ${summary.totals.devices === 1 ? "workstation" : "workstations"}.`,
    );
    overview.push(
      `Activity was recorded on ${period.spanDays} of the ${period.days} days in this period. ` +
        `Days without records simply mean no interval was captured — for example, time away ` +
        `from the desk or a workstation that was switched off.`,
    );
  }
  sections.push({ heading: "Overview", paragraphs: overview.filter(Boolean) });

  /* --- 2. How time was divided ------------------------------------- */

  const split: NarrativeSection = {
    heading: "How recorded time was divided",
    paragraphs: [],
  };

  const ranked = [...summary.byActivity].filter((a) => a.seconds > 0).sort((a, b) => b.seconds - a.seconds);

  if (ranked.length === 0) {
    split.paragraphs.push(
      "No classified time was recorded, so there is no split to report for this period.",
    );
  } else {
    const lead = ranked[0];
    const share = pct(lead.seconds, totalSeconds);
    split.paragraphs.push(
      `The largest share of observed time was recorded as "${lead.name}" — ` +
        `${formatSpan(lead.seconds)}, about ${share}% of the period total. ` +
        (ranked.length > 1
          ? `"${ranked[1].name}" followed with ${formatSpan(ranked[1].seconds)} (${pct(ranked[1].seconds, totalSeconds)}%).`
          : "No other classification accounted for measurable time."),
    );

    if (ranked.length > 2) {
      const rest = ranked.slice(2);
      const restSeconds = rest.reduce((sum, item) => sum + item.seconds, 0);
      const one = rest.length === 1;
      split.paragraphs.push(
        `The remaining ${rest.length} ${one ? "classification" : "classifications"} ` +
          `(` +
          rest.slice(0, 4).map((r) => r.name).join(", ") +
          `${rest.length > 4 ? ", and others" : ""}) ` +
          `${one ? "accounts" : "together account"} for ` +
          `${formatSpan(restSeconds)}, or ${pct(restSeconds, totalSeconds)}% of observed time.`,
      );
    }

    split.bullets = ranked.map(
      (item) => `${item.name}: ${formatSpan(item.seconds)} (~${pct(item.seconds, totalSeconds)}%), ${count(item.events)} intervals`,
    );
  }
  sections.push(split);

  /* --- 3. Shape of the period -------------------------------------- */

  const shape: NarrativeSection = { heading: "Shape of the period", paragraphs: [] };

  if (rows.length === 0) {
    shape.paragraphs.push("There is no timing pattern to describe for an empty period.");
  } else {
    if (period.busiestHour) {
      shape.paragraphs.push(
        `Activity most often began around ${hourLabel(period.busiestHour.hour)}, which saw ` +
          `${count(period.busiestHour.events)} ` +
          `${period.busiestHour.events === 1 ? "interval" : "intervals"} begin. ` +
          `This is the busiest hour in the period, not a measure of effort.`,
      );
    }
    if (period.busiestDay) {
      shape.paragraphs.push(
        `The single busiest day was ${longDate(period.busiestDay.day)}, with ` +
          `${count(period.busiestDay.events)} recorded ` +
          `${period.busiestDay.events === 1 ? "interval" : "intervals"}.`,
      );
    }
    if (period.medianMinutes !== null) {
      shape.paragraphs.push(
        `A typical recorded interval lasted about ${period.medianMinutes} ` +
          `${period.medianMinutes === 1 ? "minute" : "minutes"} (median). ` +
        (period.longest && period.longest.durationSeconds !== null
          ? `The longest single interval ran ${formatSpan(period.longest.durationSeconds)} ` +
            `and began on ${longDate(period.longest.startTime.slice(0, 10))}.`
          : ""),
      );
    }
    if (period.openRecords > 0) {
      shape.paragraphs.push(
        `${count(period.openRecords)} ` +
          `${period.openRecords === 1 ? "record has" : "records have"} no closing time recorded and ` +
          `are excluded from duration statistics. They are listed in the appendix as "in progress".`,
      );
    }
  }
  shape.paragraphs = shape.paragraphs.filter(Boolean);
  sections.push(shape);

  /* --- 4. People (manager only) ------------------------------------ */

  if (isManager) {
    const people = new Map<string, { events: number; seconds: number }>();
    for (const row of rows) {
      const entry = people.get(row.employee) ?? { events: 0, seconds: 0 };
      entry.events += 1;
      entry.seconds += row.durationSeconds ?? 0;
      people.set(row.employee, entry);
    }

    const ordered = [...people.entries()].sort((a, b) => b[1].seconds - a[1].seconds);
    const peopleSection: NarrativeSection = {
      heading: "Activity across the team",
      paragraphs: [],
    };

    if (ordered.length === 0) {
      peopleSection.paragraphs.push("No one in the department recorded activity in this period.");
    } else {
      const withActivity = ordered.length;
      const ofTotal = summary.totals.employees;
      peopleSection.paragraphs.push(
        `${withActivity} of ${ofTotal} ${ofTotal === 1 ? "person" : "people"} in the department ` +
          `recorded at least one interval during this period. ` +
          (withActivity < ofTotal
            ? `The remaining ${ofTotal - withActivity} recorded none — which can reflect leave, ` +
              `remote days, or a workstation that was not running, and should be read as a gap ` +
              `in data rather than an absence of work.`
            : `Every person in the department appears at least once.`),
      );

      const top = ordered[0];
      const topShare = pct(top[1].seconds, totalSeconds);
      if (ordered.length > 1 && topShare >= 40) {
        peopleSection.paragraphs.push(
          `Recorded time is concentrated: ${top[0]} accounts for ` +
            `${formatSpan(top[1].seconds)} (${topShare}%) of the department total. ` +
            `Distribution like this usually reflects role, shift pattern or desk-bound work, ` +
            `so treat it as a question to ask rather than a conclusion to draw.`,
        );
      } else if (ordered.length > 1) {
        peopleSection.paragraphs.push(
          `Recorded time is spread fairly evenly. The highest individual share is ` +
            `${top[0]} at ${topShare}% of the department total.`,
        );
      }

      peopleSection.bullets = ordered.map(
        ([name, stats]) =>
          `${name}: ${formatSpan(stats.seconds)} across ${count(stats.events)} intervals ` +
          `(${pct(stats.seconds, totalSeconds)}% of department time)`,
      );
    }
    sections.push(peopleSection);
  }

  /* --- 5. What to note --------------------------------------------- */

  const notes: NarrativeSection = { heading: "What is worth noting", paragraphs: [] };

  if (rows.length === 0) {
    notes.paragraphs.push(
      "Nothing in this period requires attention because nothing was recorded. " +
        "If you expected data, verify the capture pipeline before reading anything into the gap.",
    );
  } else {
    if (period.openRecords > 0) {
      notes.paragraphs.push(
        `${count(period.openRecords)} ` +
          `${period.openRecords === 1 ? "interval has" : "intervals have"} no end time. A missing ` +
          `end usually means the workstation stopped reporting before the interval closed; it ` +
          `understates recorded time rather than overstating it.`,
      );
    }
    if (input.truncated) {
      notes.paragraphs.push(
        `This export hit the 20,000-record ceiling, so the figures describe the most recent ` +
          `20,000 intervals only. Narrow the date range for a complete picture before drawing ` +
          `conclusions from the totals.`,
      );
    }
    if (period.medianMinutes !== null && period.medianMinutes < 2 && rows.length > 20) {
      notes.paragraphs.push(
        `The median interval is under two minutes, which suggests the capture pipeline is ` +
          `switching classification frequently rather than recording sustained periods. ` +
          `Totals remain valid, but short intervals are more sensitive to brief movements.`,
      );
    }
    if (isManager && summary.totals.employees > 0) {
      const tracked = new Set(rows.map((r) => r.employee)).size;
      if (tracked < summary.totals.employees) {
        notes.paragraphs.push(
          `${summary.totals.employees - tracked} ` +
            `${summary.totals.employees - tracked === 1 ? "person has" : "people have"} no records ` +
            `in this period. Confirm whether that reflects leave or a workstation issue before ` +
            `treating it as meaningful.`,
        );
      }
    }
    if (notes.paragraphs.length === 0) {
      notes.paragraphs.push(
        "No anomalies stand out in this period: every interval closed, the export was complete, " +
          "and interval lengths look consistent with normal capture.",
      );
    }
  }
  sections.push(notes);

  /* --- Metadata-driven headline ------------------------------------ */

  const headline = isManager
    ? `${subject} · ${formatSpan(totalSeconds)} observed across ${count(summary.totals.employees)} ${summary.totals.employees === 1 ? "person" : "people"}`
    : `${formatSpan(totalSeconds)} observed across ${count(summary.totals.events)} ${summary.totals.events === 1 ? "interval" : "intervals"}`;

  return {
    title: isManager ? "Department activity briefing" : "Personal activity summary",
    subtitle: `${longDate(input.rangeFrom)} — ${longDate(input.rangeTo)}`,
    headline,
    sections,
  };
}