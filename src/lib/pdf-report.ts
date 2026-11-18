import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ReportRow } from "./queries/reports";
import { DISPLAY_TIME_ZONE } from "./format";

const NAVY = rgb(0.07, 0.11, 0.21);
const CYAN = rgb(0.03, 0.57, 0.7);
const INK = rgb(0.2, 0.25, 0.33);
const MUTED = rgb(0.45, 0.51, 0.6);
const LINE = rgb(0.9, 0.92, 0.95);
const SURFACE = rgb(0.97, 0.98, 0.99);

/**
 * The standard PDF fonts use WinAnsi (CP1252) encoding, which cannot represent
 * every Unicode character. Map the few characters we actually print to ASCII
 * equivalents and replace anything else, so report generation can never fail
 * because of record content.
 */
const WINANSI_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\u2192/g, "->"],
  [/\u2190/g, "<-"],
  [/\u2014/g, "-"],
  [/\u2013/g, "-"],
  [/\u2018|\u2019/g, "'"],
  [/\u201C|\u201D/g, '"'],
  [/\u2026/g, "..."],
  [/\u00B7|\u2022/g, "-"],
  [/\u00A0/g, " "],
];

function winAnsiSafe(value: string): string {
  let out = value;
  for (const [pattern, replacement] of WINANSI_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  // WinAnsi covers 0x20-0x7E and 0xA0-0xFF. Drop control characters and
  // anything outside that range rather than throwing during PDF encoding.
  return out.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

type Summary = {
  byActivity: Array<{ name: string; events: number; seconds: number }>;
  byDepartment: Array<{ name: string; events: number; seconds: number }>;
  totals: { events: number; seconds: number; employees: number; devices: number };
};

function duration(seconds: number | null): string {
  if (seconds === null) return "—";
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

/**
 * Render an instant in the organisation's display timezone. Intl resolves the
 * offset (including DST) from the ICU database rather than assuming UTC.
 */
function stamp(iso: string | null): string {
  if (!iso) return "in progress";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

/** Truncate text to fit a width, measured with the embedded font. */
function fit(
  text: string,
  font: { widthOfTextAtSize(t: string, s: number): number },
  size: number,
  maxWidth: number,
): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export async function buildReportPdf(params: {
  rows: ReportRow[];
  summary: Summary;
  rangeFrom: string;
  rangeTo: string;
  generatedBy: string;
  generatedAt: Date;
  filters: { employee?: string; department?: string; activity?: string };
  truncated: boolean;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  doc.setTitle(`WAVE Activity Report ${params.rangeFrom} to ${params.rangeTo}`);
  doc.setAuthor("WAVE — Workplace Activity Vision & Evaluation");
  doc.setCreator("WAVE Dashboard");
  doc.setSubject("Workplace activity report");

  const A4: [number, number] = [595.28, 841.89];
  const M = 44; // margin
  const W = A4[0];
  const H = A4[1];
  const contentW = W - M * 2;

  let page = doc.addPage(A4);
  let y = H - M;

  const text = (
    value: string,
    x: number,
    yPos: number,
    opts: { size?: number; font?: typeof regular; color?: ReturnType<typeof rgb> } = {},
  ) => {
    page.drawText(winAnsiSafe(value), {
      x,
      y: yPos,
      size: opts.size ?? 9,
      font: opts.font ?? regular,
      color: opts.color ?? INK,
    });
  };

  const rule = (yPos: number, color = LINE) => {
    page.drawLine({
      start: { x: M, y: yPos },
      end: { x: W - M, y: yPos },
      thickness: 0.75,
      color,
    });
  };

  const newPage = () => {
    page = doc.addPage(A4);
    y = H - M;
    drawPageHeader();
  };

  const drawPageHeader = () => {
    text("WAVE", M, y - 4, { size: 11, font: bold, color: NAVY });
    text("Workplace Activity Report", W - M - bold.widthOfTextAtSize("Workplace Activity Report", 9), y - 4, {
      size: 9,
      color: MUTED,
    });
    y -= 16;
    rule(y, CYAN);
    y -= 18;
  };

  // ---- Cover / summary block -------------------------------------------
  page.drawRectangle({ x: 0, y: H - 150, width: W, height: 150, color: NAVY });
  text("WAVE", M, H - 62, { size: 22, font: bold, color: rgb(1, 1, 1) });
  text("Workplace Activity Vision & Evaluation", M, H - 82, {
    size: 10,
    color: rgb(0.65, 0.75, 0.85),
  });
  text("ACTIVITY REPORT", M, H - 116, { size: 15, font: bold, color: CYAN });
  text(
    `${params.rangeFrom}  →  ${params.rangeTo}`,
    M,
    H - 134,
    { size: 10, color: rgb(0.85, 0.9, 0.95) },
  );

  y = H - 150 - 26;

  // Metadata
  const metaRows: Array<[string, string]> = [
    ["Generated", params.generatedAt.toISOString().replace("T", " ").slice(0, 19) + " UTC"],
    ["Generated by", params.generatedBy],
    ["Employee filter", params.filters.employee ?? "All employees"],
    ["Department filter", params.filters.department ?? "All departments"],
    ["Classification filter", params.filters.activity ?? "All classifications"],
    ["Records included", `${params.rows.length}${params.truncated ? " (truncated at 20,000)" : ""}`],
  ];

  for (const [label, value] of metaRows) {
    text(label, M, y, { size: 8.5, color: MUTED });
    text(fit(value, regular, 8.5, contentW - 130), M + 130, y, { size: 8.5, color: INK });
    y -= 13;
  }

  y -= 10;

  // KPI strip
  const kpis: Array<[string, string]> = [
    ["Total events", String(params.summary.totals.events)],
    ["Recorded time", duration(params.summary.totals.seconds)],
    ["Employees", String(params.summary.totals.employees)],
    ["Devices", String(params.summary.totals.devices)],
  ];
  const cardW = (contentW - 9 * 3) / 4;
  const cardH = 46;
  kpis.forEach(([label, value], i) => {
    const x = M + i * (cardW + 9);
    page.drawRectangle({
      x, y: y - cardH, width: cardW, height: cardH,
      color: SURFACE, borderColor: LINE, borderWidth: 0.75,
    });
    text(label, x + 9, y - 16, { size: 7.5, color: MUTED });
    text(fit(value, bold, 13, cardW - 18), x + 9, y - 33, { size: 13, font: bold, color: NAVY });
  });
  y -= cardH + 22;

  // Summary tables side by side
  const colW = (contentW - 16) / 2;

  const summaryTable = (
    title: string,
    xPos: number,
    items: Array<{ name: string; events: number; seconds: number }>,
  ) => {
    let ty = y;
    text(title, xPos, ty, { size: 9, font: bold, color: NAVY });
    ty -= 6;
    page.drawLine({
      start: { x: xPos, y: ty }, end: { x: xPos + colW, y: ty },
      thickness: 0.75, color: LINE,
    });
    ty -= 12;

    if (items.length === 0) {
      text("No records in range", xPos, ty, { size: 8, color: MUTED });
      return ty - 12;
    }

    for (const item of items.slice(0, 12)) {
      text(fit(item.name, regular, 8, colW - 96), xPos, ty, { size: 8, color: INK });
      text(`${item.events}`, xPos + colW - 86, ty, { size: 8, color: INK });
      text(duration(item.seconds), xPos + colW - 44, ty, { size: 8, color: MUTED });
      ty -= 12;
    }
    return ty;
  };

  const leftEnd = summaryTable("By classification", M, params.summary.byActivity);
  summaryTable("By department", M + colW + 16, params.summary.byDepartment);
  y = Math.min(leftEnd, y) - 14;

  // ---- Event table ------------------------------------------------------
  const columns = [
    { key: "employee" as const, label: "Employee", w: 118 },
    { key: "activity" as const, label: "Classification", w: 92 },
    { key: "start" as const, label: "Started (local)", w: 92 },
    { key: "end" as const, label: "Ended (local)", w: 92 },
    { key: "camera" as const, label: "Device", w: 78 },
    { key: "duration" as const, label: "Duration", w: 35 },
  ];
  const totalCol = columns.reduce((a, c) => a + c.w, 0);
  // Scale columns to available width.
  const scale = contentW / totalCol;
  columns.forEach((c) => (c.w = c.w * scale));

  const drawTableHead = () => {
    text("Recorded activity", M, y, { size: 9.5, font: bold, color: NAVY });
    y -= 16;
    page.drawRectangle({ x: M, y: y - 4, width: contentW, height: 16, color: SURFACE });
    let cx = M + 4;
    for (const col of columns) {
      text(col.label, cx, y + 1, { size: 7, font: bold, color: MUTED });
      cx += col.w;
    }
    y -= 16;
  };

  if (y < M + 120) newPage();
  drawTableHead();

  if (params.rows.length === 0) {
    text("No activity records matched the selected filters.", M, y, { size: 9, color: MUTED });
    y -= 14;
  }

  let rowIndex = 0;
  for (const row of params.rows) {
    if (y < M + 34) {
      // Footer for the page we are leaving is drawn at the end for all pages.
      newPage();
      drawTableHead();
    }

    if (rowIndex % 2 === 1) {
      page.drawRectangle({
        x: M, y: y - 4.5, width: contentW, height: 14, color: rgb(0.985, 0.99, 1),
      });
    }

    let cx = M + 4;
    const cells: Array<[string, number]> = [
      [row.employee, columns[0].w],
      [row.activity, columns[1].w],
      [stamp(row.startTime), columns[2].w],
      [stamp(row.endTime), columns[3].w],
      [row.camera, columns[4].w],
      [duration(row.durationSeconds), columns[5].w],
    ];
    cells.forEach(([value, width]) => {
      text(fit(value, regular, 7.5, width - 8), cx, y, { size: 7.5, color: INK });
      cx += width;
    });

    y -= 14;
    rowIndex += 1;
  }

  if (params.truncated) {
    y -= 6;
    text(
      "Export truncated at 20,000 rows. Narrow the date range for a complete dataset.",
      M, y, { size: 8, color: rgb(0.7, 0.4, 0.05) },
    );
  }

  // ---- Footers on every page -------------------------------------------
  const pages = doc.getPages();
  pages.forEach((p, index) => {
    p.drawLine({
      start: { x: M, y: M - 8 }, end: { x: W - M, y: M - 8 },
      thickness: 0.75, color: LINE,
    });
    p.drawText(
      "WAVE - activity classifications are informational observations, not performance assessments.",
      { x: M, y: M - 20, size: 6.8, font: regular, color: MUTED },
    );
    const label = `Page ${index + 1} of ${pages.length}`;
    p.drawText(winAnsiSafe(label), {
      x: W - M - regular.widthOfTextAtSize(label, 6.8),
      y: M - 20,
      size: 6.8,
      font: regular,
      color: MUTED,
    });
  });

  return doc.save();
}