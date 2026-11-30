/**
 * Building blocks for document templates: the pieces Khmer documents share (the national motto,
 * an institution's header and reference number, the two date lines, the signature block, the
 * list of recipients…), in the fonts and sizes official documents use. Every call makes new
 * block ids, so a template can be used again and again in the same document.
 *
 * Sizes are px on the paper (96 dpi; 1 pt = 4/3 px). Moul stands in for "Khmer OS Muol Light"
 * (headings), Battambang for "Khmer OS Battambang" / "Siemreap" (body text).
 */
import { mmToPx, newBlockId } from "../editor/blocks";
import type { BlockStyle, BlockType, DocStyleId, Paper, Shape, TableCell, WorkspaceBlock, WorkspaceContent, WorkspacePage } from "../types";

export const MOUL = '"Moul", "Kantumruy Pro", "Noto Sans Khmer", sans-serif';
export const BODY = '"Battambang", "Noto Sans Khmer", "Inter", sans-serif';
export const SERIF = '"Noto Serif Khmer", "Hanuman", serif';
export const KANTUMRUY = '"Kantumruy Pro", "Noto Sans Khmer", "Inter", sans-serif';
export const SIEMREAP = '"Siemreap", "Battambang", "Noto Sans Khmer", serif';
export const HANUMAN = '"Hanuman", "Noto Serif Khmer", serif';
export const BAYON = '"Bayon", "Moul", "Kantumruy Pro", sans-serif';
export const PREAHVIHEAR = '"Preahvihear", "Moul", "Kantumruy Pro", sans-serif';

export const A4: Paper = { size: "A4", orientation: "portrait", margin: 20 };
export const A4_LANDSCAPE: Paper = { size: "A4", orientation: "landscape", margin: 20 };
/** The writing width of an A4 page with 20 mm margins, in paper px. */
export const TEXT_WIDTH = 794 - 2 * mmToPx(A4.margin);

/** Blanks to fill in. */
export const D = "....................";
export const DD = "........................................";
export const LINE = "................................................................................................................................................";

/** The right half of the page, centred: dates and signatures. */
const RIGHT: BlockStyle = { indent: 270, align: "center" };

export function block(type: BlockType, html: string, style: BlockStyle = {}): WorkspaceBlock {
  return { id: newBlockId(), type, html, box: null, script: "khmer", style };
}

/** Moul, centred: the motto, a document's name, "ស្ដីពី", "សម្រេច". */
export const moul = (html: string, style: BlockStyle = {}) =>
  block("heading", html, { fontFamily: MOUL, fontSize: 16, fontWeight: 400, lineHeight: 1.75, align: "center", spacingAfter: 0, ...style });

/** The document's name (ប្រកាស, អនុក្រឹត្យ, លិខិតអញ្ជើញ…). */
export const docTitle = (html: string, style: BlockStyle = {}) =>
  block("title", html, { fontFamily: MOUL, fontSize: 21, fontWeight: 400, lineHeight: 1.7, align: "center", spacingBefore: 4, spacingAfter: 0, ...style });

/** A paragraph of body text. */
export const body = (html: string, style: BlockStyle = {}) =>
  // Left, not justified: a justified line that ends in a run of dots spreads its words apart.
  block("body", html, { fontFamily: BODY, fontSize: 15, fontWeight: 400, lineHeight: 1.85, align: "left", spacingAfter: 4, ...style });

/** A section heading inside the text (១. សេចក្ដីផ្ដើម). */
export const sub = (html: string, style: BlockStyle = {}) =>
  block("heading", html, { fontFamily: BODY, fontSize: 15.5, fontWeight: 700, lineHeight: 1.7, align: "left", spacingBefore: 6, spacingAfter: 2, ...style });

/** A small note, footnote or picture caption. */
export const note = (html: string, style: BlockStyle = {}) =>
  block("caption", html, { fontFamily: BODY, fontSize: 13, fontWeight: 400, italic: false, lineHeight: 1.6, align: "left", spacingAfter: 2, ...style });

