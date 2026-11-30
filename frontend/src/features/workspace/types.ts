/**
 * Files workspace — the contract between the frontend and backend/routes/workspace.py.
 * Every endpoint is under /api/workspace and requires a signed-in user (Bearer token).
 * Folders and files are private to their owner: another user's ids return 404.
 *
 *   GET    /folders                         -> WorkspaceFolder[]          (newest first)
 *   POST   /folders            {name}       -> WorkspaceFolder
 *   PATCH  /folders/{id}       {name}       -> WorkspaceFolder
 *   DELETE /folders/{id}                    -> {status:"ok"}             (deletes its files too)
 *   GET    /folders/{id}/files              -> WorkspaceFile[]            (newest first)
 *   POST   /folders/{id}/documents {name, content} -> WorkspaceFile (written in the editor, e.g. from a template: ready, no original)
 *   POST   /folders/{id}/files  multipart "file" (pdf/png/jpeg/webp)
 *                                           -> WorkspaceFile (status "processing"; transcription runs in the background)
 *   GET    /files/{id}                      -> {file: WorkspaceFile, content: WorkspaceContent | null}
 *   GET    /files/{id}/original             -> the uploaded bytes (fetched with the auth header, shown via a blob URL)
 *   GET    /files/{id}/thumbnail            -> 320px WebP preview of an image file (404 for PDFs)
 *   PATCH  /files/{id}         {name?, folder_id?}            -> WorkspaceFile   (rename / move)
 *   PUT    /files/{id}/content {content, base_version}        -> SaveResult, or 409 if base_version is stale
 *   POST   /files/{id}/transcribe                             -> WorkspaceFile (re-run; status "processing")
 *   POST   /files/{id}/export  {format:"docx"|"pdf"|"md"}     -> {download_url, filename}  (download_url needs the Authorization header; use downloadAuthenticated)
 *   DELETE /files/{id}                      -> {status:"ok"}
 *   POST   /ai/rewrite         {text, instruction?}           -> {text}
 *   POST   /ai/translate       {text, target: "km"|"en"|"fr"|"zh"} -> {text}
 */

export type FileStatus = "processing" | "ready" | "failed";

export interface WorkspaceFolder {
  id: string;
  name: string;
  file_count: number;
  created_at: number; // unix seconds
  updated_at: number;
}

export interface WorkspaceFile {
  id: string;
  folder_id: string;
  name: string; // original filename, renameable
  /** A scan, or "application/vnd.sastra.document" for a document written in the editor (from a template). */
  mime_type: "application/pdf" | "image/png" | "image/jpeg" | "image/webp" | "application/vnd.sastra.document";
  size_bytes: number;
  page_count: number | null; // null until known
  status: FileStatus;
  error: string | null; // human-readable reason when status is "failed"
  progress: { done: number; total: number } | null; // pages transcribed so far while processing
  version: number; // bumped on every successful content save; transcription sets it to 1
  word_count: number;
  /** False for a document written in the editor: no scan to show beside it or to read again. */
  has_original?: boolean;
  /** The owner lets this document and their corrections be used to improve Khmer reading. */
  training_consent?: boolean;
  /** The owner has changed the AI's transcription. */
  corrected?: boolean;
  created_at: number;
  updated_at: number;
}

export type BlockType = "title" | "heading" | "body" | "caption" | "list_item" | "table";
export type Script = "khmer" | "latin" | "mixed";

/**
 * Sizes are CSS px on the printed paper at 96 dpi (1 pt = 4/3 px; A4 is 794 × 1123 px).
 * The editor scales them with the sheet, so the page looks the same at any zoom.
 */
export interface BlockStyle {
  fontFamily?: string; // CSS font-family
  fontSize?: number; // px on paper
  fontWeight?: number; // 400 | 600 | 700
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right" | "justify";
  color?: string; // "#rrggbb"
  highlight?: string | null; // "#rrggbb" or null
  lineHeight?: number; // unitless, e.g. 1.65
  letterSpacing?: number; // percent, e.g. 0
  spacingAfter?: number; // px on paper
  spacingBefore?: number; // px on paper, 0..200
  indent?: number; // left indent, px on paper, 0..400
}

export interface TableCell {
  /** Same inline whitelist as a block's html. "" for covered cells. */
  html: string;
  colspan?: number; // >= 1 (default 1)
  rowspan?: number; // >= 1 (default 1)
  /** A position covered by another cell's colspan/rowspan: not drawn. */
  covered?: boolean;
  /** A header cell: bold on a light shade. */
  header?: boolean;
}

