import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileImage,
  FileText,
  Filter,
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
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { cn, formatConversationDate } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { API_BASE, authHeaders } from "../../config/api";
import { GenerateDocModal } from "../../components/GenerateDocModal";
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
} from "./workspaceApi";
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
export function fileTypeLabel(mime: string): string {
  if (mime === "application/pdf") return "PDF";
  if (mime === "image/png") return "PNG";
  if (mime === "image/jpeg") return "JPG";
  if (mime === "image/webp") return "WEBP";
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

function Thumb({ file, className }: { file: WorkspaceFile; className?: string }) {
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
          className="h-full w-full object-contain"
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
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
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

function StatCard({ icon: Icon, value, label, tone, pulse }: { icon: typeof Check; value: string; label: string; tone?: "success" | "gold"; pulse?: boolean }) {
  const toneClass =
    tone === "success"
      ? "border-[#4CAF78]/30 bg-[#4CAF78]/10 text-emerald-700 dark:text-[#4CAF78]"
      : tone === "gold"
        ? "border-[#DFB646]/30 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]"
        : "border-line bg-raised text-amber-700 dark:text-[#DFB646]";
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface p-3.5 transition-colors hover:border-[#DFB646]/30">
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border", toneClass)}>
        <Icon className={cn("h-5 w-5", pulse && "animate-pulse")} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-heading text-lg font-bold leading-none text-stone-900 dark:text-[#F5F3EA]">{value}</p>
        <p className="mt-1 truncate font-khmer text-[11px] text-stone-600 dark:text-[#A3AA9E]">{label}</p>
      </div>
    </div>
  );
}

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
    <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px] text-stone-600 dark:text-[#A3AA9E]">
      <button
        type="button"
        onClick={() => navigate({ name: "files" })}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 hover:bg-raised hover:text-amber-700 dark:hover:text-[#DFB646] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.files.navMyFiles}</span>
      </button>
      {current && (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-stone-400 dark:text-[#5C6655]" />
          <span className="truncate font-medium text-stone-800 dark:text-[#E2E6DA]">{current}</span>
        </>
      )}
    </nav>
  );
}

/* ───────────────────────── Home dashboard ───────────────────────── */

function FilesHome({ folders, loading }: { folders: WorkspaceFolder[]; loading: boolean }) {
  const { t, locale } = useTranslation();
  const { data: allFiles, refetch } = useListAllFilesQuery();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [createFolder, { isLoading: saving }] = useCreateFolderMutation();
  const [renameFolder] = useRenameFolderMutation();
  const [deleteFolder] = useDeleteFolderMutation();
  const [uploadFile] = useUploadFileMutation();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const files = useMemo(() => allFiles ?? [], [allFiles]);
  const stats = useMemo(
    () => ({
      total: files.length,
      folders: folders.length,
      transcribed: files.filter((f) => f.status === "ready").length,
      processing: files.filter((f) => f.status === "processing").length,
    }),
    [files, folders],
  );

  // Refresh the home list while any document is still transcribing.
  const anyProcessing = stats.processing > 0;
  useEffect(() => {
    if (!anyProcessing) return;
    const timer = window.setInterval(() => void refetch(), 2500);
    return () => window.clearInterval(timer);
  }, [anyProcessing, refetch]);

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

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) void uploadAll(e.dataTransfer.files);
  };

  const createButton = (
    <button
      type="button"
      onClick={() => {
        setName("");
        setCreating(true);
      }}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 font-khmer text-sm font-semibold text-stone-900 dark:text-[#F5F3EA] transition-colors hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] cursor-pointer whitespace-nowrap"
    >
      <Plus className="h-4 w-4" />
      {t.files.newFolder}
    </button>
  );
  const uploadButton = (
    <button
      type="button"
      onClick={() => fileInput.current?.click()}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#DFB646] px-4 font-khmer text-sm font-bold text-[#1b1205] transition hover:brightness-110 cursor-pointer whitespace-nowrap"
    >
      <Upload className="h-4 w-4" />
      {t.files.upload}
    </button>
  );

  return (
    <div
      className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin"
      data-scroll-root
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <input ref={fileInput} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => e.target.files && uploadAll(e.target.files).then(() => (e.target.value = ""))} />
      <div className="mx-auto max-w-[1600px] px-6 py-6 lg:px-8">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-amber-700 dark:text-[#DFB646]">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="font-heading text-xl font-semibold tracking-tight text-stone-900 dark:text-[#F5F3EA] sm:text-2xl">Documents</h1>
              <p className="mt-0.5 truncate font-khmer text-[13px] text-stone-600 dark:text-[#A3AA9E]">Upload, transcribe with AI, and manage your files in one place.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {createButton}
            {uploadButton}
          </div>
        </header>

        {/* Stats */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <StatCard icon={FileText} value={String(stats.total)} label="Total Documents" />
          <StatCard icon={Folder} value={String(stats.folders)} label="Total Folders" />
          <StatCard icon={ScanText} value={String(stats.transcribed)} label="Transcribed" tone="success" />
          <StatCard icon={Loader2} value={String(stats.processing)} label="Processing" tone={stats.processing > 0 ? "gold" : undefined} pulse={stats.processing > 0} />
        </div>

        {uploading.length > 0 && (
          <ul className="mt-3 space-y-2">
            {uploading.map((name, i) => (
              <li key={`up-${i}-${name}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface/70 px-4 py-2.5">
                <Loader2 className="h-4 w-4 animate-spin text-amber-700 dark:text-[#DFB646]" />
                <span className="min-w-0 flex-1 truncate text-sm text-stone-800 dark:text-[#E2E6DA]">{name}</span>
                <span className="font-khmer text-[12px] text-stone-600 dark:text-[#A3AA9E]">{t.files.uploading}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Folders */}
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-heading text-base font-semibold text-stone-900 dark:text-[#F5F3EA]">Folders</h2>
            {folders.length > 0 && <span className="text-xs text-stone-600 dark:text-[#A3AA9E]">{folders.length}</span>}
          </div>
          {loading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl border border-line bg-surface" />)}</div>
          ) : folders.length === 0 ? (
            <button
              type="button"
              onClick={() => { setName(""); setCreating(true); }}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-line bg-surface px-6 py-7 text-stone-600 dark:text-[#A3AA9E] transition-colors hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] cursor-pointer"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-raised text-amber-700 dark:text-[#DFB646]"><Plus className="h-4 w-4" /></span>
              <span className="font-khmer text-sm">Create your first folder</span>
            </button>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {folders.map((f) => (
                <li key={f.id} className="relative rounded-xl border border-line bg-surface transition-colors hover:border-[#DFB646]/40 hover:bg-raised">
                  <button type="button" onClick={() => navigate({ name: "files", folderId: f.id })} className="group flex w-full items-center gap-3 rounded-xl p-4 pr-12 text-left cursor-pointer">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#DFB646]/30 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]"><Folder className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-khmer text-[15px] font-medium text-stone-900 dark:text-[#F5F3EA] group-hover:text-amber-700 dark:group-hover:text-[#DFB646] transition-colors">{f.name}</span>
                      <span className="block text-xs text-stone-600 dark:text-[#A3AA9E]">{f.file_count === 1 ? t.files.oneFile : fmt(t.files.filesCount, { n: f.file_count })} · {formatConversationDate(toIso(f.updated_at), locale)}</span>
                    </span>
                  </button>
                  <button type="button" aria-label={`${t.files.folderActions}: ${f.name}`} aria-haspopup="menu" aria-expanded={menuId === f.id} onClick={() => setMenuId(menuId === f.id ? null : f.id)} className="absolute right-3 top-5 rounded-lg p-1.5 text-stone-600 dark:text-[#A3AA9E] hover:bg-[#DFB646]/10 hover:text-amber-700 dark:hover:text-[#DFB646] cursor-pointer"><MoreVertical className="h-5 w-5" /></button>
                  <Popover open={menuId === f.id} onClose={() => setMenuId(null)} className="right-2 top-12">
                    <MenuItem icon={Pencil} onClick={() => { setMenuId(null); setEditingId(f.id); setEditingName(f.name); }}>Rename</MenuItem>
                    <MenuItem icon={Trash2} danger onClick={() => { setMenuId(null); setConfirmId(f.id); }}>Delete</MenuItem>
                  </Popover>
                  {editingId === f.id && <form onSubmit={(e) => { e.preventDefault(); void saveName(f); }} className="flex gap-2 px-3 pb-3"><input autoFocus value={editingName} onChange={(e) => setEditingName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setEditingId(null); }} maxLength={120} aria-label={t.files.rename} className="min-w-0 flex-1 rounded-lg border border-[#DFB646]/50 bg-basalt px-2 py-1 text-sm text-stone-900 dark:text-[#F5F3EA] focus:outline-none" /><button type="submit" disabled={!editingName.trim()} className="rounded-lg bg-[#DFB646] px-2 text-sm text-black disabled:opacity-50">{t.files.rename}</button></form>}
                  {confirmId === f.id && <div className="px-3 pb-2"><ConfirmBar text={t.files.deleteFolderConfirm} yes={t.files.delete} no={t.files.cancel} onYes={() => void removeFolder(f.id)} onNo={() => setConfirmId(null)} /></div>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Generated Documents shortcut */}
        <section className="mt-6">
          <button
            type="button"
            onClick={() => navigate({ name: "files", folderId: "generated" })}
            className="group flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-[#DFB646]/50 hover:bg-raised cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DFB646]/30 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-heading text-[15px] font-semibold text-stone-900 dark:text-[#F5F3EA] group-hover:text-amber-700 dark:group-hover:text-[#DFB646] transition-colors">
                  {t.files.genDocs.title}
                </p>
                <p className="mt-0.5 truncate font-khmer text-xs text-stone-600 dark:text-[#A3AA9E]">
                  {t.files.genDocs.subtitle}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-600 dark:text-[#A3AA9E] transition-transform group-hover:translate-x-0.5 group-hover:text-amber-700 dark:group-hover:text-[#DFB646]" />
          </button>
        </section>


      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-[#DFB646] bg-basalt/80">
          <span className="font-khmer text-lg font-semibold text-amber-700 dark:text-[#DFB646]">{t.files.dropHere}</span>
        </div>
      )}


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
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFB646]/30 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]"><Folder className="h-5 w-5" /></span>
              <div>
                <h2 className="font-heading text-base font-semibold text-stone-900 dark:text-[#F5F3EA]">New Folder</h2>
                <p className="font-khmer text-[12px] text-stone-600 dark:text-[#A3AA9E]">Give your folder a name.</p>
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
              className="mt-4 w-full rounded-lg border border-line-strong bg-basalt px-3 py-2 text-sm text-stone-900 dark:text-[#F5F3EA] placeholder:text-stone-500 dark:placeholder:text-[#7E887A] focus:border-[#DFB646]/70 focus:outline-none"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" onClick={() => { setCreating(false); setName(""); }} className="rounded-lg px-3 py-1.5 text-[13px] text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#E2E6DA] cursor-pointer">{t.files.cancel}</button>
              <button type="submit" disabled={saving || !name.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#DFB646] px-3.5 py-1.5 text-[13px] font-semibold text-black disabled:opacity-50 cursor-pointer">{saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{t.files.create}</button>
            </div>
          </form>
        </div>
      )}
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

function FolderFiles({ folder }: { folder: WorkspaceFolder }) {
  const { t, locale } = useTranslation();
  const [polling, setPolling] = useState(0);
  const { data: files, isLoading } = useListFilesQuery(folder.id, { pollingInterval: polling });
  const [uploadFile] = useUploadFileMutation();
  const [deleteFolder] = useDeleteFolderMutation();
  const [renameFolder] = useRenameFolderMutation();
  const [deleteFile] = useDeleteFileMutation();

  const [view, setView] = usePref<ViewMode>("view", "list");
  const [sort, setSortPref] = usePref<SortKey>("sort", "newest");
  const [perPage, setPerPagePref] = usePref<number>("perPage", 10);
  const [filter, setFilterState] = useState<FilterKey>("all");
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<"upload" | "folder" | "sort" | "filter" | null>(null);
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
  const setPerPage = (v: number) => (setPerPagePref(v), setPage(0));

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
    const list = all.filter((f) => {
      if (q && !f.name.toLowerCase().includes(q)) return false;
      if (filter === "ready" || filter === "processing" || filter === "failed") return f.status === filter;
      if (filter === "images") return f.mime_type !== "application/pdf";
      if (filter === "pdfs") return f.mime_type === "application/pdf";
      return true;
    });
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

  const pageCount = Math.max(1, Math.ceil(visible.length / perPage));
  const safePage = Math.min(page, pageCount - 1);
  const shown = visible.slice(safePage * perPage, safePage * perPage + perPage);

  const totalSize = all.reduce((n, f) => n + f.size_bytes, 0);
  const lastUpdated = all.reduce((n, f) => Math.max(n, f.updated_at), 0);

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
  const filterLabels: Record<FilterKey, string> = {
    all: t.files.filterAll,
    ready: t.files.filterReady,
    processing: t.files.filterProcessing,
    failed: t.files.filterFailed,
    images: t.files.filterImages,
    pdfs: t.files.filterPdfs,
  };
  const empty = !isLoading && all.length === 0 && uploading.length === 0;
  const closeMenu = () => setMenu(null);

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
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
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
          <Breadcrumb folder={folder} />
          {/* ── Folder header ── */}
          <header className="relative pb-4">
            <div className="relative flex flex-wrap items-start gap-3">
              <FolderOpen className="mt-0.5 h-9 w-9 shrink-0 text-amber-700 dark:text-[#DFB646]" aria-hidden="true" />
              <div className="min-w-[11rem] flex-1">
                {renaming ? (
                  <input autoFocus value={folderName} onChange={(e) => setFolderName(e.target.value)} onBlur={saveFolderName} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setFolderName(folder.name); setRenaming(false); } }} maxLength={120} aria-label={t.files.rename} className="w-full max-w-md rounded-lg border border-[#DFB646]/60 bg-surface px-2.5 py-1 font-heading text-xl text-stone-900 dark:text-[#F5F3EA] focus:outline-none" />
                ) : (
                  <h1 className="truncate font-heading text-2xl font-semibold text-stone-900 dark:text-[#F5F3EA]">{folder.name}</h1>
                )}
                <p className="font-khmer text-[13px] text-stone-600 dark:text-[#A3AA9E]">{folder.file_count === 1 ? t.files.oneFile : fmt(t.files.filesCount, { n: folder.file_count })}</p>
              </div>

              <div className="relative flex shrink-0">
                <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2 rounded-l-xl bg-[#DFB646] px-4 py-2.5 font-khmer text-sm font-semibold text-black hover:brightness-110 transition cursor-pointer">
                  <Upload className="h-4 w-4" />{t.files.upload}
                </button>
                <button type="button" onClick={() => setMenu(menu === "upload" ? null : "upload")} aria-expanded={menu === "upload"} aria-haspopup="menu" aria-label={t.files.uploadFolder} className="rounded-r-xl border-l border-black/20 bg-[#DFB646] px-2 text-black hover:brightness-110 cursor-pointer"><ChevronDown className="h-4 w-4" /></button>
                <Popover open={menu === "upload"} onClose={closeMenu} className="right-0 top-full">
                  <MenuItem icon={Upload} onClick={() => (closeMenu(), fileInput.current?.click())}>{t.files.upload}</MenuItem>
                  <MenuItem icon={FolderUp} onClick={() => (closeMenu(), dirInput.current?.click())}>{t.files.uploadFolder}</MenuItem>
                </Popover>
              </div>
              <div className="relative">
                <button type="button" onClick={() => setMenu(menu === "folder" ? null : "folder")} aria-expanded={menu === "folder"} aria-haspopup="menu" aria-label={t.files.folderActions} title={t.files.folderActions} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface/80 text-stone-700 dark:text-[#C7CEBF] hover:text-amber-700 dark:hover:text-[#DFB646] cursor-pointer"><MoreVertical className="h-4 w-4" /></button>
                <Popover open={menu === "folder"} onClose={closeMenu} className="right-0 top-full">
                  <MenuItem icon={Pencil} onClick={() => (closeMenu(), setRenaming(true))}>{t.files.rename}</MenuItem>
                  <MenuItem icon={Trash2} danger onClick={() => (closeMenu(), setConfirm("folder"))}>{t.files.delete}</MenuItem>
                </Popover>
              </div>
            </div>

            {confirm === "folder" && <ConfirmBar text={t.files.deleteFolderConfirm} yes={t.files.delete} no={t.files.cancel} onYes={removeFolder} onNo={() => setConfirm(null)} />}

            {!empty && (
              <div className="mt-4 grid max-w-3xl grid-cols-3 gap-2 sm:gap-3">
                <StatCard icon={FileImage} value={String(all.length)} label={all.length === 1 && t.files.statFiles === "Files" ? "File" : t.files.statFiles} />
                <StatCard icon={HardDrive} value={formatBytes(totalSize)} label={t.files.statSize} />
                <StatCard icon={CalendarDays} value={lastUpdated ? formatConversationDate(toIso(lastUpdated), locale) : "–"} label={t.files.statUpdated} />
              </div>
            )}
          </header>

          <div className="pb-4">
            {empty ? (
              <button type="button" onClick={() => fileInput.current?.click()} className="group flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line-strong bg-surface/40 px-6 py-16 text-center transition-colors hover:border-[#DFB646]/60 hover:bg-surface cursor-pointer">
                <span className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#DFB646]/30 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646] transition-transform group-hover:scale-105"><Upload className="h-7 w-7" aria-hidden="true" /></span>
                <span className="font-khmer text-[15px] font-medium text-stone-800 dark:text-[#E2E6DA]">{t.files.emptyFolder}</span>
                <span className="text-[13px] text-stone-500 dark:text-[#7E887A]">{t.files.acceptedTypes}</span>
              </button>
            ) : (
              <>
                {/* ── Toolbar ── */}
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface/60 p-2">
                  <label className="relative flex h-9 w-9 items-center justify-center rounded-lg hover:bg-raised cursor-pointer" title={t.files.selectAll}>
                    <input type="checkbox" checked={allShownSelected} onChange={toggleAll} aria-label={t.files.selectAll} className="sr-only" />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded border transition-colors",
                        allShownSelected
                          ? "border-[#DFB646] bg-[#DFB646] text-[#111510]"
                          : "border-line-strong bg-basalt hover:border-[#DFB646]/70",
                      )}
                    >
                      {allShownSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </label>
                  <div className="flex rounded-lg border border-line bg-basalt/70 dark:bg-[#111510]/40 p-0.5">
                    {([["grid", LayoutGrid, t.files.viewGrid], ["list", List, t.files.viewList]] as const).map(([id, Icon, label]) => (
                      <button key={id} type="button" aria-pressed={view === id} aria-label={label} title={label} onClick={() => setView(id)} className={cn("flex h-8 w-9 items-center justify-center rounded-md transition-colors cursor-pointer", view === id ? "bg-[#DFB646]/20 text-amber-700 dark:text-[#DFB646]" : "text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#F5F3EA]")}><Icon className="h-4 w-4" /></button>
                    ))}
                  </div>
                  <div className="relative min-w-[10rem] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500 dark:text-[#7E887A]" aria-hidden="true" />
                    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.files.searchPlaceholder} aria-label={t.files.searchPlaceholder} className="h-9 w-full rounded-lg border border-line bg-basalt/70 dark:bg-[#111510]/40 pl-8 pr-3 text-base sm:text-sm text-stone-900 dark:text-[#F5F3EA] placeholder:font-khmer placeholder:text-stone-500 dark:placeholder:text-[#7E887A] focus:border-[#DFB646]/60 focus:outline-none" />
                  </div>

                  <div className="relative">
                    <button type="button" onClick={() => setMenu(menu === "sort" ? null : "sort")} aria-expanded={menu === "sort"} aria-haspopup="menu" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-basalt/70 dark:bg-[#111510]/40 px-3 font-khmer text-[13px] text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/50 cursor-pointer">
                      <ArrowDownUp className="h-4 w-4 text-stone-600 dark:text-[#A3AA9E]" aria-hidden="true" /><span className="hidden sm:inline">{t.files.sortBy}:</span> {sortLabels[sort] ?? sortLabels.newest}<ChevronDown className="h-3.5 w-3.5 text-stone-600 dark:text-[#A3AA9E]" aria-hidden="true" />
                    </button>
                    <Popover open={menu === "sort"} onClose={closeMenu} className="right-0 top-full">
                      {(Object.keys(sortLabels) as SortKey[]).map((k) => <MenuItem key={k} icon={sort === k ? Check : ArrowDownUp} onClick={() => (setSort(k), closeMenu())}>{sortLabels[k]}</MenuItem>)}
                    </Popover>
                  </div>
                  <div className="relative">
                    <button type="button" onClick={() => setMenu(menu === "filter" ? null : "filter")} aria-expanded={menu === "filter"} aria-haspopup="menu" className={cn("inline-flex h-9 items-center gap-2 rounded-lg border px-3 font-khmer text-[13px] cursor-pointer", filter === "all" ? "border-line bg-basalt/70 dark:bg-[#111510]/40 text-stone-800 dark:text-[#E2E6DA] hover:border-[#DFB646]/50" : "border-[#DFB646]/60 bg-[#DFB646]/10 text-amber-700 dark:text-[#DFB646]")}>
                      <Filter className="h-4 w-4" aria-hidden="true" />{filter === "all" ? t.files.filter : filterLabels[filter]}
                    </button>
                    <Popover open={menu === "filter"} onClose={closeMenu} className="right-0 top-full">
                      {(Object.keys(filterLabels) as FilterKey[]).map((k) => <MenuItem key={k} icon={filter === k ? Check : Filter} onClick={() => (setFilter(k), closeMenu())}>{filterLabels[k]}</MenuItem>)}
                    </Popover>
                  </div>
                </div>

                <BulkBar selectedIds={selected} files={visible} onClear={() => setSelected(new Set())} onDelete={() => setConfirm("selection")} currentFolderId={folder.id} />

                {confirm === "selection" && <ConfirmBar text={fmt(t.files.deleteSelectedConfirm, { n: selected.size })} yes={t.files.delete} no={t.files.cancel} onYes={removeSelected} onNo={() => setConfirm(null)} />}

                {uploading.length > 0 && (
                  <ul className="mb-2 space-y-2">
                    {uploading.map((name, i) => (
                      <li key={`up-${i}-${name}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface/70 px-4 py-3">
                        <Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-[#DFB646]" />
                        <span className="min-w-0 flex-1 truncate text-sm text-stone-800 dark:text-[#E2E6DA]">{name}</span>
                        <span className="font-khmer text-[13px] text-stone-600 dark:text-[#A3AA9E]">{t.files.uploading}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {visible.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="font-khmer text-sm text-stone-600 dark:text-[#A3AA9E]">{isLoading ? t.files.loading : t.files.noMatches}</p>
                    {!isLoading && (query || filter !== "all") && <button type="button" onClick={() => { setQuery(""); setFilter("all"); }} className="mt-2 text-sm text-amber-700 dark:text-[#DFB646] underline underline-offset-2 cursor-pointer">{t.files.genDocs.clearFilters}</button>}
                  </div>
                ) : view === "grid" ? (
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,280px))] max-sm:grid-cols-1 gap-4">
                    {shown.map((f) => <FileCard key={f.id} file={f} locale={locale} selected={selected.has(f.id)} onToggle={() => toggle(f.id)} onOpenDetail={openDetail} onSummarize={openSummarize} />)}
                  </ul>
                ) : (
                  <ul className="space-y-2">
                    {shown.map((f) => <FileRow key={f.id} file={f} locale={locale} selected={selected.has(f.id)} onToggle={() => toggle(f.id)} onOpenDetail={openDetail} onSummarize={openSummarize} />)}
                  </ul>
                )}

                {visible.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                    <p className="font-khmer text-[13px] text-stone-600 dark:text-[#A3AA9E]">{fmt(t.files.showingRange, { from: safePage * perPage + 1, to: Math.min(visible.length, (safePage + 1) * perPage), total: visible.length })}</p>
                    <span className="flex-1" />
                    {pageCount > 1 && (
                      <nav className="flex items-center gap-1">
                        <button type="button" onClick={() => setPage(safePage - 1)} disabled={safePage === 0} aria-label={t.files.prevPage} className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-700 dark:text-[#C7CEBF] hover:bg-raised disabled:opacity-30 cursor-pointer"><ChevronLeft className="h-4 w-4" /></button>
                        {Array.from({ length: pageCount }, (_, i) => i).filter((i) => pageCount <= 7 || i === 0 || i === pageCount - 1 || Math.abs(i - safePage) <= 1).map((i, idx, arr) => (
                          <span key={i} className="flex items-center">
                            {idx > 0 && i - arr[idx - 1] > 1 && <span className="px-1 text-stone-500 dark:text-[#7E887A]">…</span>}
                            <button type="button" onClick={() => setPage(i)} aria-current={i === safePage ? "page" : undefined} className={cn("h-8 min-w-8 rounded-lg px-2 text-[13px] tabular-nums cursor-pointer", i === safePage ? "bg-[#DFB646] font-semibold text-black" : "text-stone-700 dark:text-[#C7CEBF] hover:bg-raised")}>{i + 1}</button>
                          </span>
                        ))}
                        <button type="button" onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount - 1} aria-label={t.files.nextPage} className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-700 dark:text-[#C7CEBF] hover:bg-raised disabled:opacity-30 cursor-pointer"><ChevronRight className="h-4 w-4" /></button>
                      </nav>
                    )}
                    <select value={perPage} onChange={(e) => setPerPage(Number(e.target.value))} aria-label={fmt(t.files.perPage, { n: perPage })} className="h-8 rounded-lg border border-line bg-surface px-2 font-khmer text-[13px] text-stone-800 dark:text-[#E2E6DA] cursor-pointer">{[10, 20, 50].map((n) => <option key={n} value={n}>{fmt(t.files.perPage, { n })}</option>)}</select>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-[#DFB646] bg-basalt/80">
          <span className="font-khmer text-lg font-semibold text-amber-700 dark:text-[#DFB646]">{t.files.dropHere}</span>
        </div>
      )}

      {detail && <DocumentDetail file={detail} autoSummarize={detailSummarize} onClose={closeDetail} />}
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

function FileMenu({ file, onRename, onOpenDetail, onSummarize }: { file: WorkspaceFile; onRename: () => void; onOpenDetail: (f: WorkspaceFile) => void; onSummarize?: (f: WorkspaceFile) => void }) {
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
        className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 dark:text-[#A3AA9E] transition-colors hover:bg-raised hover:text-stone-900 dark:hover:text-[#F5F3EA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFB646]/50 cursor-pointer"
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
                <DocMenuItem icon={RefreshCw} onClick={retry}>{t.files.retranscribe}</DocMenuItem>
              </MenuGroup>
              <div className="my-1 h-px bg-line" />
              <MenuGroup label="Manage">
                <DocMenuItem icon={Pencil} onClick={() => { close(); onRename(); }}>{t.files.rename}</DocMenuItem>
                <DocMenuItem icon={FolderInput} onClick={() => setMoving(true)}>Move to folder</DocMenuItem>
                <DocMenuItem icon={Download} onClick={() => { close(); void actions.downloadOriginal(); }}>{t.files.downloadOriginal}</DocMenuItem>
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
    <li draggable onDragStart={(e) => startFileDrag(e, file.id)} onDragEnd={endFileDrag} title={t.files.moveTo} className={cn("group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-150 cursor-grab active:cursor-grabbing", selected ? "border-[#DFB646]/60 bg-[#DFB646]/5" : "border-line bg-surface hover:border-[#DFB646]/40 hover:bg-raised")}>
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

function FileCard({ file, selected, onToggle, onOpenDetail, onSummarize, folderName }: ItemProps) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  const openable = file.status !== "processing";
  const actions = useFileActions(file);
  const pages = file.page_count && file.page_count > 0 ? file.page_count : null;
  return (
    <li draggable onDragStart={(e) => startFileDrag(e, file.id)} onDragEnd={endFileDrag} title={t.files.moveTo} className={cn("group relative flex min-w-0 flex-col overflow-hidden rounded-xl border transition-all duration-150 cursor-grab active:cursor-grabbing", selected ? "border-[#DFB646]/70 ring-1 ring-[#DFB646]/40 bg-raised" : "border-line bg-surface hover:border-[#DFB646]/45 hover:bg-raised")}>
      {/* Thumbnail */}
      <div className="relative">
        <button type="button" disabled={!openable} onClick={() => onOpenDetail(file)} aria-label={`${file.name} preview`} className="block w-full cursor-pointer disabled:cursor-default">
          <Thumb file={file} className="h-40 w-full border-b border-line" />
        </button>
        <span className="pointer-events-none absolute left-2 top-2 rounded-md border border-line bg-surface/90 dark:bg-[#111510]/85 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-stone-900 dark:text-[#F5F3EA] backdrop-blur">
          {fileTypeLabel(file.mime_type)}
        </span>
        {pages !== null && (
          <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-surface/90 dark:bg-[#111510]/85 px-1.5 py-0.5 text-[10px] font-medium text-stone-900 dark:text-[#F5F3EA] backdrop-blur" title={pages === 1 ? t.files.onePage : fmt(t.files.pagesCount, { n: pages })}>
            {pages} {pages === 1 ? "page" : "pages"}
          </span>
        )}
        <SelectBox
          file={file}
          selected={selected}
          onToggle={onToggle}
          className={cn(
            "absolute left-2 top-2 z-10 rounded-md bg-surface/90 dark:bg-[#111510]/85 p-1 backdrop-blur transition-opacity",
            selected ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100",
          )}
        />
        <div className="absolute right-1.5 top-1.5 z-10 rounded-lg bg-surface/85 dark:bg-[#111510]/70 backdrop-blur">
          <FileMenu file={file} onRename={() => setRenaming(true)} onOpenDetail={onOpenDetail} onSummarize={onSummarize} />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-3">
        {renaming ? (
          <RenameInput file={file} onDone={() => setRenaming(false)} />
        ) : (
          <p className="line-clamp-2 break-words font-khmer text-[13px] font-medium leading-snug text-stone-900 dark:text-[#F5F3EA] [overflow-wrap:anywhere]" title={file.name}>{file.name}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-khmer text-[11px] text-stone-600 dark:text-[#A3AA9E]">
          <span>{formatBytes(file.size_bytes)}</span>
          {file.status === "ready" && <span>· {fmt(t.files.wordsCount, { n: file.word_count })}</span>}
          {folderName && (
            <span className="inline-flex max-w-full items-center gap-1 truncate rounded border border-line bg-raised px-1 py-0.5 text-[10px]">
              <Folder className="h-2.5 w-2.5 shrink-0" /> <span className="truncate">{folderName}</span>
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <StatusChip file={file} />
          {file.status === "failed" && (
            <button type="button" onClick={() => void actions.retry()} className="inline-flex items-center gap-1 rounded-md border border-[#EF6464]/40 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:text-[#EF6464] hover:bg-[#EF6464]/10 cursor-pointer">
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
        {file.status === "processing" && <ProgressBar file={file} />}

        <div className="mt-auto flex items-center gap-1.5 pt-2.5">
          <button type="button" onClick={() => navigate({ name: "edit", fileId: file.id })} disabled={!openable} className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-raised text-[12px] font-medium text-stone-900 dark:text-[#F5F3EA] transition-colors hover:border-[#DFB646]/50 hover:text-amber-700 dark:hover:text-[#DFB646] disabled:opacity-40 cursor-pointer">
            <FileText className="h-3.5 w-3.5" /> View Text
          </button>
          <button type="button" onClick={() => attachToChat(file)} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#DFB646]/10 px-2.5 text-[12px] font-medium text-amber-700 dark:text-[#DFB646] transition-colors hover:bg-[#DFB646]/20 cursor-pointer" title="Attach to chat">
            <Sparkles className="h-3.5 w-3.5" /> Ask AI
          </button>
        </div>
      </div>
    </li>
  );
}

/* ───────────────────────── Document details (preview + editable text) ───────────────────────── */

function PdfPreview({ doc, page, zoom }: { doc: PDFDocumentProxy; page: number; zoom: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [aspect, setAspect] = useState(1.414);
  useEffect(() => {
    let cancel: (() => void) | null = null;
    let stopped = false;
    const canvas = ref.current;
    if (!canvas) return;
    const width = Math.min(900, canvas.parentElement?.clientWidth || 700) * zoom;
    (async () => {
      const job = await renderPdfPage(doc, page, canvas, width);
      cancel = job.cancel;
      if (stopped) return job.cancel();
      setAspect(job.aspect);
      await job.done;
    })();
    return () => { stopped = true; cancel?.(); };
  }, [doc, page, zoom]);
  return (
    <div className="mx-auto w-full" style={{ maxWidth: 900 * zoom }}>
      <div className="relative rounded-md bg-white shadow-xl shadow-black/40" style={{ aspectRatio: `1 / ${aspect}` }}>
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
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(0);
  const [split, setSplit] = useState(50);
  const splitRef = useRef<HTMLDivElement>(null);
  const resizing = useRef(false);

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
                  <div className="flex items-center gap-0.5">
                    <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} aria-label="Zoom out" className="flex h-6 w-6 items-center justify-center rounded text-stone-600 dark:text-[#A3AA9E] hover:bg-raised hover:text-stone-900 dark:hover:text-[#F5F3EA] cursor-pointer"><ZoomOut className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => setZoom(1)} className="min-w-10 rounded px-1 text-[10px] text-stone-600 dark:text-[#A3AA9E] hover:text-stone-900 dark:hover:text-[#F5F3EA] cursor-pointer">{Math.round(zoom * 100)}%</button>
                    <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} aria-label="Zoom in" className="flex h-6 w-6 items-center justify-center rounded text-stone-600 dark:text-[#A3AA9E] hover:bg-raised hover:text-stone-900 dark:hover:text-[#F5F3EA] cursor-pointer"><ZoomIn className="h-3.5 w-3.5" /></button>
                  </div>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-3">
              {isPdf ? (
                pdf.error || original.error ? (
                  <div className="flex h-full items-center justify-center text-sm text-stone-600 dark:text-[#A3AA9E]">Preview unavailable</div>
                ) : pdf.doc ? (
                  <PdfPreview doc={pdf.doc} page={page} zoom={zoom} />
                ) : (
                  <div className="flex h-full items-center justify-center text-stone-600 dark:text-[#A3AA9E]"><Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-[#DFB646]" /></div>
                )
              ) : original.url ? (
                <img src={original.url} alt={current.name} style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }} className="mx-auto max-h-full max-w-full rounded-lg border border-line object-contain transition-transform" />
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