/** A bulleted point. */
export const bullet = (html: string, style: BlockStyle = {}) =>
  block("list_item", html, { fontFamily: BODY, fontSize: 15, lineHeight: 1.8, spacingAfter: 0, ...style });

/** The kingdom, the motto and the ornament under them, at the top of every official document. */
export const motto = (): WorkspaceBlock[] => [
  moul("ព្រះរាជាណាចក្រកម្ពុជា", { fontSize: 17 }),
  moul("ជាតិ សាសនា ព្រះមហាក្សត្រ", { fontSize: 16 }),
  body("❧❀☙", { align: "center", fontSize: 14, lineHeight: 1.2, spacingAfter: 4 }),
];

/** The institution's name (one or more lines) and its reference number, on the left. */
export const office = (lines: string[], ref?: string): WorkspaceBlock[] => [
  ...lines.map((l) => moul(l, { fontSize: 14.5, align: "left" })),
  ...(ref ? [body(ref, { align: "left", spacingAfter: 6 })] : []),
];

/** "- បានឃើញ…": what an instrument is based on. */
export const cite = (html: string) => body(`- ${html}`, { align: "left", indent: 24, spacingAfter: 0, lineHeight: 1.75 });

/** "សម្រេច": between the grounds and the articles. */
export const decide = () => moul("សម្រេច", { fontSize: 17, spacingBefore: 6, spacingAfter: 4 });

/** An article or clause: "មាត្រា ១.-" in bold, then its text. */
export const article = (label: string, html: string) => body(`<b>${label}</b> ${html}`);

