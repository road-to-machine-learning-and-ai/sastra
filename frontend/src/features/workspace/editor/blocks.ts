import type { CSSProperties } from "react";
import { KHMER_FONT_PRESETS } from "../../../data/fonts";
import type { BlockStyle, BlockType, Paper, PaperSize, Script, WorkspaceBlock, WorkspaceContent } from "../types";
import type { DocStyle } from "../styles/docStyles";
import { cellHtmls } from "./table";

/** Style each block type starts with (mirrors the backend's transcription defaults). */
export const TYPE_DEFAULTS: Record<BlockType, BlockStyle> = {
  title: { fontSize: 26, fontWeight: 700, italic: false, lineHeight: 1.4 },
  heading: { fontSize: 20, fontWeight: 600, italic: false, lineHeight: 1.5 },
  body: { fontSize: 17, fontWeight: 400, italic: false, lineHeight: 1.85 },
  caption: { fontSize: 13, fontWeight: 400, italic: true, lineHeight: 1.6 },
  list_item: { fontSize: 17, fontWeight: 400, italic: false, lineHeight: 1.85 },
  table: { fontSize: 14, fontWeight: 400, italic: false, lineHeight: 1.45 },
};

/* ───────── Paper ───────── */

/** Paper sizes in mm, portrait. */
export const PAPER_MM: Record<PaperSize, [number, number]> = {
  A4: [210, 297],
  A5: [148, 210],
  A3: [297, 420],
  B5: [176, 250],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
};
export const PAPER_SIZES = Object.keys(PAPER_MM) as PaperSize[];
export const DEFAULT_MARGIN_MM = 18;
export const mmToPx = (mm: number) => (mm * 96) / 25.4;

/** The sheet's size in CSS px at 96 dpi (A4 portrait = 794 × 1123). */
export function paperPx(paper: Paper): { width: number; height: number } {
  const [w, h] = PAPER_MM[paper.size] ?? PAPER_MM.A4;
  const [pw, ph] = paper.orientation === "landscape" ? [h, w] : [w, h];
  return { width: mmToPx(pw), height: mmToPx(ph) };
}

/** Files transcribed before papers existed: A4, turned to match the original. */
export function defaultPaper(originalAspect: number | null): Paper {
  return { size: "A4", orientation: originalAspect !== null && originalAspect < 0.95 ? "landscape" : "portrait", margin: DEFAULT_MARGIN_MM };
}

/** A length in px on paper, as CSS that scales with the sheet (`--u` is one paper px, set on each sheet). */
export const paperLen = (px: number) => `calc(${Math.round(px * 100) / 100} * var(--u))`;

export const BLOCK_TYPES: BlockType[] = ["title", "heading", "body", "caption", "list_item"];

export const FONT_OPTIONS: { label: string; css: string }[] = [
  ...KHMER_FONT_PRESETS.map((f) => ({ label: f.nameEn, css: f.cssFamily })),
  { label: "Inter", css: '"Inter", sans-serif' },
  { label: "Georgia", css: 'Georgia, "Times New Roman", serif' },
];

export const HIGHLIGHTS = ["#FDE68A", "#BBF7D0", "#FBCFE8", "#BFDBFE"];
/** Names of HIGHLIGHTS, in the same order (for labels: screen readers shouldn't read hex codes). */
export const HIGHLIGHT_NAMES = ["yellow", "mint", "pink", "sky"] as const;

/** Text colour used when a block has none of its own. */
export const DEFAULT_TEXT_COLOUR = "#262624";
/** Quick text colours: the default ink, then grey, gold, red, blue and green. */
export const TEXT_COLOURS = [
  ["ink", DEFAULT_TEXT_COLOUR],
  ["grey", "#6B6B66"],
  ["gold", "#9A6B12"],
  ["red", "#B42318"],
  ["blue", "#1D4ED8"],
  ["green", "#15803D"],
] as const;

/** The block's look on the sheet; sizes scale with the sheet (see paperLen). */
export function blockCss(block: WorkspaceBlock, docStyle?: DocStyle): CSSProperties {
  const s = { ...TYPE_DEFAULTS[block.type], ...block.style };
  const isHeading = block.type === "title" || block.type === "heading";
  const defaultFamily = docStyle ? (isHeading ? docStyle.headingFont : docStyle.bodyFont) : '"Noto Serif Khmer", "Inter", serif';
  const rawColor = s.color;
  const resolvedColor =
    docStyle?.isDarkPaper && (!rawColor || rawColor === "#20241E" || rawColor === "#262624")
      ? docStyle.inkColor
      : rawColor || docStyle?.inkColor || "#20241E";
  return {
    fontFamily: s.fontFamily || defaultFamily,
    fontSize: paperLen(s.fontSize ?? 15),
    fontWeight: s.fontWeight,
    fontStyle: s.italic ? "italic" : undefined,
    textDecoration: s.underline ? "underline" : undefined,
    textAlign: s.align,
    color: resolvedColor,
    backgroundColor: s.highlight || undefined,
    lineHeight: s.lineHeight,
    letterSpacing: s.letterSpacing ? `${s.letterSpacing / 100}em` : undefined,
    marginTop: s.spacingBefore ? paperLen(s.spacingBefore) : undefined,
    marginBottom: paperLen(s.spacingAfter ?? (block.type === "title" ? 10 : 8)),
    marginLeft: s.indent ? paperLen(s.indent) : undefined,
    // A long run of blanks ("..........") has nowhere to break: let it wrap at the edge, as the PDF does.
    overflowWrap: "break-word",
  };
}

