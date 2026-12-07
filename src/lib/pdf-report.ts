import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ReportRow } from "./queries/reports";
import { composeNarrative, formatSpan, type NarrativeAudience } from "./report-narrative";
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

type Font = { widthOfTextAtSize(t: string, s: number): number };

function duration(seconds: number | null): string {
  if (seconds === null) return "in progress";
  return formatSpan(seconds);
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

function fit(
  text: string,
  font: Font,
  size: number,
  maxWidth: number,
): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

/**
 * Greedy word wrap. Returns the lines that fit in `maxWidth` at `size`.
 * Long unbroken tokens are hard-split so a single word cannot overflow.
 */
function wrap(text: string, font: Font, size: number, maxWidth: number): string[] {
  const words = winAnsiSafe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  const push = () => {
    if (current) lines.push(current);
    current = "";
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    push();
    // A single word wider than the column still has to be broken.
    if (font.widthOfTextAtSize(word, size) > maxWidth) {
      let chunk = "";
      for (const ch of word) {
        if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }
  push();
  return lines.length > 0 ? lines : [""];
}

export async function buildReportPdf(params: {
  rows: ReportRow[];
  summary: {
    byActivity: Array<{ name: string; events: number; seconds: number }>;
    byDepartment: Array<{ name: string; events: number; seconds: number }>;
    totals: { events: number; seconds: number; employees: number; devices: number };
  };
  rangeFrom: string;
  rangeTo: string;
  generatedBy: string;
  generatedAt: Date;
  filters: { employee?: string; department?: string; activity?: string };
  truncated: boolean;
  audience?: NarrativeAudience;
  subject?: string;
}): Promise<Uint8Array> {
  const audience: NarrativeAudience = params.audience ?? "manager";
  const subject = params.subject ?? params.filters.department ?? "the workspace";

  const narrative = composeNarrative({
    audience,
    subject,
    rows: params.rows,
    summary: params.summary,
    rangeFrom: params.rangeFrom,
    rangeTo: params.rangeTo,
    generatedBy: params.generatedBy,
    generatedAt: params.generatedAt,
    truncated: params.truncated,
    filters: params.filters,
  });

  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  doc.setTitle(`${narrative.title} — ${params.rangeFrom} to ${params.rangeTo}`);
  doc.setAuthor("WAVE — Workplace Activity Vision & Evaluation");
  doc.setCreator("WAVE Dashboard");
  doc.setSubject(narrative.title);

  const A4: [number, number] = [595.28, 841.89];
  const M = 56;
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

  const drawPageHeader = () => {
    text("WAVE", M, y - 4, { size: 10, font: bold, color: NAVY });
    const right = narrative.title;
    text(right, W - M - regular.widthOfTextAtSize(winAnsiSafe(right), 8.5), y - 4, {
      size: 8.5,
      color: MUTED,
    });
    y -= 15;
    rule(y, LINE);
    y -= 22;
  };

  const newPage = () => {
    page = doc.addPage(A4);
    y = H - M;
    drawPageHeader();
  };

  /** Ensure `needed` vertical space remains, else start a page. */
  const need = (needed: number) => {
    if (y - needed < M + 26) newPage();
  };

  // ---- Cover band ------------------------------------------------------
  page.drawRectangle({ x: 0, y: H - 178, width: W, height: 178, color: NAVY });
  text("WAVE", M, H - 56, { size: 19, font: bold, color: rgb(1, 1, 1) });
  text("Workplace Activity Vision & Evaluation", M, H - 74, {
    size: 9,
    color: rgb(0.65, 0.75, 0.85),
  });

  text(narrative.title.toUpperCase(), M, H - 112, {
    size: 16,
    font: bold,
    color: CYAN,
  });
  text(narrative.subtitle, M, H - 132, {
    size: 10.5,
    color: rgb(0.88, 0.92, 0.96),
  });
  text(narrative.headline, M, H - 152, {
    size: 9,
    color: rgb(0.68, 0.77, 0.86),
  });

  y = H - 178 - 30;

  // ---- Prepared-for / provenance block ---------------------------------
  const meta: Array<[string, string]> = [
    ["Prepared for", subject],
    ["Audience", audience === "manager" ? "Department manager" : "Employee (own records)"],
    ["Generated", params.generatedAt.toISOString().replace("T", " ").slice(0, 19) + " UTC"],
    ["Generated by", params.generatedBy],
    ["Records included", `${params.rows.length}${params.truncated ? " (truncated)" : ""}`],
  ];
  if (params.filters.employee) meta.push(["Employee filter", params.filters.employee]);
  if (params.filters.activity) meta.push(["Classification", params.filters.activity]);

  for (const [label, value] of meta) {
    text(label, M, y, { size: 8, color: MUTED });
    text(fit(value, regular, 8.5, contentW - 120), M + 108, y, { size: 8.5, color: INK });
    y -= 12.5;
  }

  y -= 8;
  rule(y, CYAN);
  y -= 26;

  // ---- Narrative sections ---------------------------------------------
  for (const section of narrative.sections) {
    need(60);
    text(section.heading, M, y, { size: 12.5, font: bold, color: NAVY });
    y -= 7;
    page.drawLine({
      start: { x: M, y }, end: { x: M + 38, y },
      thickness: 2, color: CYAN,
    });
    y -= 18;

    for (const paragraph of section.paragraphs) {
      const lines = wrap(paragraph, regular, 9.6, contentW);
      for (const line of lines) {
        need(15);
        text(line, M, y, { size: 9.6, color: INK });
        y -= 14.2;
      }
      y -= 7; // paragraph gap
    }

    if (section.bullets && section.bullets.length > 0) {
      y -= 2;
      for (const bullet of section.bullets) {
        // Hanging indent so wrapped bullet text aligns under the text, not the dot.
        const indent = 12;
        const lines = wrap(bullet, regular, 9.2, contentW - indent);
        lines.forEach((line, index) => {
          need(14);
          if (index === 0) {
            page.drawCircle({ x: M + 3.2, y: y + 3.2, size: 1.5, color: CYAN });
          }
          text(line, M + indent, y, { size: 9.2, color: INK });
          y -= 13.4;
        });
        y -= 1.5;
      }
    }

    y -= 16;
  }

  // ---- Appendix: full record listing ----------------------------------
  const MAX_APPENDIX = 250;
  const appendix = params.rows.slice(0, MAX_APPENDIX);

  newPage();
  text("Appendix — record detail", M, y, { size: 12.5, font: bold, color: NAVY });
  y -= 7;
  page.drawLine({ start: { x: M, y }, end: { x: M + 38, y }, thickness: 2, color: CYAN });
  y -= 16;

  const appendixNote =
    params.rows.length > MAX_APPENDIX
      ? `The ${MAX_APPENDIX} most recent intervals of ${params.rows.length} total. The complete set is available as CSV.`
      : `${params.rows.length} ${params.rows.length === 1 ? "interval" : "intervals"}, most recent first.`;
  for (const line of wrap(appendixNote, italic, 8.4, contentW)) {
    text(line, M, y, { size: 8.4, font: italic, color: MUTED });
    y -= 11.5;
  }
  y -= 8;

  const columns = [
    { label: "Employee", w: 106 },
    { label: "Classification", w: 84 },
    { label: "Started", w: 88 },
    { label: "Duration", w: 52 },
    { label: "Device", w: 84 },
  ];
  const totalCol = columns.reduce((a, c) => a + c.w, 0);
  const scale = contentW / totalCol;
  columns.forEach((c) => (c.w = c.w * scale));

  const drawTableHead = () => {
    page.drawRectangle({ x: M, y: y - 4, width: contentW, height: 15, color: SURFACE });
    let cx = M + 4;
    for (const col of columns) {
      text(col.label, cx, y + 0.5, { size: 7, font: bold, color: MUTED });
      cx += col.w;
    }
    y -= 15;
  };

  if (appendix.length === 0) {
    text("No activity records matched the selected filters.", M, y, { size: 9, color: MUTED });
    y -= 14;
  } else {
    drawTableHead();
    let rowIndex = 0;
    for (const row of appendix) {
      if (y < M + 34) {
        newPage();
        drawTableHead();
      }
      if (rowIndex % 2 === 1) {
        page.drawRectangle({
          x: M, y: y - 4.2, width: contentW, height: 13, color: rgb(0.985, 0.99, 1),
        });
      }
      let cx = M + 4;
      const cells: Array<[string, number]> = [
        [row.employee, columns[0].w],
        [row.activity, columns[1].w],
        [stamp(row.startTime), columns[2].w],
        [duration(row.durationSeconds), columns[3].w],
        [row.camera, columns[4].w],
      ];
      cells.forEach(([value, width]) => {
        text(fit(value, regular, 7.4, width - 8), cx, y, { size: 7.4, color: INK });
        cx += width;
      });
      y -= 13;
      rowIndex += 1;
    }
  }

  // ---- Footers ---------------------------------------------------------
  const pages = doc.getPages();
  pages.forEach((p, index) => {
    p.drawLine({
      start: { x: M, y: M - 14 }, end: { x: W - M, y: M - 14 },
      thickness: 0.75, color: LINE,
    });
    p.drawText(
      "Activity classifications describe what was observed, not how well someone worked.",
      { x: M, y: M - 26, size: 7, font: regular, color: MUTED },
    );
    const label = `Page ${index + 1} of ${pages.length}`;
    p.drawText(winAnsiSafe(label), {
      x: W - M - regular.widthOfTextAtSize(label, 7),
      y: M - 26,
      size: 7,
      font: regular,
      color: MUTED,
    });
  });

  return doc.save();
}