import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderUp,
  HardDrive,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanText,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { cn, formatConversationDate } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { API_BASE, authHeaders } from "../../config/api";
import { GenerateDocModal } from "../../components/GenerateDocModal";
import { SidebarToggle } from "../../components/SidebarToggle";
import {
  apiErrorMessage,
  useCreateFolderMutation,
  useDeleteFileMutation,
  useDeleteFolderMutation,
  useGetFileQuery,
  useListAllFilesQuery,
  useListFilesQuery,
  useListFoldersQuery,
  useRenameFolderMutation,
  useRetranscribeMutation,
  useSaveContentMutation,
  useUpdateFileMutation,
  useUploadFileMutation,
  useCreateDocumentMutation,
} from "./workspaceApi";
import { TemplateGallery } from "./templates/TemplateGallery";
import type { DocTemplate } from "./templates/catalog";
import { ZoomControls } from "./editor/ZoomControls";
import { clampZoom, computeFitZoom, useElementSize, usePinchZoom, type ZoomMode } from "./editor/zoom";
import type { WorkspaceContent, WorkspaceFile, WorkspaceFolder } from "./types";
import { formatBytes, toIso } from "./format";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { renderPdfPage, usePdfDocument } from "./editor/pdfDoc";
import { useOriginal } from "./editor/useOriginal";

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";
const OK_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const OK_EXT = /\.(pdf|png|jpe?g|webp)$/i;
const isSupported = (f: File) => OK_TYPES.includes(f.type) || OK_EXT.test(f.name);

// ── Drag-and-drop move between folders ──
const DRAG_MIME = "application/x-sastra-file";
const GENDOC_MIME = "application/x-sastra-gendoc";
function startFileDrag(e: React.DragEvent, fileId: string, kind: "file" | "gendoc" = "file") {
  const mime = kind === "gendoc" ? GENDOC_MIME : DRAG_MIME;
  e.dataTransfer.setData(mime, fileId);
  e.dataTransfer.setData("text/plain", fileId);
  e.dataTransfer.effectAllowed = "move";
}
function endFileDrag() {
  /* Drag state is held by the browser's dataTransfer object. */
}

/** Attach a document to the chat composer and go to chat — never auto-sends. */
function attachToChat(file: { id: string; name: string }) {
  navigate({ name: "chat" });
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent("cambo-attach-doc", { detail: { id: file.id, name: file.name } }));
  }, 30);
}

async function downloadOriginalFile(file: WorkspaceFile): Promise<void> {
  const res = await fetch(`${API_BASE}/api/workspace/files/${file.id}/original`, { headers: authHeaders() });
  if (!res.ok) throw new Error(String(res.status));
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type ViewMode = "list" | "grid";
type SortKey = "name-asc" | "name-desc" | "newest" | "oldest" | "size";
type FilterKey = "all" | "ready" | "processing" | "failed" | "images" | "pdfs";

/** A per-browser preference (view mode, sort, page size). Storage can be unavailable. */
function usePref<T extends string | number>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`sastra_files_${key}`);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(`sastra_files_${key}`, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  };
  return [value, set];
}

/**
 * A small popover menu. It closes on Escape or on a click outside its wrapper
 * (the `relative` parent that also holds the button that opened it).
 */
function Popover({ open, onClose, children, className }: { open: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const wrapper = ref.current?.parentElement;
      if (wrapper && !wrapper.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} role="menu" className={cn("absolute z-30 mt-1 min-w-44 rounded-xl border border-line-strong bg-surface p-1 shadow-2xl", className)}>
      {children}
    </div>
  );
}

function MenuItem({ icon: Icon, children, onClick, danger }: { icon: typeof Check; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-khmer text-[13px] transition-colors cursor-pointer",
        danger ? "text-rose-600 dark:text-[#EF6464] hover:bg-[#EF6464]/10" : "text-stone-800 dark:text-[#E2E6DA] hover:bg-raised",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {children}
    </button>
  );
}

/* ───────────────────────── Thumbnails ───────────────────────── */

const thumbCache = new Map<string, string | null>();
const thumbPending = new Map<string, Promise<string | null>>();

/** Short file-type label for the thumbnail badge. */
const DOCUMENT_MIME = "application/vnd.sastra.document";

export function fileTypeLabel(mime: string): string {
  if (mime === "application/pdf") return "PDF";
  if (mime === "image/png") return "PNG";
  if (mime === "image/jpeg") return "JPG";
  if (mime === "image/webp") return "WEBP";
  if (mime === DOCUMENT_MIME) return "DOC";
  return "FILE";
}

/** Render the first PDF page to a small WebP data URL with pdf.js (loaded on demand). */
async function renderPdfThumbnail(fileId: string): Promise<string | null> {
  const res = await fetch(`${API_BASE}/api/workspace/files/${fileId}/original`, { headers: authHeaders() });
  if (!res.ok) return null;
  const bytes = await res.arrayBuffer();
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2, 320 / (base.width || 1)) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL("image/webp", 0.82);
  } finally {
    await task.destroy();
  }
}

function loadThumb(file: WorkspaceFile): Promise<string | null> {
  const cached = thumbCache.get(file.id);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = thumbPending.get(file.id);
  if (pending) return pending;
  if (file.has_original === false) return Promise.resolve(null); // written here: no scan to show
  const job = (file.mime_type === "application/pdf"
    ? renderPdfThumbnail(file.id)
    : fetch(`${API_BASE}/api/workspace/files/${file.id}/thumbnail`, { headers: authHeaders() })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => (blob ? URL.createObjectURL(blob) : null))
  )
    .catch(() => null)
    .then((url) => {
      thumbCache.set(file.id, url);
      thumbPending.delete(file.id);
      return url;
    });
  thumbPending.set(file.id, job);
  return job;
}

function Thumb({ file, className, fit = "contain" }: { file: WorkspaceFile; className?: string; fit?: "contain" | "cover" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null | undefined>(() => thumbCache.get(file.id));

  useEffect(() => {
    if (url !== undefined || !ref.current) return;
    let cancelled = false;
    const load = () => loadThumb(file).then((u) => !cancelled && setUrl(u));
    if (typeof IntersectionObserver === "undefined") {
      void load();
      return () => {
        cancelled = true;
      };
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        void load();
      },
      { rootMargin: "200px" },
    );
    io.observe(ref.current);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [file, url]);

  const Icon = file.mime_type === "application/pdf" ? FileText : FileImage;
  return (
    <div ref={ref} className={cn("relative flex items-center justify-center overflow-hidden bg-basalt", className)}>
      {url ? (
        <img
          src={url}
          alt=""
          className={cn("h-full w-full", fit === "cover" ? "object-cover object-top" : "object-contain")}
          draggable={false}
          onError={() => setUrl(null)}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-1.5 text-stone-600 dark:text-[#A3AA9E]">
          <Icon className="h-7 w-7" aria-hidden="true" />
          <span className="text-[9px] font-semibold uppercase tracking-[0.12em]">{fileTypeLabel(file.mime_type)}</span>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── New document from a template ───────────────────────── */

/** "New document": the templates, and the chosen one made into a document in a folder, then opened. */
function useNewDocument(folderFor: () => Promise<string | null>) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const [createDocument, { isLoading }] = useCreateDocumentMutation();
  const create = async (tpl: DocTemplate, content: WorkspaceContent) => {
    const folderId = await folderFor();
    if (!folderId) return;
    try {
      const doc = await createDocument({ folderId, name: tpl.name[locale === "km" ? "km" : "en"], content }).unwrap();
      setOpen(false);
      navigate({ name: "edit", fileId: doc.id });
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.templateCreateFailed));
    }
  };
  const gallery = open ? (
    <TemplateGallery mode="create" busy={isLoading} onClose={() => setOpen(false)} onCreate={(tpl, content) => void create(tpl, content)} />
  ) : null;
  return { openTemplates: () => setOpen(true), gallery };
}

/** The header button that opens the templates. */
function NewDocumentButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t.files.newDocument}
      title={t.files.templatesIntro}
      className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-gold/50 bg-gold/10 px-2.5 font-khmer text-sm font-medium text-amber-800 transition-colors hover:bg-gold/20 dark:text-gold sm:px-3.5 cursor-pointer"
    >
      <FilePlus2 className="h-4 w-4" />
      <span className="hidden sm:inline">{t.files.newDocument}</span>
    </button>
  );
}

/* ───────────────────────── Content helpers ───────────────────────── */

function stripHtml(html: string): string {
  const withBreaks = html.replace(/<\s*br\s*\/?\s*>/gi, "\n").replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, "\n");
  const doc = new DOMParser().parseFromString(withBreaks, "text/html");
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

