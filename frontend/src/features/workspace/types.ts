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
 *   POST   /folders/{id}/files  multipart "file" (pdf/png/jpeg/webp)
 *                                           -> WorkspaceFile (status "processing"; transcription runs in the background)
 *   GET    /files/{id}                      -> {file: WorkspaceFile, content: WorkspaceContent | null}
 *   GET    /files/{id}/original             -> the uploaded bytes (fetched with the auth header, shown via a blob URL)
 *   PATCH  /files/{id}         {name?, folder_id?}            -> WorkspaceFile   (rename / move)
 *   PUT    /files/{id}/content {content, base_version}        -> SaveResult, or 409 if base_version is stale
 *   POST   /files/{id}/transcribe                             -> WorkspaceFile (re-run; status "processing")
 *   POST   /files/{id}/export  {format:"docx"|"pdf"|"md"}     -> {download_url, filename}  (download_url is public, like generated documents)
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
  mime_type: "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
  size_bytes: number;
  page_count: number | null; // null until known
  status: FileStatus;
  error: string | null; // human-readable reason when status is "failed"
  progress: { done: number; total: number } | null; // pages transcribed so far while processing
  version: number; // bumped on every successful content save; transcription sets it to 1
  word_count: number;
  created_at: number;
  updated_at: number;
}

export type BlockType = "title" | "heading" | "body" | "caption" | "list_item";
export type Script = "khmer" | "latin" | "mixed";

export interface BlockStyle {
  fontFamily?: string; // CSS font-family
  fontSize?: number; // px
  fontWeight?: number; // 400 | 600 | 700
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right" | "justify";
  color?: string; // "#rrggbb"
  highlight?: string | null; // "#rrggbb" or null
  lineHeight?: number; // unitless, e.g. 1.65
  letterSpacing?: number; // percent, e.g. 0
  spacingAfter?: number; // px
}

export interface WorkspaceBlock {
  id: string;
  type: BlockType;
  /** Inline HTML. Allowed: b strong i em u br, span with style color / background-color. Sanitised on save. */
  html: string;
  /** Position on the original page, normalised 0..1: [x, y, width, height]. null for blocks added by hand. */
  box: [number, number, number, number] | null;
  script: Script;
  style: BlockStyle;
}

export interface WorkspacePage {
  index: number; // 0-based
  width: number | null; // original pixel size when known (images); null for PDF pages
  height: number | null;
  blocks: WorkspaceBlock[];
}

export interface WorkspaceContent {
  pages: WorkspacePage[];
}

export interface SaveResult {
  version: number;
  updated_at: number;
  word_count: number;
}