let counter = 0;
export function newBlockId(): string {
  counter += 1;
  return `b${Date.now().toString(36)}${counter.toString(36)}`;
}

export function emptyBlock(type: BlockType = "body"): WorkspaceBlock {
  return { id: newBlockId(), type, html: "", box: null, script: "khmer", style: {} };
}

/* ───────── HTML: the same whitelist the server enforces ───────── */

const ALLOWED = new Set(["B", "STRONG", "I", "EM", "U", "BR", "SPAN"]);
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.\s,%]+\))$/i;

export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstChild as HTMLElement;
  const clean = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent || "");
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as HTMLElement;
    const inner = Array.from(el.childNodes).map(clean).join("");
    const tag = el.tagName;
    if (tag === "BR") return "<br>";
    if (tag === "DIV" || tag === "P") return (el.previousSibling ? "<br>" : "") + inner; // Enter inside contentEditable
    if (tag === "FONT") {
      const c = el.getAttribute("color") || "";
      return SAFE_COLOR.test(c) ? `<span style="color: ${c}">${inner}</span>` : inner;
    }
    if (!ALLOWED.has(tag)) return inner;
    if (tag === "SPAN") {
      const styles: string[] = [];
      const color = el.style.color, bg = el.style.backgroundColor;
      if (color && SAFE_COLOR.test(color)) styles.push(`color: ${color}`);
      if (bg && SAFE_COLOR.test(bg)) styles.push(`background-color: ${bg}`);
      if (el.style.fontWeight === "bold" || Number(el.style.fontWeight) >= 600) return `<b>${inner}</b>`;
      if (el.style.fontStyle === "italic") return `<i>${inner}</i>`;
      return styles.length ? `<span style="${styles.join("; ")}">${inner}</span>` : inner;
    }
    const t = tag === "STRONG" ? "b" : tag === "EM" ? "i" : tag.toLowerCase();
    return inner ? `<${t}>${inner}</${t}>` : "";
  };
  return Array.from(root.childNodes).map(clean).join("");
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function textToHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, "<br>");
}

export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html.replace(/<br\s*\/?>/gi, "\n")}</div>`, "text/html");
  return doc.body.textContent || "";
}

/** Use Khmer dictionary segmentation when available; keep a whitespace fallback. */
export function countWords(content: WorkspaceContent | null): number {
  if (!content) return 0;
  const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("km", { granularity: "word" }) : null;
  let n = 0;
  for (const p of content.pages) for (const b of p.blocks) {
    const value = htmlToText(blockHtml(b));
    n += segmenter ? Array.from(segmenter.segment(value)).filter((part) => part.isWordLike).length : value.split(/\s+/).filter(Boolean).length;
  }
  return n;
}

/** A block's text as one html string (a table's cells joined by spaces). */
export const blockHtml = (b: WorkspaceBlock) => (b.type === "table" ? cellHtmls(b.table).join(" ") : b.html);

export function detectScript(text: string): Script {
  const khmer = (text.match(/[ក-៿]/g) || []).length;
  const latin = (text.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  if (khmer && latin) return khmer >= latin * 4 ? "khmer" : latin >= khmer * 4 ? "latin" : "mixed";
  return latin ? "latin" : "khmer";
}

/** Find a block and its page. */
export function locate(content: WorkspaceContent, blockId: string | null) {
  if (!blockId) return null;
  for (const page of content.pages) {
    const i = page.blocks.findIndex((b) => b.id === blockId);
    if (i >= 0) return { page, index: i, block: page.blocks[i] };
  }
  return null;
}

/** Immutable update of one block. */
export function updateBlock(content: WorkspaceContent, blockId: string, fn: (b: WorkspaceBlock) => WorkspaceBlock): WorkspaceContent {
  return {
    ...content,
    pages: content.pages.map((p) =>
      p.blocks.some((b) => b.id === blockId) ? { ...p, blocks: p.blocks.map((b) => (b.id === blockId ? fn(b) : b)) } : p,
    ),
  };
}