function contentToText(content: WorkspaceContent | null): string {
  if (!content) return "";
  const out: string[] = [];
  for (const page of content.pages) {
    for (const block of page.blocks) {
      if (block.type === "table" && block.table) {
        for (const row of block.table.rows) {
          out.push(row.map((c) => stripHtml(c.html)).join(" \t "));
        }
      } else {
        const t = stripHtml(block.html);
        if (t) out.push(t);
      }
    }
  }
  return out.join("\n\n");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Rebuild a minimal content from edited plain text, preserving the paper. */
function textToContent(text: string, base: WorkspaceContent | null): WorkspaceContent {
  const page = base?.pages[0];
  const html = escapeHtml(text).replace(/\n/g, "<br>");
  return {
    paper: base?.paper,
    pages: [
      {
        index: 0,
        width: page?.width ?? null,
        height: page?.height ?? null,
        blocks: [
          {
            id: `b-${Date.now()}`,
            type: "body",
            html,
            box: null,
            script: "mixed",
            style: {},
          },
        ],
      },
    ],
  };
}

/* ───────────────────────── Page ───────────────────────── */

export default function FilesView({ folderId }: { folderId?: string }) {
  const { data: folders, isLoading } = useListFoldersQuery();
  const current = folders?.find((f) => f.id === folderId);

  return (
    <div className="flex h-full min-h-0 flex-col bg-basalt text-stone-900 dark:text-[#F5F3EA]">
      <section className="flex min-h-0 flex-1 flex-col">
        {!folderId ? (
          <FilesHome folders={folders ?? []} loading={isLoading} />
        ) : folderId === "generated" ? (
          <GeneratedFiles />
        ) : current ? (
          <FolderFiles key={current.id} folder={current} />
        ) : (
          <div className="relative flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <SidebarToggle className="absolute left-4 top-4" />
            <FolderOpen className="h-10 w-10 text-amber-700/70 dark:text-[#DFB646]/60" aria-hidden="true" />
            <h1 className="font-heading text-xl font-semibold text-stone-900 dark:text-[#F5F3EA]">Documents</h1>
            <p className="max-w-md font-khmer text-[15px] leading-relaxed text-stone-600 dark:text-[#A3AA9E]">This folder could not be found.</p>
            <button
              type="button"
              onClick={() => navigate({ name: "files" })}
              className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Documents
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────────────────────── Shared bits ───────────────────────── */

function ConfirmBar({ text, yes, no, onYes, onNo }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="relative my-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#EF6464]/40 bg-[#EF6464]/10 p-3" role="alert">
      <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-[#EF6464]" aria-hidden="true" />
      <span className="flex-1 font-khmer text-[13px] text-stone-900 dark:text-[#F5F3EA]">{text}</span>
      <button type="button" onClick={onYes} className="rounded-lg bg-[#EF6464] px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-[#EF6464] cursor-pointer">{yes}</button>
      <button type="button" onClick={onNo} className="rounded-lg border border-line-strong px-3 py-1.5 text-[13px] text-stone-800 dark:text-[#E2E6DA] hover:bg-raised cursor-pointer">{no}</button>
    </div>
  );
}

function BulkBar({
  selectedIds,
  files,
  onClear,
  onDelete,
  currentFolderId,
}: {
  selectedIds: Set<string>;
  files: WorkspaceFile[];
  onClear: () => void;
  onDelete: () => void;
  currentFolderId?: string;
}) {
  const { t } = useTranslation();
  const { data: folders = [] } = useListFoldersQuery();
  const [updateFile] = useUpdateFileMutation();
  const [moveOpen, setMoveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const moveTargets = folders.filter((f) => f.id !== currentFolderId);

  if (selectedIds.size === 0) return null;

  const downloadAll = async () => {
    setBusy(true);
    try {
      for (const f of files) {
        if (selectedIds.has(f.id)) await downloadOriginalFile(f);
      }
    } catch {
      toast.error(t.files.failed);
    } finally {
      setBusy(false);
    }
  };

  const moveAll = async (folderId: string) => {
    setMoveOpen(false);
    setBusy(true);
    try {
      await Promise.all(Array.from(selectedIds).map((id) => updateFile({ id, folder_id: folderId }).unwrap()));
      toast.success("Moved");
      onClear();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFB646]/40 bg-surface px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-[#DFB646]/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-[#DFB646]">{selectedIds.size} selected</span>
        <button type="button" onClick={onClear} className="text-xs text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#F5F3EA] cursor-pointer">Clear</button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={busy} onClick={() => void downloadAll()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 text-xs font-medium text-stone-900 dark:text-[#F5F3EA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer">
          <Download className="h-3.5 w-3.5" />Download
        </button>
        {moveTargets.length > 0 && (
          <div className="relative">
            <button type="button" disabled={busy} onClick={() => setMoveOpen((v) => !v)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 text-xs font-medium text-stone-900 dark:text-[#F5F3EA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer">
              <FolderInput className="h-3.5 w-3.5" />Move<ChevronDown className="h-3 w-3" />
            </button>
            <Popover open={moveOpen} onClose={() => setMoveOpen(false)} className="right-0 top-full">
              {moveTargets.map((f) => (
                <MenuItem key={f.id} icon={Folder} onClick={() => void moveAll(f.id)}>{f.name}</MenuItem>
              ))}
            </Popover>
          </div>
        )}
        <button type="button" disabled={busy} onClick={onDelete} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EF6464]/50 bg-[#EF6464]/10 px-2.5 font-khmer text-xs font-medium text-rose-600 dark:text-[#EF6464] hover:bg-[#EF6464]/20 disabled:opacity-40 cursor-pointer">
          <Trash2 className="h-3.5 w-3.5" />{t.files.deleteSelected} ({selectedIds.size})
        </button>
      </div>
    </div>
  );
}

function Breadcrumb({ folder, label }: { folder?: WorkspaceFolder; label?: string }) {
  const { t } = useTranslation();
  const current = folder?.name ?? label;
  return (
    <div className="mb-3 flex min-w-0 items-center">
      {/* mr-3 offsets the back button's -ml-2, and disappears with the toggle when it's hidden */}
      <SidebarToggle className="mr-3" />
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-stone-600 dark:text-[#A3AA9E]">
        <button
          type="button"
          onClick={() => navigate({ name: "files" })}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 hover:bg-raised hover:text-amber-700 dark:hover:text-[#DFB646] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.files.navMyFiles}</span>
        </button>
        {current && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-stone-400 dark:text-[#5C6655]" />
            <span className="truncate font-medium text-stone-800 dark:text-[#E2E6DA]">{current}</span>
          </>
        )}
      </nav>
    </div>
  );
}

/* ───────────────────────── Home dashboard ───────────────────────── */

/** Backdrops shared with the News page, so the two pages read as one product. */
const HERO_BACKDROPS = [
  "/images/cards/card-history.webp",
  "/images/cards/card-language.webp",
  "/images/cards/card-angkor.webp",
];
const HOME_PAGE_SIZE = 9;
const HOME_FILTERS: FilterKey[] = ["all", "ready", "processing", "failed", "pdfs", "images"];

function matchesFilter(file: WorkspaceFile, filter: FilterKey): boolean {
  if (filter === "ready" || filter === "processing" || filter === "failed") return file.status === filter;
  if (filter === "images") return file.mime_type.startsWith("image/");
  if (filter === "pdfs") return file.mime_type === "application/pdf";
  return true;
}

/** A stable backdrop per document, so the hero doesn't change image on every render. */
function backdropFor(id: string): string {
  let n = 0;
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return HERO_BACKDROPS[n % HERO_BACKDROPS.length];
}

/** "5m ago" for recent changes, a short date after a week. */
function relativeTime(unixSeconds: number, locale: string): string {
  const mins = Math.floor((Date.now() - unixSeconds * 1000) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatConversationDate(toIso(unixSeconds), locale);
}

const stopClick = (e: React.SyntheticEvent) => e.stopPropagation();

const TYPE_BADGE_TONES: Record<string, string> = {
  PDF: "border-rose-400/40 text-rose-200",
  PNG: "border-teal-400/40 text-teal-200",
  JPG: "border-amber-400/40 text-amber-200",
  WEBP: "border-emerald-400/40 text-emerald-200",
  DOC: "border-gold/50 text-amber-200",
};

/** File-type badge drawn over a preview; dark-backed so it reads on white PDF pages too. */
function TypeBadge({ mime }: { mime: string }) {
  const label = fileTypeLabel(mime);
  return (
    <span className={cn("inline-flex items-center rounded-md border bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide backdrop-blur-sm", TYPE_BADGE_TONES[label] ?? "border-white/20 text-stone-200")}>
      {label}
    </span>
  );
}

type HomeDocProps = { file: WorkspaceFile; folderName?: string; locale: string; onOpen: (f: WorkspaceFile) => void };

function usePagesLabel(file: WorkspaceFile): string | null {
  const { t } = useTranslation();
  if (!file.page_count) return null;
  return file.page_count === 1 ? t.files.onePage : fmt(t.files.pagesCount, { n: file.page_count });
}

/* ── Shared pieces of the Documents pages (home and folder), styled after the News page ── */

/** News-style search: a field from `sm` up, an icon that expands into one on phones. */
function HeaderSearch({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  const [expanded, setExpanded] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (expanded) input.current?.focus();
  }, [expanded]);
  const toggle = () => {
    if (expanded) onChange("");
    setExpanded((v) => !v);
  };
  return (
    <div
      className={cn(
        "flex shrink-0 items-center overflow-hidden rounded-xl border transition-all duration-300 ease-in-out sm:w-56 sm:border-line-strong sm:bg-surface xl:w-64",
        expanded ? "w-44 border-gold/50 bg-surface" : "h-9 w-9 border-line-strong bg-surface",
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={expanded ? "Close search" : label}
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center transition-colors sm:pointer-events-none",
          expanded ? "text-amber-700 dark:text-gold" : "text-muted-foreground hover:text-amber-700 dark:hover:text-gold",
        )}
      >
        {expanded ? <X className="h-4 w-4 sm:hidden" /> : <Search className="h-4 w-4" />}
        {expanded && <Search className="hidden h-4 w-4 text-amber-700 dark:text-gold sm:block" />}
      </button>
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={cn(
          "min-w-0 flex-1 bg-transparent pr-2.5 text-sm text-foreground placeholder:font-khmer placeholder:text-muted-foreground focus:outline-none sm:block",
          expanded ? "block" : "hidden",
        )}
      />
    </div>
  );
}

/** Status/type filters as News-style category pills, each with its count. */
function FilterPills({ files, value, onChange }: { files: WorkspaceFile[]; value: FilterKey; onChange: (k: FilterKey) => void }) {
  const { t } = useTranslation();
  const counts = useMemo(() => {
    const out = {} as Record<FilterKey, number>;
    for (const k of HOME_FILTERS) out[k] = files.filter((f) => matchesFilter(f, k)).length;
    return out;
  }, [files]);
  const labels: Record<FilterKey, string> = {
    all: t.files.filterAll,
    ready: t.files.filterReady,
    processing: t.files.filterProcessing,
    failed: t.files.filterFailed,
    images: t.files.filterImages,
    pdfs: t.files.filterPdfs,
  };
  return (
    <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label="Document filters">
      {HOME_FILTERS.filter((k) => k === "all" || counts[k] > 0 || value === k).map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 font-khmer text-xs font-medium transition-all",
            value === k ? "bg-gold text-black shadow-sm" : "border border-line bg-surface/60 text-muted-foreground hover:border-gold/30 hover:text-foreground",
          )}
        >
          {labels[k]}
          <span className={cn("rounded px-1 text-[10px] tabular-nums", value === k ? "bg-black/15" : "bg-raised")}>{counts[k]}</span>
        </button>
      ))}
    </div>
  );
}

/** News-style page numbers; long ranges collapse to first, last and the pages around the current one. */
function Pager({ page, pages, onPage, label }: { page: number; pages: number; onPage: (p: number) => void; label: string }) {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  const shown = Array.from({ length: pages }, (_, i) => i).filter((i) => pages <= 7 || i === 0 || i === pages - 1 || Math.abs(i - page) <= 1);
  const arrow = "flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted-foreground transition-all hover:border-gold/40 hover:text-amber-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:text-gold";
  return (
    <nav className="flex items-center justify-center gap-1.5" aria-label={label}>
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label={t.files.prevPage} className={arrow}>
        <ChevronLeft className="h-4 w-4" />
      </button>
      {shown.map((i, idx) => (
        <span key={i} className="flex items-center gap-1.5">
          {idx > 0 && i - shown[idx - 1] > 1 && <span className="text-xs text-muted-foreground" aria-hidden="true">…</span>}
          <button
            type="button"
            onClick={() => onPage(i)}
            aria-label={fmt(t.files.page, { n: i + 1 })}
            aria-current={page === i ? "page" : undefined}
            className={cn(
              "h-8 min-w-[2rem] rounded-lg px-2 text-xs font-medium tabular-nums transition-all",
              page === i ? "bg-gold text-black" : "border border-line-strong bg-surface text-muted-foreground hover:border-gold/40 hover:text-foreground",
            )}
          >
            {i + 1}
          </button>
        </span>
      ))}
      <button type="button" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label={t.files.nextPage} className={arrow}>
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}

function OverviewRow({ icon: Icon, label, value, iconClass }: { icon: typeof Check; label: string; value: ReactNode; iconClass?: string }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs">
      <span className="inline-flex min-w-0 items-center gap-2 text-muted-foreground">
        <Icon className={cn("h-3.5 w-3.5 shrink-0", iconClass)} aria-hidden="true" />
        <span className="truncate font-khmer">{label}</span>
      </span>
      <span className="shrink-0 font-semibold tabular-nums text-foreground">{value}</span>
    </li>
  );
}

/** Count, storage, transcription progress and status breakdown for a set of documents. */
function OverviewCard({ title, files, children }: { title: string; files: WorkspaceFile[]; children?: ReactNode }) {
  const { t } = useTranslation();
  const total = files.length;
  const ready = files.filter((f) => f.status === "ready").length;
  const processing = files.filter((f) => f.status === "processing").length;
  const failed = files.filter((f) => f.status === "failed").length;
  const size = files.reduce((n, f) => n + f.size_bytes, 0);
  const pct = total ? Math.round((ready / total) * 100) : 0;
  return (
    <div className="rounded-2xl border border-line bg-surface/80 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-foreground">{title}</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
          <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
          {formatBytes(size)}
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="font-heading text-3xl font-bold leading-none text-foreground">{total}</span>
        <span className="text-xs text-muted-foreground">{total === 1 ? "document" : "documents"}</span>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <ScanText className="h-3.5 w-3.5 text-amber-700 dark:text-gold" aria-hidden="true" />
            Transcribed
          </span>
          <span className="font-semibold tabular-nums text-foreground">{pct}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Transcribed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className="mt-3 border-t border-line pt-2">
        {children}
        <OverviewRow icon={Check} label={t.files.filterReady} value={ready} iconClass="text-emerald-600 dark:text-emerald-400" />
        <OverviewRow icon={Loader2} label={t.files.filterProcessing} value={processing} iconClass={cn("text-amber-700 dark:text-gold", processing > 0 && "animate-spin")} />
        {failed > 0 && <OverviewRow icon={AlertTriangle} label={t.files.filterFailed} value={failed} iconClass="text-rose-600 dark:text-rose-400" />}
      </ul>
    </div>
  );
}

/** A folder link that also accepts dragged document cards (dropping moves the file there). */
function FolderTile({ folder, locale, onDropFile, actions }: { folder: WorkspaceFolder; locale: string; onDropFile: (fileId: string) => void; actions?: ReactNode }) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        if (!Array.from(e.dataTransfer.types).includes(DRAG_MIME)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        const fileId = e.dataTransfer.getData(DRAG_MIME);
        if (!fileId) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        onDropFile(fileId);
      }}
      className={cn(
        "group flex items-center rounded-xl border transition-all",
        over ? "border-gold bg-gold/10 ring-2 ring-gold/30" : "border-line bg-surface/60 hover:border-gold/30 hover:bg-surface",
      )}
    >
      <button
        type="button"
        onClick={() => navigate({ name: "files", folderId: folder.id })}
        className={cn("flex min-w-0 flex-1 items-center gap-2.5 p-3 text-left cursor-pointer", actions && "pr-1")}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-amber-800 dark:text-gold">
          <Folder className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-khmer text-[13px] font-medium leading-snug text-foreground transition-colors group-hover:text-amber-700 dark:group-hover:text-gold">{folder.name}</span>
          <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
            {folder.file_count === 1 ? t.files.oneFile : fmt(t.files.filesCount, { n: folder.file_count })} · {formatConversationDate(toIso(folder.updated_at), locale)}
          </span>
        </span>
      </button>
      {actions}
    </div>
  );
}

/* ── Documents ── */

/** The most recently updated document, presented like the News page's featured story. */
function FeaturedDoc({ file, folderName, locale, onOpen }: HomeDocProps) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  const openable = file.status !== "processing";
  const pages = usePagesLabel(file);
  return (
    <article
      onClick={() => openable && !renaming && onOpen(file)}
      className={cn(
        // Always dark: the copy sits on a photo under a black gradient in either theme.
        "dark group relative h-[320px] overflow-hidden rounded-2xl border border-gold/30 bg-surface/80 shadow-lg shadow-gold/5 transition-all duration-300 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10 sm:h-[340px]",
        openable ? "cursor-pointer" : "cursor-default",
      )}
    >
      <img src={backdropFor(file.id)} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/20" />

      {/* The document itself, as a sheet of paper */}
      <div className="pointer-events-none absolute right-8 top-1/2 hidden h-[248px] w-[184px] -translate-y-1/2 rotate-[4deg] overflow-hidden rounded-lg border border-white/25 shadow-2xl shadow-black/70 transition-transform duration-500 group-hover:rotate-[1deg] group-hover:scale-[1.02] xl:block">
        <Thumb file={file} fit="cover" className="h-full w-full" />
      </div>

      <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-black">
          <Clock className="h-3 w-3" />
          Recently updated
        </span>
        <TypeBadge mime={file.mime_type} />
        {file.status !== "ready" && <StatusChip file={file} />}
      </div>

      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 xl:pr-[248px]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-stone-300">
          {folderName && (
            <>
              <span className="inline-flex min-w-0 max-w-[14rem] items-center gap-1 font-medium text-stone-100">
                <Folder className="h-3 w-3 shrink-0" />
                <span className="truncate font-khmer">{folderName}</span>
              </span>
              <span className="text-stone-500">·</span>
            </>
          )}
          <span>{relativeTime(file.updated_at, locale)}</span>
          {pages && (
            <>
              <span className="text-stone-500">·</span>
              <span>{pages}</span>
            </>
          )}
          {file.status === "ready" && (
            <>
              <span className="text-stone-500">·</span>
              <span>{fmt(t.files.wordsCount, { n: file.word_count })}</span>
            </>
          )}
        </div>

        {renaming ? (
          <div className="mt-2 max-w-lg" onClick={stopClick}>
            <RenameInput file={file} onDone={() => setRenaming(false)} />
          </div>
        ) : (
          <h2 title={file.name} className="mt-2 line-clamp-2 break-words font-khmer text-xl font-bold leading-tight text-white transition-colors [overflow-wrap:anywhere] group-hover:text-gold sm:text-2xl">
            {file.name}
          </h2>
        )}
        {file.status === "processing" && (
          <div className="max-w-sm">
            <ProgressBar file={file} />
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2" onClick={stopClick}>
          <button
            type="button"
            disabled={!openable}
            onClick={() => onOpen(file)}
            className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Open Document <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => attachToChat(file)}
            className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-black/40 px-4 py-2 text-sm font-medium text-gold backdrop-blur-sm transition-all hover:bg-gold/15"
          >
            <Sparkles className="h-4 w-4" />
            Attach to Ask AI
          </button>
          <FileMenu
            file={file}
            onRename={() => setRenaming(true)}
            onOpenDetail={onOpen}
            triggerClassName="h-9 w-9 rounded-lg border border-white/30 bg-black/40 text-white backdrop-blur-sm hover:border-gold/50 hover:text-gold"
          />
        </div>
      </div>
    </article>
  );
}

/** Big upload call-to-action, shown where documents would be while there are none. */
function UploadHero({
  title,
  subtitle,
  onUpload,
  secondary,
}: {
  title: string;
  subtitle: string;
  onUpload: () => void;
  secondary?: { label: string; icon: typeof Check; onClick: () => void }[];
}) {
  const { t } = useTranslation();
  return (
    <article
      onClick={onUpload}
      className="group relative h-[320px] cursor-pointer overflow-hidden rounded-2xl border border-gold/30 bg-surface/80 shadow-lg shadow-gold/5 transition-all duration-300 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10 sm:h-[340px]"
    >
      <img src={HERO_BACKDROPS[0]} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/20" />
      <div className="absolute left-4 top-4">
        <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-black">
          <Sparkles className="h-3 w-3" />
          Get started
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
        <p className="font-khmer text-[11px] text-stone-300">{t.files.acceptedTypes}</p>
        <h2 className="mt-2 text-xl font-bold leading-tight text-white transition-colors group-hover:text-gold sm:text-2xl">{title}</h2>
        <p className="mt-1.5 max-w-xl font-khmer text-sm leading-relaxed text-stone-300">{subtitle}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2" onClick={stopClick}>
          <button
            type="button"
            onClick={onUpload}
            className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 font-khmer text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light hover:shadow-md active:scale-[0.98]"
          >
            <Upload className="h-4 w-4" />
            {t.files.upload}
          </button>
          {secondary?.map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-black/40 px-4 py-2 font-khmer text-sm font-medium text-gold backdrop-blur-sm transition-all hover:bg-gold/15"
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}

type DocCardProps = HomeDocProps & {
  /** Selection, for pages with bulk actions. */
  selected?: boolean;
  onToggle?: () => void;
  /** While anything is selected, clicking a card selects it instead of opening it. */
  selecting?: boolean;
};

/** A document card, styled like a News card. */
function DocCard({ file, folderName, locale, onOpen, selected = false, onToggle, selecting = false }: DocCardProps) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  const actions = useFileActions(file);
  const openable = file.status !== "processing";
  const pages = usePagesLabel(file);
  const activate = () => {
    if (renaming) return;
    if (selecting && onToggle) onToggle();
    else if (openable) onOpen(file);
  };
  return (
    <article
      draggable={!renaming}
      onDragStart={(e) => startFileDrag(e, file.id)}
      onDragEnd={endFileDrag}
      onClick={activate}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border bg-surface/80 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-gold/5",
        selected ? "border-gold/70 ring-2 ring-gold/40" : "border-line hover:border-gold/40",
        openable || (selecting && onToggle) ? "cursor-pointer" : "cursor-default",
      )}
    >
      <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-raised">
        <div className="h-full w-full transition-transform duration-500 group-hover:scale-105">
          <Thumb file={file} fit="cover" className="h-full w-full" />
        </div>
        <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-black/25", selected && "bg-gold/10")} />
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          {onToggle && (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/50 backdrop-blur-md" onClick={stopClick}>
              <SelectBox file={file} selected={selected} onToggle={onToggle} />
            </span>
          )}
          <TypeBadge mime={file.mime_type} />
        </div>
        <div className="absolute right-3 top-3" onClick={stopClick}>
          <FileMenu
            file={file}
            onRename={() => setRenaming(true)}
            onOpenDetail={onOpen}
            triggerClassName="h-8 w-8 rounded-lg bg-black/50 text-white backdrop-blur-md hover:bg-black/70"
          />
        </div>
        {folderName && (
          <span className="pointer-events-none absolute bottom-2.5 left-3 inline-flex max-w-[75%] items-center gap-1 text-[11px] font-medium text-white/90">
            <Folder className="h-3 w-3 shrink-0" />
            <span className="truncate font-khmer">{folderName}</span>
          </span>
        )}
        {pages && (
          <span className="pointer-events-none absolute bottom-2.5 right-3 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">{pages}</span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        {renaming ? (
          <div onClick={stopClick}>
            <RenameInput file={file} onDone={() => setRenaming(false)} />
          </div>
        ) : (
          <h3 title={file.name} className="line-clamp-2 break-words font-khmer text-sm font-semibold leading-snug text-foreground transition-colors [overflow-wrap:anywhere] group-hover:text-amber-700 dark:group-hover:text-gold">
            {file.name}
          </h3>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <span>{relativeTime(file.updated_at, locale)}</span>
          {file.status === "ready" && (
            <>
              <span className="text-line-strong">·</span>
              <span>{fmt(t.files.wordsCount, { n: file.word_count })}</span>
            </>
          )}
          <span className="text-line-strong">·</span>
          <span>{formatBytes(file.size_bytes)}</span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <StatusChip file={file} />
          {file.status === "failed" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void actions.retry();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> {t.files.retry}
            </button>
          )}
        </div>
        {file.status === "processing" && <ProgressBar file={file} />}

        <div className="mt-auto flex items-center gap-2 pt-3">
          <button
            type="button"
            disabled={!openable}
            onClick={(e) => {
              e.stopPropagation();
              onOpen(file);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-raised/50 px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:border-gold/50 hover:bg-gold/10 hover:text-amber-700 dark:hover:text-gold disabled:cursor-not-allowed disabled:opacity-40"
          >
            Open <ArrowRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              attachToChat(file);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-medium text-amber-800 transition-all hover:bg-gold/20 dark:text-gold"
          >
            <Sparkles className="h-3 w-3" />
            Ask AI
          </button>
        </div>
      </div>
    </article>
  );
}

function FilesHome({ folders, loading }: { folders: WorkspaceFolder[]; loading: boolean }) {
  const { t, locale } = useTranslation();
  const { data: allFiles, isLoading: filesLoading, refetch } = useListAllFilesQuery();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [createFolder, { isLoading: saving }] = useCreateFolderMutation();
  const [renameFolder] = useRenameFolderMutation();
  const [deleteFolder] = useDeleteFolderMutation();
  const [uploadFile] = useUploadFileMutation();
  const [updateFile] = useUpdateFileMutation();
  const { openTemplates, gallery } = useNewDocument(() => ensureFolderId());

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [page, setPage] = useState(0);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const files = useMemo(() => allFiles ?? [], [allFiles]);
  const folderNames = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files
      .filter((f) => matchesFilter(f, filter))
      .filter((f) => !q || `${f.name} ${folderNames.get(f.folder_id) ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => b.updated_at - a.updated_at);
  }, [files, filter, query, folderNames]);

  const featured = filtered[0] ?? null;
  const recent = filtered.slice(1);
  const pages = Math.max(1, Math.ceil(recent.length / HOME_PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const shown = recent.slice(currentPage * HOME_PAGE_SIZE, (currentPage + 1) * HOME_PAGE_SIZE);

  // Refresh the home list while any document is still transcribing.
  const anyProcessing = files.some((f) => f.status === "processing");
  useEffect(() => {
    if (!anyProcessing) return;
    const timer = window.setInterval(() => void refetch(), 2500);
    return () => window.clearInterval(timer);
  }, [anyProcessing, refetch]);

  const openFile = useCallback((f: WorkspaceFile) => navigate({ name: "edit", fileId: f.id }), []);
  const openCreate = () => {
    setName("");
    setCreating(true);
  };
  const clearFilters = () => {
    setQuery("");
    setFilter("all");
    setPage(0);
  };

  const saveName = async (folder: WorkspaceFolder) => {
    const trimmed = editingName.trim();
    setEditingId(null);
    if (!trimmed || trimmed === folder.name) return;
    try {
      await renameFolder({ id: folder.id, name: trimmed }).unwrap();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };
  const removeFolder = async (id: string) => {
    try {
      await deleteFolder(id).unwrap();
      setConfirmId(null);
      void refetch();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const folder = await createFolder({ name: trimmed }).unwrap();
      setName("");
      setCreating(false);
      navigate({ name: "files", folderId: folder.id });
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  // Upload without a folder: reuse the first folder, or create a default one.
  const ensureFolderId = async (): Promise<string | null> => {
    if (folders[0]) return folders[0].id;
    try {
      const folder = await createFolder({ name: "My Documents" }).unwrap();
      return folder.id;
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
      return null;
    }
  };

  const uploadAll = async (list: FileList | File[]) => {
    const folderId = await ensureFolderId();
    if (!folderId) return;
    let ok = 0;
    for (const file of Array.from(list)) {
      if (!isSupported(file)) {
        toast.error(fmt(t.files.unsupported, { name: file.name }));
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(fmt(t.files.tooBig, { name: file.name }));
        continue;
      }
      setUploading((u) => [...u, file.name]);
      try {
        await uploadFile({ folderId, file }).unwrap();
        ok += 1;
      } catch (err) {
        toast.error(fmt(t.files.uploadFailed, { name: file.name, reason: apiErrorMessage(err, t.files.failed) }));
      } finally {
        setUploading((u) => u.filter((n) => n !== file.name));
      }
    }
    if (ok > 0) toast.success(fmt(t.files.uploaded, { n: ok }));
    void refetch();
  };

  const moveToFolder = async (fileId: string, folderId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file || file.folder_id === folderId) return;
    try {
      await updateFile({ id: fileId, folder_id: folderId }).unwrap();
      toast.success(`Moved to ${folderNames.get(folderId) ?? "folder"}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) void uploadAll(e.dataTransfer.files);
  };

  const hasFiles = files.length > 0;

  return (
    <div
      className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin"
      data-scroll-root
      onDragOver={(e) => {
        if (!isOsFileDrag(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <input ref={fileInput} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => e.target.files && uploadAll(e.target.files).then(() => (e.target.value = ""))} />
      <div className="mx-auto max-w-[1400px] px-3 pb-12 pt-4 sm:px-5 lg:px-6">
        {/* ── Top bar: title + search + actions ── */}
        <header className="flex items-center justify-between gap-3 sm:flex-wrap">
          <div className="flex min-w-0 items-center gap-2.5">
            <SidebarToggle />
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-lg font-bold leading-none text-foreground">Documents</h1>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">Upload, transcribe & manage your files</p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <HeaderSearch
              value={query}
              onChange={(v) => {
                setQuery(v);
                setPage(0);
              }}
              placeholder="Search documents..."
              label="Search documents"
            />
            <button
              type="button"
              onClick={openCreate}
              aria-label={t.files.newFolder}
              title={t.files.newFolder}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-2.5 font-khmer text-sm font-medium text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold xl:px-3.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden xl:inline">{t.files.newFolder}</span>
            </button>
            <NewDocumentButton onClick={openTemplates} />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              aria-label={t.files.upload}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl bg-gold px-2.5 font-khmer text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light hover:shadow-md active:scale-[0.98] sm:px-3.5 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">{t.files.upload}</span>
            </button>
          </div>
        </header>

        {/* ── Filter pills ── */}
        {hasFiles && (
          <FilterPills
            files={files}
            value={filter}
            onChange={(k) => {
              setFilter(k);
              setPage(0);
            }}
          />
        )}

        {/* ── Folder chips (small screens; the sidebar column holds them on desktop) ── */}
        {folders.length > 0 && (
          <nav className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-none lg:hidden" aria-label="Folders">
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => navigate({ name: "files", folderId: f.id })}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface/60 py-1.5 pl-1.5 pr-3 transition-colors hover:border-gold/30 hover:bg-surface cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gold/15 text-amber-800 dark:text-gold">
                  <Folder className="h-3.5 w-3.5" />
                </span>
                <span className="max-w-[10rem] truncate font-khmer text-xs font-medium text-foreground">{f.name}</span>
                <span className="text-[10px] tabular-nums text-muted-foreground">{f.file_count}</span>
              </button>
            ))}
          </nav>
        )}

        <UploadingList names={uploading} />

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,1fr)]">
          {/* ── Left column: featured + recent ── */}
          <div className="min-w-0 space-y-6">
            {filesLoading ? (
              <div className="h-[320px] animate-pulse rounded-2xl border border-line bg-surface/80 sm:h-[340px]" />
            ) : !hasFiles ? (
              <UploadHero
                title="Start your document library"
                subtitle={t.files.subtitle}
                onUpload={() => fileInput.current?.click()}
                secondary={[
                  { label: t.files.newDocument, icon: FilePlus2, onClick: openTemplates },
                  { label: t.files.newFolder, icon: Plus, onClick: openCreate },
                ]}
              />
            ) : featured ? (
              <FeaturedDoc key={featured.id} file={featured} folderName={folderNames.get(featured.folder_id)} locale={locale} onOpen={openFile} />
            ) : (
              <NoMatches onClear={clearFilters} />
            )}

            {shown.length > 0 && (
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="font-heading text-base font-semibold text-foreground">Recent Documents</h2>
                  {pages > 1 && <span className="text-[10px] text-muted-foreground">Page {currentPage + 1}/{pages}</span>}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {shown.map((f) => (
                    <DocCard key={f.id} file={f} folderName={folderNames.get(f.folder_id)} locale={locale} onOpen={openFile} />
                  ))}
                </div>
                <div className="mt-4">
                  <Pager page={currentPage} pages={pages} onPage={setPage} label="Document pages" />
                </div>
              </section>
            )}
          </div>

          {/* ── Right column: overview + folders + generated (sticky) ── */}
          <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start">
            <OverviewCard title="Library" files={files}>
              <OverviewRow icon={Folder} label="Folders" value={folders.length} iconClass="text-amber-700 dark:text-gold" />
            </OverviewCard>

            {/* Folders (on small screens the chip row under the filters replaces this) */}
            <section className={cn(folders.length > 0 && "hidden lg:block")}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-amber-700 dark:text-gold" aria-hidden="true" />
                  <h2 className="font-heading text-base font-semibold text-foreground">Folders</h2>
                  {folders.length > 0 && <span className="text-[10px] text-muted-foreground">{folders.length}</span>}
                </div>
                <button
                  type="button"
                  onClick={openCreate}
                  aria-label={t.files.newFolder}
                  title={t.files.newFolder}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {loading ? (
                <div className="space-y-2">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-[58px] animate-pulse rounded-xl border border-line bg-surface/60" />
                  ))}
                </div>
              ) : folders.length === 0 ? (
                <button
                  type="button"
                  onClick={openCreate}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-dashed border-line-strong bg-surface/40 p-3 text-left text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold cursor-pointer"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-amber-800 dark:text-gold">
                    <Plus className="h-4 w-4" />
                  </span>
                  <span className="font-khmer text-xs">Create your first folder</span>
                </button>
              ) : (
                <ul className="space-y-2">
                  {folders.map((f) => (
                    <li key={f.id} className="relative">
                      <FolderTile
                        folder={f}
                        locale={locale}
                        onDropFile={(fileId) => void moveToFolder(fileId, f.id)}
                        actions={
                          <button
                            type="button"
                            aria-label={`${t.files.folderActions}: ${f.name}`}
                            aria-haspopup="menu"
                            aria-expanded={menuId === f.id}
                            onClick={() => setMenuId(menuId === f.id ? null : f.id)}
                            className="mr-1.5 shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-gold/10 hover:text-amber-700 dark:hover:text-gold cursor-pointer"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        }
                      />
                      <Popover open={menuId === f.id} onClose={() => setMenuId(null)} className="right-0 top-12">
                        <MenuItem icon={Pencil} onClick={() => { setMenuId(null); setEditingId(f.id); setEditingName(f.name); }}>{t.files.rename}</MenuItem>
                        <MenuItem icon={Trash2} danger onClick={() => { setMenuId(null); setConfirmId(f.id); }}>{t.files.delete}</MenuItem>
                      </Popover>
                      {editingId === f.id && (
                        <form onSubmit={(e) => { e.preventDefault(); void saveName(f); }} className="mt-2 flex gap-2">
                          <input
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Escape") setEditingId(null); }}
                            maxLength={120}
                            aria-label={t.files.rename}
                            className="min-w-0 flex-1 rounded-lg border border-gold/50 bg-basalt px-2 py-1 text-sm text-foreground focus:outline-none"
                          />
                          <button type="submit" disabled={!editingName.trim()} className="rounded-lg bg-gold px-2.5 text-sm font-semibold text-black disabled:opacity-50">{t.files.rename}</button>
                        </form>
                      )}
                      {confirmId === f.id && <ConfirmBar text={t.files.deleteFolderConfirm} yes={t.files.delete} no={t.files.cancel} onYes={() => void removeFolder(f.id)} onNo={() => setConfirmId(null)} />}
                    </li>
                  ))}
                </ul>
              )}
              {hasFiles && folders.length > 1 && (
                <p className="mt-2 px-1 text-[10px] text-muted-foreground">Tip: drag a document onto a folder to move it.</p>
              )}
            </section>

            {/* Generated documents */}
            <button
              type="button"
              onClick={() => navigate({ name: "files", folderId: "generated" })}
              className="group block w-full overflow-hidden rounded-2xl border border-gold/30 bg-gradient-to-br from-gold/15 via-surface/80 to-surface/80 p-4 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-lg hover:shadow-gold/5 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/20 text-amber-800 dark:text-gold">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="min-w-0 font-heading text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-amber-700 dark:group-hover:text-gold">
                  {t.files.genDocs.title}
                </span>
              </span>
              <span className="mt-2 line-clamp-2 block font-khmer text-[11px] leading-relaxed text-muted-foreground">{t.files.genDocs.subtitle}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-gold">
                Open <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          </aside>
        </div>

        {/* ── Footer ── */}
        <p className="mt-8 text-center font-khmer text-[10px] text-muted-foreground">
          Drop files anywhere on this page to upload · {t.files.acceptedTypes}
        </p>
      </div>

      {dragging && <DropOverlay />}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in select-none">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setCreating(false); setName(""); }} aria-hidden="true" />
          <form
            onSubmit={submit}
            role="dialog"
            aria-modal="true"
            aria-label="New folder"
            className="relative z-10 w-full max-w-sm rounded-2xl border-2 border-line-strong bg-surface p-5 shadow-2xl animate-scale-in"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold"><Folder className="h-5 w-5" /></span>
              <div>
                <h2 className="font-heading text-base font-semibold text-foreground">New Folder</h2>
                <p className="font-khmer text-[12px] text-muted-foreground">Give your folder a name.</p>
              </div>
            </div>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (setCreating(false), setName(""))}
              maxLength={120}
              placeholder={t.files.folderNamePlaceholder}
              aria-label={t.files.folderNamePlaceholder}
              className="mt-4 w-full rounded-lg border border-line-strong bg-basalt px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-gold/70 focus:outline-none"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" onClick={() => { setCreating(false); setName(""); }} className="rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground hover:text-foreground cursor-pointer">{t.files.cancel}</button>
              <button type="submit" disabled={saving || !name.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3.5 py-1.5 text-[13px] font-semibold text-black disabled:opacity-50 cursor-pointer">{saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{t.files.create}</button>
            </div>
          </form>
        </div>
      )}
      {gallery}
    </div>
  );
}

/** Only files dragged in from the OS start an upload; dragged cards are moves. */
function isOsFileDrag(e: DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes("Files");
}

function DropOverlay() {
  const { t } = useTranslation();
  return (
    <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-gold bg-basalt/80">
      <span className="font-khmer text-lg font-semibold text-amber-700 dark:text-gold">{t.files.dropHere}</span>
    </div>
  );
}

function UploadingList({ names }: { names: string[] }) {
  const { t } = useTranslation();
  if (names.length === 0) return null;
  return (
    <ul className="mt-3 space-y-2">
      {names.map((upName, i) => (
        <li key={`up-${i}-${upName}`} className="flex items-center gap-3 rounded-xl border border-gold/30 bg-surface/80 px-4 py-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-amber-700 dark:text-gold" />
          <span className="min-w-0 flex-1 truncate text-sm text-foreground">{upName}</span>
          <span className="font-khmer text-[12px] text-muted-foreground">{t.files.uploading}</span>
        </li>
      ))}
    </ul>
  );
}

function NoMatches({ onClear }: { onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong py-16 text-center">
      <FileText className="h-8 w-8 text-muted-foreground/50" />
      <p className="mt-3 text-sm text-muted-foreground">No documents match your filters.</p>
      <button type="button" onClick={onClear} className="mt-2 text-sm font-medium text-amber-700 underline underline-offset-2 dark:text-gold cursor-pointer">
        {t.files.genDocs.clearFilters}
      </button>
    </div>
  );
}

/* ───────────────────────── Generated documents (unchanged feature) ───────────────────────── */

type GeneratedDocument = {
  id: string;
  title: string;
  filename: string;
  format: string;
  size_formatted: string;
  created_at: number;
  download_url: string;
};

function GeneratedFiles() {
  const { t } = useTranslation();
  const [view, setView] = usePref<ViewMode>("generated_view", "list");
  const [page, setPage] = useState(0);
  const pageSize = 12;
  const [documents, setDocuments] = useState<GeneratedDocument[]>([]);
  const [search, setSearch] = useState("");
  const [fileFormat, setFileFormat] = useState("all");
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const cancelRenameRef = useRef(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const visibleDocuments = useMemo(() => documents
    .filter((doc) => fileFormat === "all" || doc.format === fileFormat)
    .filter((doc) => `${doc.title} ${doc.filename}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => order === "newest" ? b.created_at - a.created_at : a.created_at - b.created_at),
  [documents, fileFormat, order, search]);
  const pageCount = Math.max(1, Math.ceil(visibleDocuments.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const shownDocuments = visibleDocuments.slice(safePage * pageSize, (safePage + 1) * pageSize);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/api/documents/generated/list`, { headers: authHeaders(), signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load documents (${response.status})`);
        return response.json();
      })
      .then((data: { documents: GeneratedDocument[] }) => setDocuments(data.documents))
      .catch((error) => { if (!controller.signal.aborted) toast.error(String(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const download = async (doc: GeneratedDocument) => {
    try {
      const response = await fetch(`${API_BASE}${doc.download_url}`, { headers: authHeaders() });
      if (!response.ok) throw new Error(`Download failed (${response.status})`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = doc.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      toast.error(String(error));
    }
  };

  const openEditor = async (doc: GeneratedDocument) => {
    setActionId(doc.id);
    try {
      const response = await fetch(`${API_BASE}/api/documents/generated/${doc.id}/edit`, { method: "POST", headers: authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Could not open editor (${response.status})`);
      navigate({ name: "edit", fileId: data.file_id });
    } catch (error) {
      toast.error(String(error));
    } finally {
      setActionId(null);
    }
  };

  const rename = async (doc: GeneratedDocument) => {
    if (cancelRenameRef.current) {
      cancelRenameRef.current = false;
      return;
    }
    const title = renameTitle.trim();
    setRenamingId(null);
    if (!title || title === doc.title) return;
    setActionId(doc.id);
    try {
      const response = await fetch(`${API_BASE}/api/documents/generated/${doc.id}`, {
        method: "PATCH", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ title }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Rename failed (${response.status})`);
      setDocuments((items) => items.map((item) => item.id === doc.id ? data as GeneratedDocument : item));
    } catch (error) {
      toast.error(String(error));
    } finally {
      setActionId(null);
    }
  };

  const remove = async (doc: GeneratedDocument) => {
    setDeletingId(null);
    setActionId(doc.id);
    try {
      const response = await fetch(`${API_BASE}/api/documents/generated/${doc.id}`, { method: "DELETE", headers: authHeaders() });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || `Delete failed (${response.status})`);
      }
      setDocuments((items) => items.filter((item) => item.id !== doc.id));
      toast.success("Document deleted");
    } catch (error) {
      toast.error(String(error));
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-4xl pb-8">
        <Breadcrumb label={t.files.genDocs.title} />
        <div className="space-y-7">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-stone-900 dark:text-[#F5F3EA] sm:text-[28px]">{t.files.genDocs.title}</h1>
            <p className="mt-1 font-khmer text-sm text-stone-600 dark:text-[#A3AA9E]">{t.files.genDocs.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {!loading && <span className="rounded-full border border-line-strong/70 bg-surface/80 px-3 py-1 text-xs font-medium text-stone-700 dark:text-[#C7CEBF]">{documents.length} {t.files.genDocs.saved}</span>}
            <button type="button" onClick={() => setDocModalOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-4 py-2 text-sm font-bold text-[#1b1205] shadow-lg shadow-amber-700/20 transition-transform hover:-translate-y-0.5 cursor-pointer">
              <Plus className="h-4 w-4" />{t.files.genDocs.generate}
            </button>
          </div>
        </header>
        <section aria-label={t.files.genDocs.sectionTitle}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-semibold text-stone-900 dark:text-[#F5F3EA]">{t.files.genDocs.sectionTitle}</h2>
              <p className="text-xs text-stone-600 dark:text-[#A3AA9E]">{loading ? t.files.genDocs.loading : visibleDocuments.length ? `${t.files.genDocs.showing} ${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, visibleDocuments.length)} / ${visibleDocuments.length}` : t.files.genDocs.noneShown}</p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <div className="relative min-w-40 flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500 dark:text-[#7E887A]" />
                <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={t.files.genDocs.searchPlaceholder} aria-label={t.files.genDocs.searchPlaceholder} className="w-full rounded-lg border border-line-strong/70 bg-surface/80 py-2 pl-9 pr-3 text-sm text-stone-900 dark:text-[#F5F3EA] placeholder:text-stone-500 dark:placeholder:text-[#7E887A] focus:border-[#DFB646] focus:outline-none" />
              </div>
              <select value={fileFormat} onChange={(event) => { setFileFormat(event.target.value); setPage(0); }} aria-label={t.files.filter} className="rounded-lg border border-line-strong/70 bg-surface/80 px-3 py-2 text-sm text-stone-800 dark:text-[#E2E6DA] focus:border-[#DFB646] focus:outline-none"><option value="all">{t.files.genDocs.allFormats}</option><option value="pdf">PDF</option><option value="docx">Word</option><option value="md">Markdown</option><option value="csv">CSV</option></select>
              <select value={order} onChange={(event) => { setOrder(event.target.value as typeof order); setPage(0); }} aria-label={t.files.sortBy} className="rounded-lg border border-line-strong/70 bg-surface/80 px-3 py-2 text-sm text-stone-800 dark:text-[#E2E6DA] focus:border-[#DFB646] focus:outline-none"><option value="newest">{t.files.genDocs.newest}</option><option value="oldest">{t.files.genDocs.oldest}</option></select>
              <div className="flex rounded-lg border border-line-strong/70 bg-surface/80 p-0.5" role="group" aria-label={t.files.viewList}>
                {([ ["list", List, t.files.viewList], ["grid", LayoutGrid, t.files.viewGrid] ] as const).map(([mode, Icon, label]) => <button key={mode} type="button" onClick={() => setView(mode)} aria-label={label} aria-pressed={view === mode} className={cn("flex h-8 w-8 items-center justify-center rounded-md transition-colors", view === mode ? "bg-[#DFB646]/15 text-amber-700 dark:text-[#DFB646]" : "text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#F5F3EA]")}><Icon className="h-4 w-4" /></button>)}
              </div>
            </div>
          </div>
          {loading ? <div className="space-y-2" aria-label={t.files.genDocs.loading}>{[0, 1, 2].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-xl border border-line bg-surface/70" />)}</div> : documents.length === 0 ? <p className="rounded-xl border border-dashed border-line-strong p-6 text-sm text-stone-600 dark:text-[#A3AA9E]">{t.files.genDocs.empty}</p> : visibleDocuments.length === 0 ? <div className="rounded-xl border border-dashed border-line-strong p-6 text-center"><p className="text-sm text-stone-700 dark:text-[#C7CEBF]">{t.files.genDocs.noMatches}</p><button type="button" onClick={() => { setSearch(""); setFileFormat("all"); }} className="mt-2 text-sm text-amber-700 dark:text-[#DFB646] underline underline-offset-2">{t.files.genDocs.clearFilters}</button></div> : (
            <ul className={cn(view === "grid" ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "space-y-2")}>
              {shownDocuments.map((doc) => <li key={doc.id} draggable onDragStart={(e) => startFileDrag(e, doc.id, "gendoc")} onDragEnd={endFileDrag} title={t.files.moveTo} className={cn("group rounded-xl border border-line bg-surface/85 p-3 transition-colors hover:border-line-strong hover:bg-raised/70 sm:p-4", view === "grid" && "flex min-h-44 flex-col justify-between")}>
                <div className={cn("flex items-center gap-3 sm:gap-4", view === "grid" && "flex-1 flex-wrap items-start")}>
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DFB646]/20 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]"><FileText className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    {renamingId === doc.id ? <input autoFocus value={renameTitle} onChange={(event) => setRenameTitle(event.target.value)} onBlur={() => void rename(doc)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") { cancelRenameRef.current = true; setRenamingId(null); } }} maxLength={200} aria-label={`Rename ${doc.title}`} className="w-full rounded-lg border border-[#DFB646]/60 bg-basalt px-2 py-1 text-sm text-stone-900 dark:text-[#F5F3EA] focus:outline-none" /> : <p className="line-clamp-2 break-words font-khmer text-[15px] font-semibold leading-relaxed text-stone-900 dark:text-[#F5F3EA]">{doc.title}</p>}
                    <p className="mt-1 text-xs text-stone-600 dark:text-[#A3AA9E]">{doc.format.toUpperCase()} <span aria-hidden="true">·</span> {doc.size_formatted} <span aria-hidden="true">·</span> {new Date(doc.created_at * 1000).toLocaleDateString()}</p>
                  </div>
                  <div className={cn("flex shrink-0 items-center gap-1.5", view === "grid" && "mt-3 w-full justify-end border-t border-line/70 pt-3")}>
                    <button type="button" disabled={actionId === doc.id} onClick={() => void openEditor(doc)} aria-label={`${t.files.genDocs.edit} ${doc.title}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong px-2.5 text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/60 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-50 sm:px-3">{actionId === doc.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}<span className="hidden lg:inline">{t.files.genDocs.edit}</span></button>
                    <button type="button" onClick={() => void download(doc)} aria-label={`${t.files.genDocs.download} ${doc.filename}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong px-2.5 text-amber-700 dark:text-[#DFB646] hover:border-[#DFB646]/60 hover:bg-[#DFB646]/10 sm:px-3"><Download className="h-4 w-4" /><span className="hidden lg:inline">{t.files.genDocs.download}</span></button>
                    <div className="relative">
                      <button type="button" onClick={() => setMenuId(menuId === doc.id ? null : doc.id)} aria-label={`${t.files.moreActions}: ${doc.title}`} aria-expanded={menuId === doc.id} className="flex h-10 w-9 items-center justify-center rounded-lg border border-line-strong text-stone-700 dark:text-[#C7CEBF] hover:text-amber-700 dark:hover:text-[#DFB646]"><MoreVertical className="h-4 w-4" /></button>
                      <Popover open={menuId === doc.id} onClose={() => setMenuId(null)} className="right-0 top-full w-44">
                        <MenuItem icon={Pencil} onClick={() => { setMenuId(null); cancelRenameRef.current = false; setRenameTitle(doc.title); setRenamingId(doc.id); }}>{t.files.genDocs.rename}</MenuItem>
                        <MenuItem icon={Trash2} danger onClick={() => { setMenuId(null); setDeletingId(doc.id); }}>{t.files.genDocs.delete}</MenuItem>
                      </Popover>
                    </div>
                  </div>
                </div>
                {deletingId === doc.id && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm text-stone-800 dark:text-[#E2E6DA]"><span className="mr-auto">{t.files.genDocs.deleteConfirm}</span><button type="button" onClick={() => setDeletingId(null)} className="rounded-lg border border-line-strong px-3 py-1.5 hover:bg-raised">{t.files.genDocs.cancel}</button><button type="button" onClick={() => void remove(doc)} className="rounded-lg bg-[#EF6464] px-3 py-1.5 font-semibold text-white hover:bg-[#EF6464]">{t.files.genDocs.delete}</button></div>}
              </li>)}
            </ul>
          )}
          {!loading && visibleDocuments.length > pageSize && <nav aria-label={t.files.genDocs.sectionTitle} className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-stone-600 dark:text-[#A3AA9E]">
            <span>{fmt(t.files.pageOf, { n: safePage + 1, total: pageCount })}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(safePage - 1)} disabled={safePage === 0} aria-label={t.files.prevPage} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              {Array.from({ length: pageCount }, (_, index) => index).filter((index) => index === 0 || index === pageCount - 1 || Math.abs(index - safePage) <= 1).map((index, position, pages) => <div key={index} className="flex items-center gap-1">{position > 0 && index - pages[position - 1] > 1 && <span className="px-1" aria-hidden="true">…</span>}<button type="button" onClick={() => setPage(index)} aria-label={fmt(t.files.page, { n: index + 1 })} aria-current={index === safePage ? "page" : undefined} className={cn("h-9 min-w-9 rounded-lg px-2", index === safePage ? "bg-[#DFB646] font-semibold text-black" : "border border-line-strong text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/50")}>{index + 1}</button></div>)}
              <button type="button" onClick={() => setPage(safePage + 1)} disabled={safePage === pageCount - 1} aria-label={t.files.nextPage} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </nav>}
        </section>
        </div>
      </div>
      <GenerateDocModal open={docModalOpen} onClose={() => setDocModalOpen(false)} onGenerated={(doc) => setDocuments((items) => [doc as GeneratedDocument, ...items])} />
    </div>
  );
}

/* ───────────────────────── Files in a folder ───────────────────────── */

const PAGE_SIZES = [12, 24, 48];

function FolderFiles({ folder }: { folder: WorkspaceFolder }) {
  const { t, locale } = useTranslation();
  const { openTemplates, gallery } = useNewDocument(async () => folder.id);
  const [polling, setPolling] = useState(0);
  const { data: files, isLoading } = useListFilesQuery(folder.id, { pollingInterval: polling });
  const { data: folders = [] } = useListFoldersQuery();
  const [uploadFile] = useUploadFileMutation();
  const [deleteFolder] = useDeleteFolderMutation();
  const [renameFolder] = useRenameFolderMutation();
  const [deleteFile] = useDeleteFileMutation();
  const [updateFile] = useUpdateFileMutation();

  const [view, setView] = usePref<ViewMode>("view", "grid");
  const [sort, setSortPref] = usePref<SortKey>("sort", "newest");
  const [storedPageSize, setPageSizePref] = usePref<number>("pageSize", PAGE_SIZES[0]);
  const pageSize = PAGE_SIZES.includes(storedPageSize) ? storedPageSize : PAGE_SIZES[0];
  const [filter, setFilterState] = useState<FilterKey>("all");
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<"upload" | "folder" | "sort" | null>(null);
  const [confirm, setConfirm] = useState<"folder" | "selection" | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [folderName, setFolderName] = useState(folder.name);
  const [detail, setDetail] = useState<WorkspaceFile | null>(null);
  const [detailSummarize, setDetailSummarize] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);

  const openDetail = (f: WorkspaceFile) => navigate({ name: "edit", fileId: f.id });
  const openSummarize = (f: WorkspaceFile) => navigate({ name: "edit", fileId: f.id });
  const closeDetail = () => { setDetail(null); setDetailSummarize(false); };

  const setQuery = (v: string) => (setQueryState(v), setPage(0));
  const setFilter = (v: FilterKey) => (setFilterState(v), setPage(0));
  const setSort = (v: SortKey) => (setSortPref(v), setPage(0));
  const setPageSize = (v: number) => (setPageSizePref(v), setPage(0));

  useEffect(() => {
    dirInput.current?.setAttribute("webkitdirectory", "");
  }, []);

  const anyProcessing = !!files?.some((f) => f.status === "processing");
  useEffect(() => {
    setPolling(anyProcessing ? 2000 : 0);
  }, [anyProcessing]);

  const all = useMemo(() => files ?? [], [files]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter((f) => (!q || f.name.toLowerCase().includes(q)) && matchesFilter(f, filter));
    const byName = (a: WorkspaceFile, b: WorkspaceFile) => a.name.localeCompare(b.name, undefined, { numeric: true });
    const cmp: Record<SortKey, (a: WorkspaceFile, b: WorkspaceFile) => number> = {
      "name-asc": byName,
      "name-desc": (a, b) => byName(b, a),
      newest: (a, b) => b.created_at - a.created_at,
      oldest: (a, b) => a.created_at - b.created_at,
      size: (a, b) => b.size_bytes - a.size_bytes,
    };
    return [...list].sort(cmp[sort] ?? cmp.newest);
  }, [all, query, filter, sort]);

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const shown = visible.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const totalSize = all.reduce((n, f) => n + f.size_bytes, 0);
  const lastUpdated = all.reduce((n, f) => Math.max(n, f.updated_at), 0);
  const otherFolders = folders.filter((f) => f.id !== folder.id);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allShownSelected = shown.length > 0 && shown.every((f) => selected.has(f.id));
  const toggleAll = () =>
    setSelected((s) => {
      const next = new Set(s);
      for (const f of shown) {
        if (allShownSelected) next.delete(f.id);
        else next.add(f.id);
      }
      return next;
    });

  const uploadAll = async (list: FileList | File[], fromFolder = false) => {
    let skipped = 0;
    let ok = 0;
    for (const file of Array.from(list)) {
      if (!isSupported(file)) {
        if (fromFolder) skipped += 1;
        else toast.error(fmt(t.files.unsupported, { name: file.name }));
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(fmt(t.files.tooBig, { name: file.name }));
        continue;
      }
      setUploading((u) => [...u, file.name]);
      try {
        await uploadFile({ folderId: folder.id, file }).unwrap();
        ok += 1;
      } catch (err) {
        toast.error(fmt(t.files.uploadFailed, { name: file.name, reason: apiErrorMessage(err, t.files.failed) }));
      } finally {
        setUploading((u) => u.filter((n) => n !== file.name));
      }
    }
    if (skipped) toast(fmt(t.files.skippedFiles, { n: skipped }));
    if (ok > 0) toast.success(fmt(t.files.uploaded, { n: ok }));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) void uploadAll(e.dataTransfer.files);
  };

  const removeFolder = async () => {
    try {
      await deleteFolder(folder.id).unwrap();
      navigate({ name: "files" });
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  const removeSelected = async () => {
    const ids = [...selected];
    setConfirm(null);
    for (const id of ids) {
      try {
        await deleteFile({ id, folderId: folder.id }).unwrap();
      } catch (err) {
        toast.error(apiErrorMessage(err, t.files.failed));
      }
    }
    setSelected(new Set());
  };

  // Dragging one of several selected cards onto a folder moves the whole selection.
  const moveToFolder = async (fileId: string, target: WorkspaceFolder) => {
    const ids = selected.has(fileId) ? [...selected] : [fileId];
    try {
      await Promise.all(ids.map((id) => updateFile({ id, folder_id: target.id }).unwrap()));
      toast.success(ids.length === 1 ? `Moved to ${target.name}` : `Moved ${ids.length} files to ${target.name}`);
      setSelected((s) => {
        const next = new Set(s);
        for (const id of ids) next.delete(id);
        return next;
      });
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  const saveFolderName = async () => {
    setRenaming(false);
    const trimmed = folderName.trim();
    if (!trimmed || trimmed === folder.name) return setFolderName(folder.name);
    try {
      await renameFolder({ id: folder.id, name: trimmed }).unwrap();
    } catch (err) {
      setFolderName(folder.name);
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  const sortLabels: Record<SortKey, string> = {
    "name-asc": t.files.sortNameAsc,
    "name-desc": t.files.sortNameDesc,
    newest: t.files.sortNewest,
    oldest: t.files.sortOldest,
    size: t.files.sortSize,
  };
  const empty = !isLoading && all.length === 0 && uploading.length === 0;
  const closeMenu = () => setMenu(null);
  const summary = [
    folder.file_count === 1 ? t.files.oneFile : fmt(t.files.filesCount, { n: folder.file_count }),
    formatBytes(totalSize),
    lastUpdated ? `Updated ${relativeTime(lastUpdated, locale)}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
        if (!isOsFileDrag(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <input ref={fileInput} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => e.target.files && uploadAll(e.target.files).then(() => (e.target.value = ""))} />
      <input ref={dirInput} type="file" multiple className="hidden" onChange={(e) => e.target.files && uploadAll(e.target.files, true).then(() => (e.target.value = ""))} />

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin" data-scroll-root>
        <div className="mx-auto max-w-[1400px] px-3 pb-12 pt-4 sm:px-5 lg:px-6">
          <Breadcrumb folder={folder} />

          {/* ── Folder header: name + summary, search + actions ── */}
          <header className="flex items-center justify-between gap-3 sm:flex-wrap">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                {renaming ? (
                  <input autoFocus value={folderName} onChange={(e) => setFolderName(e.target.value)} onBlur={saveFolderName} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setFolderName(folder.name); setRenaming(false); } }} maxLength={120} aria-label={t.files.rename} className="w-full max-w-md rounded-lg border border-gold/60 bg-surface px-2.5 py-1 font-khmer text-lg text-foreground focus:outline-none" />
                ) : (
                  <h1 title={folder.name} className="truncate font-khmer text-xl font-bold leading-tight text-foreground sm:text-2xl">{folder.name}</h1>
                )}
                <p className="mt-0.5 truncate font-khmer text-[11px] text-muted-foreground">{summary}</p>
              </div>
            </div>

            <div className="ml-auto flex items-center gap-2">
              {!empty && <HeaderSearch value={query} onChange={setQuery} placeholder={t.files.searchPlaceholder} label={t.files.searchPlaceholder} />}
              <NewDocumentButton onClick={openTemplates} />
              <div className="relative flex shrink-0">
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  aria-label={t.files.upload}
                  className="inline-flex h-9 items-center gap-2 rounded-l-xl bg-gold px-2.5 font-khmer text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light sm:px-3.5 cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.files.upload}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenu(menu === "upload" ? null : "upload")}
                  aria-expanded={menu === "upload"}
                  aria-haspopup="menu"
                  aria-label={t.files.uploadFolder}
                  className="flex h-9 items-center rounded-r-xl border-l border-black/15 bg-gold px-1.5 text-black shadow-sm transition-all hover:bg-gold-light cursor-pointer"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
                <Popover open={menu === "upload"} onClose={closeMenu} className="right-0 top-full">
                  <MenuItem icon={Upload} onClick={() => (closeMenu(), fileInput.current?.click())}>{t.files.upload}</MenuItem>
                  <MenuItem icon={FolderUp} onClick={() => (closeMenu(), dirInput.current?.click())}>{t.files.uploadFolder}</MenuItem>
                </Popover>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenu(menu === "folder" ? null : "folder")}
                  aria-expanded={menu === "folder"}
                  aria-haspopup="menu"
                  aria-label={t.files.folderActions}
                  title={t.files.folderActions}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-line-strong bg-surface text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold cursor-pointer"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                <Popover open={menu === "folder"} onClose={closeMenu} className="right-0 top-full">
                  <MenuItem icon={Pencil} onClick={() => (closeMenu(), setRenaming(true))}>{t.files.rename}</MenuItem>
                  <MenuItem icon={Trash2} danger onClick={() => (closeMenu(), setConfirm("folder"))}>{t.files.delete}</MenuItem>
                </Popover>
              </div>
            </div>
          </header>

          {confirm === "folder" && <ConfirmBar text={t.files.deleteFolderConfirm} yes={t.files.delete} no={t.files.cancel} onYes={removeFolder} onNo={() => setConfirm(null)} />}

          {!empty && all.length > 0 && <FilterPills files={all} value={filter} onChange={setFilter} />}

          <UploadingList names={uploading} />

          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,1fr)]">
            {/* ── Left column: the folder's documents ── */}
            <div className="min-w-0">
              {isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-72 animate-pulse rounded-2xl border border-line bg-surface/80" />
                  ))}
                </div>
              ) : empty ? (
                <UploadHero
                  title="This folder is empty"
                  subtitle={t.files.emptyFolder}
                  onUpload={() => fileInput.current?.click()}
                  secondary={[
                    { label: t.files.newDocument, icon: FilePlus2, onClick: openTemplates },
                    { label: t.files.uploadFolder, icon: FolderUp, onClick: () => dirInput.current?.click() },
                  ]}
                />
              ) : (
                <section>
                  {/* Section bar: select all + count on the left, sort + view on the right */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <label className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface hover:border-gold/50 cursor-pointer" title={t.files.selectAll}>
                        <input type="checkbox" checked={allShownSelected} onChange={toggleAll} aria-label={t.files.selectAll} className="sr-only" />
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded border transition-colors",
                            allShownSelected ? "border-gold bg-gold text-black" : "border-line-strong bg-basalt",
                          )}
                        >
                          {allShownSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                      </label>
                      <h2 className="font-heading text-base font-semibold text-foreground">{t.files.statFiles}</h2>
                      <span className="text-[10px] tabular-nums text-muted-foreground">
                        {visible.length}
                        {pageCount > 1 && ` · Page ${safePage + 1}/${pageCount}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setMenu(menu === "sort" ? null : "sort")}
                          aria-expanded={menu === "sort"}
                          aria-haspopup="menu"
                          aria-label={`${t.files.sortBy}: ${sortLabels[sort] ?? sortLabels.newest}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 font-khmer text-xs text-muted-foreground transition-colors hover:border-gold/50 hover:text-foreground cursor-pointer"
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">{sortLabels[sort] ?? sortLabels.newest}</span>
                          <ChevronDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <Popover open={menu === "sort"} onClose={closeMenu} className="right-0 top-full">
                          {(Object.keys(sortLabels) as SortKey[]).map((k) => (
                            <MenuItem key={k} icon={sort === k ? Check : ArrowDownUp} onClick={() => (setSort(k), closeMenu())}>{sortLabels[k]}</MenuItem>
                          ))}
                        </Popover>
                      </div>
                      <div className="flex rounded-lg border border-line-strong bg-surface p-0.5" role="group" aria-label="View">
                        {([["grid", LayoutGrid, t.files.viewGrid], ["list", List, t.files.viewList]] as const).map(([id, Icon, label]) => (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={view === id}
                            aria-label={label}
                            title={label}
                            onClick={() => setView(id)}
                            className={cn(
                              "flex h-7 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                              view === id ? "bg-gold/20 text-amber-700 dark:text-gold" : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <BulkBar selectedIds={selected} files={visible} onClear={() => setSelected(new Set())} onDelete={() => setConfirm("selection")} currentFolderId={folder.id} />
                  {confirm === "selection" && <ConfirmBar text={fmt(t.files.deleteSelectedConfirm, { n: selected.size })} yes={t.files.delete} no={t.files.cancel} onYes={removeSelected} onNo={() => setConfirm(null)} />}

                  {visible.length === 0 ? (
                    <NoMatches onClear={() => { setQuery(""); setFilter("all"); }} />
                  ) : view === "grid" ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {shown.map((f) => (
                        <DocCard key={f.id} file={f} locale={locale} onOpen={openDetail} selected={selected.has(f.id)} onToggle={() => toggle(f.id)} selecting={selected.size > 0} />
                      ))}
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {shown.map((f) => <FileRow key={f.id} file={f} locale={locale} selected={selected.has(f.id)} onToggle={() => toggle(f.id)} onOpenDetail={openDetail} onSummarize={openSummarize} />)}
                    </ul>
                  )}

                  {visible.length > 0 && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="font-khmer text-[11px] text-muted-foreground">{fmt(t.files.showingRange, { from: safePage * pageSize + 1, to: Math.min(visible.length, (safePage + 1) * pageSize), total: visible.length })}</p>
                      <Pager page={safePage} pages={pageCount} onPage={setPage} label="File pages" />
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        aria-label={fmt(t.files.perPage, { n: pageSize })}
                        className="h-8 rounded-lg border border-line-strong bg-surface px-2 font-khmer text-xs text-muted-foreground focus:border-gold/60 focus:outline-none cursor-pointer"
                      >
                        {PAGE_SIZES.map((n) => <option key={n} value={n}>{fmt(t.files.perPage, { n })}</option>)}
                      </select>
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* ── Right column: folder overview, upload target, other folders (sticky) ── */}
            <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start">
              <OverviewCard title="This folder" files={all}>
                <OverviewRow icon={CalendarDays} label={t.files.statUpdated} value={lastUpdated ? formatConversationDate(toIso(lastUpdated), locale) : "–"} iconClass="text-amber-700 dark:text-gold" />
              </OverviewCard>

              {!empty && (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="group hidden w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-surface/40 px-4 py-6 text-center transition-colors hover:border-gold/60 hover:bg-gold/5 lg:flex cursor-pointer"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/15 text-amber-700 transition-transform group-hover:scale-105 dark:text-gold">
                    <Upload className="h-5 w-5" />
                  </span>
                  <span className="font-khmer text-sm font-medium text-foreground">{t.files.dropHere}</span>
                  <span className="font-khmer text-[10px] leading-relaxed text-muted-foreground">{t.files.acceptedTypes}</span>
                </button>
              )}

              {otherFolders.length > 0 && (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="h-4 w-4 text-amber-700 dark:text-gold" aria-hidden="true" />
                      <h2 className="font-heading text-base font-semibold text-foreground">Other folders</h2>
                    </div>
                    <button type="button" onClick={() => navigate({ name: "files" })} className="text-[11px] font-medium text-amber-700 hover:underline dark:text-gold cursor-pointer">
                      {t.files.navMyFiles}
                    </button>
                  </div>
                  <ul className="space-y-2">
                    {otherFolders.map((f) => (
                      <li key={f.id}>
                        <FolderTile folder={f} locale={locale} onDropFile={(fileId) => void moveToFolder(fileId, f)} />
                      </li>
                    ))}
                  </ul>
                  {all.length > 0 && <p className="mt-2 hidden px-1 text-[10px] text-muted-foreground lg:block">Tip: drag a document onto a folder to move it.</p>}
                </section>
              )}
            </aside>
          </div>
        </div>
      </div>

      {dragging && <DropOverlay />}

      {detail && <DocumentDetail file={detail} autoSummarize={detailSummarize} onClose={closeDetail} />}
      {gallery}
    </div>
  );
}

/* ───────────────────────── One file ───────────────────────── */

function useFileActions(file: WorkspaceFile) {
  const { t } = useTranslation();
  const [deleteFile] = useDeleteFileMutation();
  const [retranscribe] = useRetranscribeMutation();
  const [updateFile] = useUpdateFileMutation();

  const run = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };
  const downloadOriginal = async () => {
    try {
      await downloadOriginalFile(file);
    } catch {
      toast.error(t.files.originalUnavailable);
    }
  };
  return {
    downloadOriginal,
    remove: () => run(deleteFile({ id: file.id, folderId: file.folder_id }).unwrap()),
    retry: () => {
      if (file.status === "ready" && !window.confirm("Re-transcribing replaces the current corrected text. Continue?")) return;
      void run(retranscribe(file.id).unwrap());
    },
    rename: (name: string) => run(updateFile({ id: file.id, name }).unwrap()),
    move: (folderId: string) => run(updateFile({ id: file.id, folder_id: folderId }).unwrap()),
  };
}

function StatusChip({ file }: { file: WorkspaceFile }) {
  const { t } = useTranslation();
  if (file.status === "processing") {
    const done = file.progress?.done ?? 0;
    const total = file.progress?.total ?? 0;
    const queued = done === 0;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DFB646]/40 bg-[#DFB646]/10 px-2 py-0.5 font-khmer text-[11px] font-medium text-amber-700 dark:text-[#DFB646]" title={queued ? "Queued for transcription" : `${done}/${total || "?"}`}>
        <Loader2 className="h-3 w-3 animate-spin" />
        {queued ? "Queued" : total > 1 ? `${pct}%` : t.files.processing}
      </span>
    );
  }
  if (file.status === "failed") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#EF6464]/40 bg-[#EF6464]/10 px-2 py-0.5 font-khmer text-[11px] font-medium text-rose-600 dark:text-[#EF6464]" title={file.error ?? undefined}>
        <AlertTriangle className="h-3 w-3" />
        {t.files.failed}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#4CAF78]/40 bg-[#4CAF78]/10 px-2 py-0.5 font-khmer text-[11px] font-medium text-emerald-700 dark:text-[#4CAF78]">
      <Check className="h-3 w-3" />
      {t.files.ready}
    </span>
  );
}

/** A thin progress bar shown while a document is being transcribed. */
function ProgressBar({ file }: { file: WorkspaceFile }) {
  const done = file.progress?.done ?? 0;
  const total = file.progress?.total ?? 0;
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-line">
      <div
        className={cn("h-full rounded-full bg-[#DFB646] transition-[width] duration-500", total === 0 && "animate-pulse")}
        style={{ width: total > 0 ? `${pct}%` : "35%" }}
      />
    </div>
  );
}

