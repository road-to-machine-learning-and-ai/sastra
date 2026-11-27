import type { CSSProperties } from "react";
import { KHMER_FONT_PRESETS } from "../../../data/fonts";
import type { BlockStyle, BlockType, Script, WorkspaceBlock, WorkspaceContent } from "../types";

/** Style each block type starts with (mirrors the backend's transcription defaults). */
export const TYPE_DEFAULTS: Record<BlockType, BlockStyle> = {
  title: { fontSize: 26, fontWeight: 700, italic: false, lineHeight: 1.4 },
  heading: { fontSize: 20, fontWeight: 600, italic: false, lineHeight: 1.5 },
  body: { fontSize: 15, fontWeight: 400, italic: false, lineHeight: 1.65 },
  caption: { fontSize: 13, fontWeight: 400, italic: true, lineHeight: 1.6 },
  list_item: { fontSize: 15, fontWeight: 400, italic: false, lineHeight: 1.65 },
};

export const BLOCK_TYPES: BlockType[] = ["title", "heading", "body", "caption", "list_item"];

export const FONT_OPTIONS: { label: string; css: string }[] = [
  ...KHMER_FONT_PRESETS.map((f) => ({ label: f.nameEn, css: f.cssFamily })),
  { label: "Inter", css: '"Inter", sans-serif' },
  { label: "Georgia", css: 'Georgia, "Times New Roman", serif' },
];

export const HIGHLIGHTS = ["#FDE68A", "#BBF7D0", "#FBCFE8", "#BFDBFE"];

/** The block's look on the edited page. `zoom` is applied by the page container. */
export function blockCss(block: WorkspaceBlock): CSSProperties {
  const s = { ...TYPE_DEFAULTS[block.type], ...block.style };
  return {
    fontFamily: s.fontFamily || "var(--font-khmer)",
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    fontStyle: s.italic ? "italic" : undefined,
    textDecoration: s.underline ? "underline" : undefined,
    textAlign: s.align,
    color: s.color || "#262624",
    backgroundColor: s.highlight || undefined,
    lineHeight: s.lineHeight,
    letterSpacing: s.letterSpacing ? `${s.letterSpacing / 100}em` : undefined,
    marginBottom: s.spacingAfter ?? (block.type === "title" ? 10 : 8),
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

/** Words: whitespace-separated runs (Khmer separates phrases with spaces). */
export function countWords(content: WorkspaceContent | null): number {
  if (!content) return 0;
  let n = 0;
  for (const p of content.pages) for (const b of p.blocks) n += htmlToText(b.html).split(/\s+/).filter(Boolean).length;
  return n;
}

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
    pages: content.pages.map((p) =>
      p.blocks.some((b) => b.id === blockId) ? { ...p, blocks: p.blocks.map((b) => (b.id === blockId ? fn(b) : b)) } : p,
    ),
  };
}