export interface TableData {
  /** A full grid: every row has the same number of cells, covered positions included. Max 100 rows × 20 columns. */
  rows: TableCell[][];
  /** Relative column widths (positive numbers, normalised when drawn). Missing or wrong length = equal widths. */
  colWidths?: number[];
  /** No lines: for laying things out side by side (signatures, label and value). */
  borderless?: boolean;
}

export interface WorkspaceBlock {
  id: string;
  type: BlockType;
  /** Inline HTML. Allowed: b strong i em u br, span with style color / background-color. Sanitised on save. "" for tables. */
  html: string;
  /** Position on the original page, normalised 0..1: [x, y, width, height]. null for blocks added by hand. */
  box: [number, number, number, number] | null;
  /**
   * Free layout (like a slide): where the block sits on the new paper, normalised 0..1 of the
   * paper like a shape's box: [x, y, width, height], the height being the least it takes (longer
   * text makes it taller). Absent or null: the block flows like a document's paragraph.
   */
  frame?: [number, number, number, number] | null;
  script: Script;
  style: BlockStyle;
  /** Present when type is "table". */
  table?: TableData;
  /** Words the OCR wasn't sure it read correctly, highlighted until the user marks them as checked. */
  uncertain?: string[];
}

/**
 * A drawing or a picture on the new paper (not in the original). Drawings sit under the text;
 * pictures (logos, ornaments, uploads) sit over it unless `behind` is set.
 */
export interface Shape {
  id: string;
  kind: "rect" | "ellipse" | "line" | "image";
  /** On the paper, normalised 0..1 of its width / height: [x, y, width, height]. */
  box: [number, number, number, number];
  /** Pictures: the border's colour. */
  stroke: string; // "#rrggbb"
  /** Pictures: the colour of a recolourable element (null keeps its own colours). */
  fill: string | null; // "#rrggbb" or null (none)
  /** Pictures: a border when above 0. */
  strokeWidth: number; // px on paper, 0..20
  /** Lines only: draw from bottom-left to top-right instead of top-left to bottom-right. */
  flip?: boolean;
  /** Pictures: "element:<name>" (built in, see GET /elements) or "asset:<id>" (an upload). */
  src?: string;
  /** Pictures: 0.05..1 (1 when absent). */
  opacity?: number;
  /** Pictures: behind the text, like a watermark or a page frame. */
  behind?: boolean;
  /** Pictures: fill the box exactly (frames, lines) instead of keeping the picture's proportions. */
  stretch?: boolean;
}

/** A built-in element (GET /elements): original artwork shipped with the app. */
export interface ElementInfo {
  name: string;
  category: string;
  km: string;
  en: string;
  /** Paints in one colour that a document can change. */
  recolor: boolean;
  /** Stretches to its box (frames, lines). */
  stretch: boolean;
  /** Share of the page's width it takes when inserted. */
  width: number;
  /** Width / height. */
  aspect: number;
  tags: string;
}

export interface ElementsManifest {
  categories: { id: string; km: string; en: string }[];
  elements: ElementInfo[];
}

/** A picture the owner uploaded (GET /assets): a logo, a signature, a photo. */
export interface WorkspaceAsset {
  id: string;
  name: string;
  mime_type: "image/png" | "image/jpeg";
  width: number;
  height: number;
  size_bytes: number;
  created_at: number;
}

export interface WorkspacePage {
  index: number; // 0-based
  width: number | null; // original size when known (image pixels, or PDF points); null otherwise
  height: number | null;
  blocks: WorkspaceBlock[];
  shapes?: Shape[]; // max 200 per page
}

export type PaperSize = "A3" | "A4" | "A5" | "B5" | "Letter" | "Legal";

export type DocStyleId =
  | "official-state"
  | "ministry-kbach"
  | "royal-gold"
  | "ceremonial-crimson"
  | "modern-corporate"
  | "academic-editorial"
  | "palm-heritage"
  | "stone-stele"
  | "kraing-black";

/** The new paper the document is laid out on. Each original page starts a new sheet. */
export interface Paper {
  size: PaperSize;
  orientation: "portrait" | "landscape";
  margin: number; // mm on every side, 5..40
  style?: DocStyleId;
}

export interface WorkspaceContent {
  pages: WorkspacePage[];
  /** Chosen by the AI to fit the original. Missing on files transcribed earlier: the editor picks one from the original's proportions. */
  paper?: Paper;
}

export interface SaveResult {
  version: number;
  updated_at: number;
  word_count: number;
}