function FileMeta({ file, locale }: { file: WorkspaceFile; locale: string }) {
  const { t } = useTranslation();
  return (
    <span className="block truncate font-khmer text-xs text-stone-600 dark:text-[#A3AA9E]">
      {[
        file.page_count ? (file.page_count === 1 ? t.files.onePage : fmt(t.files.pagesCount, { n: file.page_count })) : null,
        file.status === "ready" ? fmt(t.files.wordsCount, { n: file.word_count }) : null,
        formatBytes(file.size_bytes),
        formatConversationDate(toIso(file.updated_at), locale),
      ].filter(Boolean).join(" · ")}
    </span>
  );
}

function DocMenuItem({ icon: Icon, children, onClick, danger, disabled }: { icon: typeof Check; children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left font-khmer text-[13px] transition-colors cursor-pointer focus:outline-none focus-visible:bg-[#DFB646]/15",
        danger ? "text-rose-600 dark:text-[#EF6464] hover:bg-[#EF6464]/10" : "text-stone-900 dark:text-[#F5F3EA] hover:bg-raised",
        disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="truncate">{children}</span>
    </button>
  );
}

function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-0.5">
      <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-600 dark:text-[#A3AA9E]">{label}</p>
      {children}
    </div>
  );
}

function FileMenu({ file, onRename, onOpenDetail, onSummarize, triggerClassName }: { file: WorkspaceFile; onRename: () => void; onOpenDetail: (f: WorkspaceFile) => void; onSummarize?: (f: WorkspaceFile) => void; triggerClassName?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "retry" | null>(null);
  const [moving, setMoving] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const actions = useFileActions(file);
  const { data: folders } = useListFoldersQuery();
  const otherFolders = (folders ?? []).filter((f) => f.id !== file.folder_id);
  const openable = file.status !== "processing";

  const close = () => {
    setOpen(false);
    setConfirm(null);
    setMoving(false);
  };

  const place = () => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const width = 236;
    const height = Math.min(430, window.innerHeight - 16);
    let left = r.right - width;
    if (left < 8) left = 8;
    if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
    let top = r.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, r.top - height - 6);
    setPos({ top, left });
  };

  const toggle = () => {
    if (open) return close();
    place();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        btnRef.current?.focus();
      }
    };
    const onScroll = () => close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();
  }, [open, confirm, moving]);

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(current - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const retry = () => {
    if (file.status === "failed") {
      close();
      void actions.retry();
    } else {
      setConfirm("retry");
    }
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${t.files.moreActions}: ${file.name}`}
        className={cn(
          "flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFB646]/50 cursor-pointer",
          triggerClassName ?? "h-8 w-8 rounded-lg text-stone-600 dark:text-[#A3AA9E] hover:bg-raised hover:text-stone-900 dark:hover:text-[#F5F3EA]",
        )}
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          tabIndex={-1}
          aria-label={`${t.files.moreActions}: ${file.name}`}
          onKeyDown={onMenuKeyDown}
          style={{ top: pos.top, left: pos.left, width: 236 }}
          className="fixed z-[80] max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-2xl shadow-black/15 dark:shadow-black/60 scrollbar-thin"
        >
          {confirm ? (
            <div className="space-y-2 p-1.5">
              <p className="font-khmer text-[13px] leading-relaxed text-stone-900 dark:text-[#F5F3EA]">{confirm === "delete" ? t.files.deleteFileConfirm : t.files.retranscribeConfirm}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const which = confirm;
                    close();
                    void (which === "delete" ? actions.remove() : actions.retry());
                  }}
                  className={cn("rounded-lg px-3 py-1.5 font-khmer text-[13px] font-semibold cursor-pointer", confirm === "delete" ? "bg-[#EF6464] text-white hover:brightness-110" : "bg-[#DFB646] text-[#1b1205] hover:brightness-110")}
                >
                  {confirm === "delete" ? t.files.delete : t.files.retranscribe}
                </button>
                <button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-line px-3 py-1.5 font-khmer text-[13px] text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">{t.files.cancel}</button>
              </div>
            </div>
          ) : moving ? (
            <div>
              <button type="button" onClick={() => setMoving(false)} className="mb-1 flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-stone-600 dark:text-[#A3AA9E] hover:bg-raised cursor-pointer">
                <ChevronLeft className="h-3.5 w-3.5" /> {t.files.moveTo}
              </button>
              {otherFolders.length === 0 ? (
                <p className="px-2.5 py-2 text-[12px] text-stone-600 dark:text-[#A3AA9E]">No other folders</p>
              ) : (
                otherFolders.map((f) => (
                  <DocMenuItem key={f.id} icon={Folder} onClick={() => { close(); void actions.move(f.id); }}>{f.name}</DocMenuItem>
                ))
              )}
            </div>
          ) : (
            <>
              <MenuGroup label="Document">
                <DocMenuItem icon={Eye} onClick={() => { close(); onOpenDetail(file); }}>Preview document</DocMenuItem>
                <DocMenuItem icon={FileText} disabled={!openable} onClick={() => { close(); navigate({ name: "edit", fileId: file.id }); }}>View / Edit text</DocMenuItem>
              </MenuGroup>
              <div className="my-1 h-px bg-line" />
              <MenuGroup label="AI Actions">
                <DocMenuItem icon={Sparkles} disabled={file.status !== "ready"} onClick={() => { close(); (onSummarize ?? onOpenDetail)(file); }}>Summarize with AI</DocMenuItem>
                <DocMenuItem icon={MessageSquare} onClick={() => { close(); attachToChat(file); }}>Attach to Ask AI</DocMenuItem>
                {file.has_original !== false && <DocMenuItem icon={RefreshCw} onClick={retry}>{t.files.retranscribe}</DocMenuItem>}
              </MenuGroup>
              <div className="my-1 h-px bg-line" />
              <MenuGroup label="Manage">
                <DocMenuItem icon={Pencil} onClick={() => { close(); onRename(); }}>{t.files.rename}</DocMenuItem>
                <DocMenuItem icon={FolderInput} onClick={() => setMoving(true)}>Move to folder</DocMenuItem>
                {file.has_original !== false && <DocMenuItem icon={Download} onClick={() => { close(); void actions.downloadOriginal(); }}>{t.files.downloadOriginal}</DocMenuItem>}
              </MenuGroup>
              <div className="my-1 h-px bg-line" />
              <MenuGroup label="Danger zone">
                <DocMenuItem icon={Trash2} danger onClick={() => setConfirm("delete")}>{t.files.delete}</DocMenuItem>
              </MenuGroup>
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

function RenameInput({ file, onDone }: { file: WorkspaceFile; onDone: () => void }) {
  const { t } = useTranslation();
  const actions = useFileActions(file);
  const [name, setName] = useState(file.name);
  const save = () => {
    onDone();
    const trimmed = name.trim();
    if (trimmed && trimmed !== file.name) void actions.rename(trimmed);
  };
  return (
    <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") onDone(); }} maxLength={200} aria-label={t.files.rename} className="w-full rounded-md border border-[#DFB646]/60 bg-basalt px-2 py-0.5 text-[15px] text-stone-900 dark:text-[#F5F3EA] focus:outline-none" />
  );
}

type ItemProps = {
  file: WorkspaceFile;
  locale: string;
  selected: boolean;
  onToggle: () => void;
  onOpenDetail: (f: WorkspaceFile) => void;
  onSummarize?: (f: WorkspaceFile) => void;
  folderName?: string;
};

/** Compact checkbox: always visible in list view, revealed on hover in cards. */
function SelectBox({ file, selected, onToggle, className }: { file: WorkspaceFile; selected: boolean; onToggle: () => void; className?: string }) {
  return (
    <label
      className={cn("relative flex h-5 w-5 items-center justify-center rounded-md cursor-pointer", className)}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        aria-label={file.name}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "flex h-4 w-4 items-center justify-center rounded border transition-colors",
          selected
            ? "border-[#DFB646] bg-[#DFB646] text-[#111510]"
            : "border-line-strong bg-basalt hover:border-[#DFB646]/70",
        )}
      >
        {selected && <Check className="h-3 w-3 stroke-[3]" />}
      </span>
    </label>
  );
}

function FileRow({ file, locale, selected, onToggle, onOpenDetail, onSummarize, folderName }: ItemProps) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  const openable = file.status !== "processing";
  const open = () => onOpenDetail(file);
  return (
    <li draggable onDragStart={(e) => startFileDrag(e, file.id)} onDragEnd={endFileDrag} title={t.files.moveTo} className={cn("group flex items-center gap-3 rounded-2xl border px-3 py-2.5 shadow-sm transition-colors duration-150 cursor-grab active:cursor-grabbing", selected ? "border-gold/60 bg-gold/5 ring-1 ring-gold/30" : "border-line bg-surface/80 hover:border-gold/40 hover:bg-raised")}>
      <SelectBox file={file} selected={selected} onToggle={onToggle} />
      <button type="button" tabIndex={-1} aria-hidden="true" disabled={!openable} onClick={open} className="shrink-0 cursor-pointer disabled:cursor-default">
        <Thumb file={file} className="h-11 w-14 rounded-md border border-line sm:h-12 sm:w-16" />
      </button>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <RenameInput file={file} onDone={() => setRenaming(false)} />
        ) : (
          <button type="button" disabled={!openable} onClick={open} title={file.name} className="block max-w-full truncate text-left font-khmer text-[14px] font-medium text-stone-900 dark:text-[#F5F3EA] transition-colors group-hover:text-amber-700 dark:group-hover:text-[#DFB646] disabled:cursor-default cursor-pointer">{file.name}</button>
        )}
        <FileMeta file={file} locale={locale} />
      </div>
      {folderName && (
        <span className="hidden max-w-[9rem] items-center gap-1 truncate rounded-md border border-line bg-raised px-1.5 py-0.5 text-[10px] text-stone-600 dark:text-[#A3AA9E] sm:inline-flex">
          <Folder className="h-3 w-3 shrink-0" /> <span className="truncate">{folderName}</span>
        </span>
      )}
      <StatusChip file={file} />
      <div className="hidden items-center gap-1 md:flex">
        <button type="button" onClick={() => navigate({ name: "edit", fileId: file.id })} disabled={!openable} title="View Text" aria-label="View Text" className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 dark:text-[#A3AA9E] transition-colors hover:bg-raised hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer"><FileText className="h-4 w-4" /></button>
        <button type="button" onClick={() => attachToChat(file)} title="Ask AI" aria-label="Ask AI" className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 dark:text-[#A3AA9E] transition-colors hover:bg-raised hover:text-amber-700 dark:hover:text-[#DFB646] cursor-pointer"><Sparkles className="h-4 w-4" /></button>
      </div>
      <FileMenu file={file} onRename={() => setRenaming(true)} onOpenDetail={onOpenDetail} onSummarize={onSummarize} />
    </li>
  );
}

/* ───────────────────────── Document details (preview + editable text) ───────────────────────── */

function PdfPreview({ doc, page, widthPx }: { doc: PDFDocumentProxy; page: number; widthPx: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [aspect, setAspect] = useState(1.414);
  useEffect(() => {
    let cancel: (() => void) | null = null;
    let stopped = false;
    const canvas = ref.current;
    if (!canvas) return;
    const width = Math.min(2200, Math.max(400, Math.round(widthPx)));
    const id = window.setTimeout(async () => {
      if (stopped || !ref.current) return;
      const job = await renderPdfPage(doc, page, canvas, width);
      cancel = job.cancel;
      if (stopped) return job.cancel();
      setAspect(job.aspect);
      await job.done;
    }, 60);
    return () => { stopped = true; window.clearTimeout(id); cancel?.(); };
  }, [doc, page, widthPx]);
  return (
    <div className="mx-auto w-fit min-w-full flex justify-center">
      <div className="relative shrink-0 rounded-md bg-white shadow-xl shadow-black/25 ring-1 ring-black/10 dark:shadow-black/50 dark:ring-white/10" style={{ width: widthPx, aspectRatio: `1 / ${aspect}` }}>
        <canvas ref={ref} className="block h-full w-full rounded-md" />
      </div>
    </div>
  );
}

function DocumentDetail({ file, onClose, autoSummarize }: { file: WorkspaceFile; onClose: () => void; autoSummarize?: boolean }) {
  const { t } = useTranslation();
  const { data, isLoading, error } = useGetFileQuery(file.id);
  const [saveContent, { isLoading: saving }] = useSaveContentMutation();
  const [retranscribe, { isLoading: transcribing }] = useRetranscribeMutation();
  const [text, setText] = useState("");
  const [summary, setSummary] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const original = useOriginal(file.id, true);
  const initialText = useRef<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit-width");
  const [customZoom, setCustomZoom] = useState(1);
  const [previewEl, setPreviewEl] = useState<HTMLDivElement | null>(null);
  const previewSize = useElementSize(previewEl);
  const [imgAspect, setImgAspect] = useState<number>(1.414);
  const [page, setPage] = useState(0);
  const [split, setSplit] = useState(50);
  const splitRef = useRef<HTMLDivElement>(null);
  const resizing = useRef(false);

  const effectiveZoom = useMemo(() => {
    if (zoomMode === "custom") return customZoom;
    return computeFitZoom(previewSize.width, previewSize.height, 794, Math.round(794 * imgAspect), zoomMode, { x: 24, y: 24 });
  }, [zoomMode, customZoom, previewSize.width, previewSize.height, imgAspect]);
  const effectiveZoomRef = useRef(effectiveZoom);
  effectiveZoomRef.current = effectiveZoom;
  const onPinch = useCallback((factor: number) => {
    setZoomMode("custom");
    setCustomZoom(clampZoom(effectiveZoomRef.current * factor));
  }, []);
  usePinchZoom(previewEl, onPinch, true);
  const previewWidth = previewSize.width > 0 || zoomMode === "custom" ? Math.round(794 * effectiveZoom) : 700;

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!resizing.current || !splitRef.current) return;
      const rect = splitRef.current.getBoundingClientRect();
      if (rect.width === 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplit(Math.min(75, Math.max(25, pct)));
    };
    const up = () => {
      resizing.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  const startResize = () => {
    resizing.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Could not copy text");
    }
  };

  const content = data?.content ?? null;
  const current = data?.file ?? file;
  const isPdf = current.mime_type === "application/pdf";
  const pdf = usePdfDocument(isPdf ? original.bytes : null);
  const numPages = pdf.doc?.numPages ?? (current.page_count && current.page_count > 0 ? current.page_count : 0);

  useEffect(() => {
    if (initialText.current === null && content) {
      initialText.current = contentToText(content);
      setText(initialText.current);
    }
  }, [content]);

  const dirty = initialText.current !== null && text !== initialText.current;

  const save = async () => {
    try {
      await saveContent({ id: file.id, content: textToContent(text, content), base_version: current.version }).unwrap();
      initialText.current = text;
      toast.success("Saved");
    } catch (err) {
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  const downloadText = () => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${current.name.replace(/\.[^.]+$/, "")}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const summarize = useCallback(async () => {
    if (!text.trim() || summarizing) return;
    setSummarizing(true);
    setSummary("");
    try {
      const res = await fetch(`${API_BASE}/api/ask`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ question: `Summarize this document in a few clear sentences: "${current.name}".\n\n${text.slice(0, 6000)}` }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Could not summarize.");
      setSummary(data.answer || "");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not summarize.");
    } finally {
      setSummarizing(false);
    }
  }, [text, summarizing, current.name]);

  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoSummarize || autoRan.current) return;
    if (text.trim() && !summarizing && !summary) {
      autoRan.current = true;
      void summarize();
    }
  }, [autoSummarize, text, summarizing, summary, summarize]);

  const attach = () => {
    attachToChat(current);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in select-none">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className={cn(
        "relative z-10 flex w-full flex-col overflow-hidden border border-line bg-panel shadow-2xl",
        fullscreen ? "h-screen max-h-none max-w-none rounded-none" : "h-[92vh] max-h-[860px] max-w-6xl rounded-xl",
      )}>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface p-3.5 sm:px-5 shrink-0">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DFB646]/30 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]"><FileText className="h-4 w-4" /></span>
            <div className="min-w-0">
              <h2 className="truncate font-heading text-sm font-semibold text-stone-900 dark:text-[#F5F3EA]">{current.name}</h2>
              <p className="text-[11px] text-stone-600 dark:text-[#A3AA9E]">{current.mime_type.split("/")[1]?.toUpperCase()} · {formatBytes(current.size_bytes)} · {current.status === "ready" ? t.files.ready : current.status}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setFullscreen((v) => !v)} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} title={fullscreen ? "Exit fullscreen" : "Fullscreen"} className="hidden h-8 w-8 items-center justify-center rounded-lg border border-line bg-raised text-stone-600 dark:text-[#A3AA9E] transition-colors hover:text-amber-700 dark:hover:text-[#DFB646] sm:flex cursor-pointer">
              <Maximize2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={attach} className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#DFB646]/50 bg-[#DFB646]/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-[#DFB646] hover:bg-[#DFB646]/20 transition cursor-pointer"><Sparkles className="h-3.5 w-3.5" />Attach to Ask AI</button>
            <button type="button" onClick={onClose} aria-label={t.settings.close} className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-raised text-stone-600 dark:text-[#A3AA9E] hover:text-amber-700 dark:hover:text-[#DFB646] hover:border-[#DFB646]/60 transition-all cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        </div>

        {/* Body */}
        <div ref={splitRef} className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Original preview */}
          <div style={{ flexBasis: `${split}%` }} className="relative flex min-h-0 min-w-0 flex-col border-b border-line bg-basalt lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-1.5 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-stone-600 dark:text-[#A3AA9E]">Original</span>
              <div className="flex items-center gap-1.5">
                {isPdf && pdf.doc && numPages > 1 && (
                  <div className="flex items-center gap-0.5 rounded-md border border-line bg-raised">
                    <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} aria-label="Previous page" className="flex h-6 w-6 items-center justify-center text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#F5F3EA] disabled:opacity-40 cursor-pointer"><ChevronLeft className="h-3.5 w-3.5" /></button>
                    <span className="px-1.5 text-[10px] text-stone-900 dark:text-[#F5F3EA]">{page + 1} / {numPages}</span>
                    <button type="button" disabled={page >= numPages - 1} onClick={() => setPage((p) => Math.min(numPages - 1, p + 1))} aria-label="Next page" className="flex h-6 w-6 items-center justify-center text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#F5F3EA] disabled:opacity-40 cursor-pointer"><ChevronRight className="h-3.5 w-3.5" /></button>
                  </div>
                )}
                {((isPdf && pdf.doc) || (!isPdf && original.url)) && (
                  <ZoomControls
                    mode={zoomMode}
                    effectiveZoom={effectiveZoom}
                    onMode={setZoomMode}
                    onZoom={setCustomZoom}
                    labels={{
                      zoomIn: t.files.zoomIn,
                      zoomOut: t.files.zoomOut,
                      zoomLevel: t.files.zoomLevel,
                      fitWidth: t.files.zoomFitWidth,
                      fitPage: t.files.zoomFitPage,
                      actualSize: t.files.zoomActualSize,
                    }}
                    menuDirection="down"
                    compact
                  />
                )}
              </div>
            </div>
            <div ref={setPreviewEl} className="min-h-0 flex-1 overflow-auto bg-[#ECE8DF] p-3 dark:bg-[#161B14] scrollbar-thin">
              {isPdf ? (
                pdf.error || original.error ? (
                  <div className="flex h-full items-center justify-center text-sm text-stone-600 dark:text-[#A3AA9E]">Preview unavailable</div>
                ) : pdf.doc ? (
                  <PdfPreview doc={pdf.doc} page={page} widthPx={previewWidth} />
                ) : (
                  <div className="flex h-full items-center justify-center text-stone-600 dark:text-[#A3AA9E]"><Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-[#DFB646]" /></div>
                )
              ) : original.url ? (
                <div className="mx-auto flex w-fit min-w-full justify-center">
                  <img
                    src={original.url}
                    alt={current.name}
                    onLoad={(e) => {
                      const im = e.currentTarget;
                      if (im.naturalWidth > 0) setImgAspect(im.naturalHeight / im.naturalWidth);
                    }}
                    style={previewSize.width > 0 || zoomMode === "custom" ? { width: previewWidth } : undefined}
                    className={cn(
                      "shrink-0 rounded-lg border border-line object-contain shadow-md",
                      previewSize.width === 0 && zoomMode !== "custom" && "max-h-full max-w-full",
                    )}
                  />
                </div>
              ) : original.error ? (
                <div className="flex h-full items-center justify-center text-sm text-stone-600 dark:text-[#A3AA9E]">Preview unavailable</div>
              ) : (
                <div className="flex h-full items-center justify-center text-stone-600 dark:text-[#A3AA9E]">
                  <Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-[#DFB646]" />
                </div>
              )}
            </div>
          </div>

          {/* Resize handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            onPointerDown={startResize}
            className="hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-surface transition-colors hover:bg-[#DFB646]/30 lg:flex"
          >
            <span className="h-8 w-0.5 rounded-full bg-line" />
          </div>

          {/* Extracted text */}
          <div className="flex min-h-0 flex-1 flex-col bg-panel">
            <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-600 dark:text-[#A3AA9E]"><ScanText className="h-3.5 w-3.5 text-amber-700 dark:text-[#DFB646]" />Extracted Text</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => void copyText()} disabled={!text.trim()} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-stone-900 dark:text-[#F5F3EA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer"><Copy className="h-3 w-3" />Copy</button>
                <button type="button" onClick={() => void summarize()} disabled={!text.trim() || summarizing} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-stone-900 dark:text-[#F5F3EA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer">{summarizing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}Summarize</button>
                <button type="button" onClick={downloadText} disabled={!text.trim()} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-stone-900 dark:text-[#F5F3EA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer"><Download className="h-3 w-3" />.txt</button>
              </div>
            </div>

            {error ? (
              <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-rose-600 dark:text-[#EF6464]">Could not load this document.</div>
            ) : isLoading ? (
              <div className="flex flex-1 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-[#DFB646]" /></div>
            ) : current.status === "processing" ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-stone-600 dark:text-[#A3AA9E]"><Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-[#DFB646]" />Transcribing with AI…</div>
            ) : (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="No text extracted yet. Click Transcribe to run AI transcription."
                className="min-h-0 flex-1 resize-none bg-transparent p-3 font-khmer text-sm leading-relaxed text-stone-900 dark:text-[#F5F3EA] placeholder:text-stone-500 dark:placeholder:text-[#A3AA9E] focus:outline-none scrollbar-thin"
              />
            )}

            {summary && (
              <div className="border-t border-line bg-[#DFB646]/5 p-3 shrink-0">
                <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-[#DFB646]"><Sparkles className="h-3 w-3" />AI Summary</p>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-stone-900 dark:text-[#F5F3EA]">{summary}</p>
              </div>
            )}

            {/* Footer actions */}
            <div className="flex items-center justify-between gap-2 border-t border-line p-2.5 shrink-0">
              <button type="button" onClick={() => void retranscribe(file.id).unwrap().catch((e) => toast.error(apiErrorMessage(e, t.files.failed)))} disabled={transcribing} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-stone-900 dark:text-[#F5F3EA] hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer">{transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}Transcribe</button>
              <div className="flex items-center gap-2">
                {dirty && <span className="text-[11px] text-amber-700 dark:text-[#DFB646]">Unsaved</span>}
                <button type="button" onClick={() => void save()} disabled={!dirty || saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#DFB646] px-4 py-1.5 text-xs font-semibold text-[#1b1205] hover:brightness-110 disabled:opacity-40 cursor-pointer">{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Save</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