/** The lunar and solar date lines, on the right. */
export const dates = (place = D): WorkspaceBlock[] => [
  body(`ថ្ងៃ............ ខែ............ ឆ្នាំ............ ព.ស. ..........`, { ...RIGHT, fontSize: 14, spacingBefore: 8, spacingAfter: 0 }),
  body(`${place} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { ...RIGHT, fontSize: 14, spacingAfter: 0 }),
];

/** Only the solar date line (laws, royal decrees, press releases). */
export const solarDate = (place: string) => body(`${place} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { ...RIGHT, fontSize: 14, spacingBefore: 8, spacingAfter: 0 });

/** The signer's title(s), room to sign and seal, and their name. */
export const signature = (roles: string[], opts: { left?: boolean; gap?: number } = {}): WorkspaceBlock[] => {
  const place: BlockStyle = opts.left ? { align: "left" } : RIGHT;
  return [
    ...roles.map((r, i) => moul(r, { ...place, fontSize: 15, spacingAfter: i === roles.length - 1 ? opts.gap ?? 76 : 0 })),
    moul(DD, { ...place, fontSize: 14, spacingAfter: 10 }),
  ];
};

/** "កន្លែងទទួល៖": who gets a copy, bottom left. */
export const recipients = (lines: string[]): WorkspaceBlock[] => [
  moul("<u>កន្លែងទទួល៖</u>", { fontSize: 13, align: "left", spacingBefore: 4 }),
  ...lines.map((l) => body(`- ${l}`, { align: "left", fontSize: 13, lineHeight: 1.6, spacingAfter: 0 })),
];

/** A recipient: "សូមគោរពជូន" and who. */
export const addressee = (lead: string, who: string): WorkspaceBlock[] => [
  moul(lead, { fontSize: 16, spacingBefore: 6 }),
  moul(who, { fontSize: 15, spacingAfter: 8 }),
];

/** "កម្មវត្ថុ៖ …" / "យោង៖ …". */
export const subject = (label: string, html: string, last = false) =>
  body(`<b>${label}</b> ${html}`, { align: "left", indent: 36, spacingAfter: last ? 8 : 0 });

/** A table: a string is a cell's html. */
export function table(
  rows: (string | TableCell)[][],
  opts: { header?: boolean; headerColumn?: boolean; widths?: number[]; borderless?: boolean; style?: BlockStyle } = {},
): WorkspaceBlock {
  return {
    ...block("table", "", { fontFamily: BODY, fontSize: 14, lineHeight: 1.6, spacingAfter: 8, ...opts.style }),
    table: {
      rows: rows.map((row, r) =>
        row.map((cell, c) => {
          const base: TableCell = typeof cell === "string" ? { html: cell } : cell;
          return (opts.header && r === 0) || (opts.headerColumn && c === 0) ? { ...base, header: true } : base;
        }),
      ),
      ...(opts.widths ? { colWidths: opts.widths } : {}),
      ...(opts.borderless ? { borderless: true } : {}),
    },
  };
}

/** Signatures side by side, with no lines: [[title, title], [space], [name, name]]. */
export const signaturesSideBySide = (titles: string[], hint = "") =>
  table(
    [
      titles.map((t) => `<b>${t}</b>`),
      titles.map(() => `${hint}<br><br><br>`),
      titles.map(() => D + D),
    ],
    { borderless: true, style: { align: "center", fontSize: 14.5, spacingBefore: 10 } },
  );

/** A page of the paper (no original behind it). */
export const page = (index: number, blocks: WorkspaceBlock[], shapes: Shape[] = []): WorkspacePage => ({ index, width: null, height: null, blocks, shapes });

/** A document of one or more pages on A4. */
export const doc = (...pages: WorkspaceBlock[][]): WorkspaceContent => ({ paper: A4, pages: pages.map((blocks, i) => page(i, blocks)) });

/** A document on A4 with a specific Khmer visual style preset (and optional landscape orientation). */
export const styledDoc = (style: DocStyleId, ...pages: WorkspaceBlock[][]): WorkspaceContent => ({
  paper: { ...A4, style },
  pages: pages.map((blocks, i) => page(i, blocks)),
});

export const landscapeDoc = (style: DocStyleId, ...pages: WorkspaceBlock[][]): WorkspaceContent => ({
  paper: { ...A4_LANDSCAPE, style },
  pages: pages.map((blocks, i) => page(i, blocks)),
});

/** Dual-column bilingual Ministry + Kingdom header (modeled on official Khmer bilingual certificates/notices). */
export const bilingualMinistryHeader = (
  ministryKm: string,
  ministryEn: string,
  deptKm: string,
  deptEn: string,
  blue = "rgb(30, 58, 138)",
  gold = "rgb(154, 107, 18)",
): WorkspaceBlock =>
  table(
    [
      [
        `<span style="color: ${blue}"><b>${ministryKm}</b></span><br><span style="color: ${blue}">${ministryEn}</span><br><span style="color: ${gold}"><b>${deptKm}</b></span><br><span style="color: ${gold}">${deptEn}</span>`,
        `<span style="color: ${gold}">[ ត្រាស្ថាប័ន ]<br>OFFICIAL SEAL</span>`,
        `<span style="color: ${blue}"><b>ព្រះរាជាណាចក្រកម្ពុជា</b></span><br><span style="color: ${blue}">KINGDOM OF CAMBODIA</span><br><span style="color: ${blue}"><b>ជាតិ សាសនា ព្រះមហាក្សត្រ</b></span><br><span style="color: ${gold}">NATION RELIGION KING</span>`,
      ],
    ],
    {
      borderless: true,
      widths: [3.4, 1.4, 3.2],
      style: { fontFamily: MOUL, fontSize: 11.5, lineHeight: 1.55, align: "center", spacingAfter: 8 },
    },
  );

const KHMER_DIGITS = "០១២៣៤៥៦៧៨៩";
/** 12 -> "១២". */
export const kn = (n: number) => String(n).replace(/\d/g, (d) => KHMER_DIGITS[Number(d)]);

/* ───────── Pictures (built-in elements and placeholders) ───────── */

/** Width / height of the built-in elements templates use (from each SVG's viewBox). */
export const ASPECT = {
  "logo-placeholder-round": 1, "logo-placeholder-square": 1, "logo-placeholder-wide": 3, "seal-placeholder": 1,
  "photo-placeholder": 0.75, "image-placeholder": 1.6, "signature-placeholder": 240 / 70, "qr-placeholder": 1,
  lotus: 120 / 90, "lotus-bud": 0.5, stupa: 80 / 140, "angkor-wat": 200 / 110, "kbach-crest": 200 / 60, "kbach-divider": 300 / 40,
  "divider-lotus": 300 / 36, "divider-diamond": 300 / 20, "divider-dots": 300 / 16, "divider-double": 30, "divider-line": 50,
  "rosette-seal": 100 / 124, "ribbon-banner": 300 / 70, "laurel-wreath": 1.4, starburst: 1, "candles-incense": 1, "lotus-candle": 100 / 110,
  "khmer-house": 120 / 110, "mourning-ribbon": 80 / 110, "offering-tray": 100 / 120, "frame-oval-photo": 0.75, "flag-cambodia": 1.5,
  "buddhist-flag": 300 / 180, "kbach-floral-spray": 1, "kbach-corner-tl": 1, "kbach-corner-tr": 1, "kbach-corner-bl": 1, "kbach-corner-br": 1,
  "dharma-wheel": 1, "kbach-medallion": 1, "wedding-hearts": 1.4, "wedding-garland": 300 / 90, "kbach-flame-band": 10, "naga": 140 / 125,
  "frame-certificate": 297 / 210, "frame-kbach-landscape": 297 / 210, "frame-kbach-portrait": 210 / 297, "frame-double": 210 / 297,
  "icon-phone": 1, "icon-email": 1, "icon-location": 1, "icon-globe": 1, "icon-calendar": 1, "icon-user": 1, "icon-building": 1,
} as const;
export type ElementName = keyof typeof ASPECT;

/** Paper px of A4 (portrait), for turning a picture's width into its height. */
const A4_PX = { width: 794, height: 1123 };

/**
 * A built-in element at (x, y), `w` of the page wide, as tall as its proportions make it.
 * Everything is a fraction of the page; `landscape` for A4 turned sideways.
 */
export function pic(
  name: ElementName,
  x: number,
  y: number,
  w: number,
  opts: { landscape?: boolean; fill?: string; behind?: boolean; opacity?: number; stretch?: boolean; h?: number } = {},
): Shape {
  const W = opts.landscape ? A4_PX.height : A4_PX.width;
  const H = opts.landscape ? A4_PX.width : A4_PX.height;
  const h = opts.h ?? (w * W) / ASPECT[name] / H;
  return {
    id: `s${newBlockId()}`,
    kind: "image",
    src: `element:${name}`,
    box: [x, y, w, h],
    stroke: "#262624",
    fill: opts.fill ?? null,
    strokeWidth: 0,
    ...(opts.behind ? { behind: true } : {}),
    ...(opts.stretch ? { stretch: true } : {}),
    ...(opts.opacity !== undefined ? { opacity: opts.opacity } : {}),
  };
}

/** The left margin as a fraction of an A4 page's width (portrait, 20 mm). */
export const ML = mmToPx(A4.margin) / A4_PX.width;
/** The top margin as a fraction of an A4 page's height. */
export const MT = mmToPx(A4.margin) / A4_PX.height;

/** A document whose pages carry pictures: [blocks, pictures] per page. */
export const docWith = (paper: Paper, ...pages: [WorkspaceBlock[], Shape[]?][]): WorkspaceContent => ({
  paper,
  pages: pages.map(([blocks, shapes], i) => page(i, blocks, shapes ?? [])),
});

/** Room in the flow for a picture above the text: an empty line `px` tall. */
export const gap = (px: number) => body("", { spacingBefore: 0, spacingAfter: 0, lineHeight: 1, fontSize: Math.max(1, px) });
