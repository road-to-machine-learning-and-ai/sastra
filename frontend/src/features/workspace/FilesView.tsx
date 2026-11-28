import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  ArrowDownUp,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  FileText,
  Filter,
  Folder,
  FolderOpen,
  FolderUp,
  HardDrive,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { cn, formatConversationDate } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { API_BASE, authHeaders } from "../../config/api";
import {
  apiErrorMessage,
  useCreateFolderMutation,
  useDeleteFileMutation,
  useDeleteFolderMutation,
  useListFilesQuery,
  useListFoldersQuery,
  useRenameFolderMutation,
  useRetranscribeMutation,
  useUpdateFileMutation,
  useUploadFileMutation,
} from "./workspaceApi";
import type { WorkspaceFile, WorkspaceFolder } from "./types";
import { formatBytes, toIso } from "./format";

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";
const OK_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const OK_EXT = /\.(pdf|png|jpe?g|webp)$/i;
const isSupported = (f: File) => OK_TYPES.includes(f.type) || OK_EXT.test(f.name);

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
 * (the `relative` parent that also holds the button that opened it, so that
 * button can toggle it shut).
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
        danger ? "text-rose-300 hover:bg-rose-500/10" : "text-stone-200 hover:bg-raised",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {children}
    </button>
  );
}

/* ───────────────────────── Thumbnails ───────────────────────── */

/** fileId -> object URL of its thumbnail, or null when there is none. Lives for the page session. */
const thumbCache = new Map<string, string | null>();

function loadThumb(fileId: string): Promise<string | null> {
  return fetch(`${API_BASE}/api/workspace/files/${fileId}/thumbnail`, { headers: authHeaders() })
    .then((r) => (r.ok ? r.blob() : null))
    .then((blob) => (blob ? URL.createObjectURL(blob) : null))
    .catch(() => null)
    .then((url) => {
      thumbCache.set(fileId, url);
      return url;
    });
}

function Thumb({ file, className }: { file: WorkspaceFile; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const isPdf = file.mime_type === "application/pdf";
  const [url, setUrl] = useState<string | null | undefined>(() => (isPdf ? null : thumbCache.get(file.id)));

  // Fetch the preview once the row scrolls near the viewport.
  useEffect(() => {
    if (url !== undefined || !ref.current) return;
    let cancelled = false;
    const load = () => loadThumb(file.id).then((u) => !cancelled && setUrl(u));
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
  }, [file.id, url]);

  const Icon = isPdf ? FileText : FileImage;
  return (
    <div ref={ref} className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-[#F4EFE4]", className)}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover object-top" draggable={false} /> : <Icon className="h-6 w-6 text-stone-500" aria-hidden="true" />}
    </div>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export default function FilesView({ folderId }: { folderId?: string }) {
  const { t } = useTranslation();
  const { data: folders, isLoading } = useListFoldersQuery();

  // Open the most recent folder when none is chosen.
  useEffect(() => {
    if (!folderId && folders && folders.length > 0) navigate({ name: "files", folderId: folders[0].id });
  }, [folderId, folders]);

  const current = folders?.find((f) => f.id === folderId);

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <FolderList folders={folders ?? []} currentId={folderId} loading={isLoading} />
      <section className="flex min-h-0 flex-1 flex-col">
        {current ? (
          <FolderFiles key={current.id} folder={current} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <FolderOpen className="h-10 w-10 text-gold/60" aria-hidden="true" />
            <h1 className="font-heading text-xl font-semibold text-stone-100">{t.files.title}</h1>
            <p className="max-w-md font-khmer text-[15px] leading-relaxed text-stone-400">{t.files.subtitle}</p>
            {!isLoading && (folders?.length ?? 0) === 0 && <p className="font-khmer text-sm text-stone-400">{t.files.noFolders}</p>}
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────────────────────── Folders ───────────────────────── */

function FolderList({ folders, currentId, loading }: { folders: WorkspaceFolder[]; currentId?: string; loading: boolean }) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [createFolder, { isLoading: saving }] = useCreateFolderMutation();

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

  return (
    <aside className="flex shrink-0 flex-col border-b border-line bg-panel/80 md:w-64 md:border-b-0 md:border-r" aria-label={t.files.folders}>
      <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
        <h2 className="flex items-center gap-2 font-heading text-[15px] font-semibold text-stone-100">
          <FolderOpen className="h-5 w-5 text-gold" aria-hidden="true" />
          {t.files.folders}
        </h2>
        <button
          type="button"
          onClick={() => setCreating((c) => !c)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong text-stone-300 hover:border-gold/60 hover:text-gold transition-colors cursor-pointer"
          title={t.files.newFolder}
          aria-label={t.files.newFolder}
          aria-expanded={creating}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {creating && (
        <form onSubmit={submit} className="mx-3 mb-2 flex items-center gap-1.5">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
            maxLength={120}
            placeholder={t.files.folderNamePlaceholder}
            aria-label={t.files.folderNamePlaceholder}
            className="min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-base sm:text-sm text-stone-100 placeholder:text-stone-500 focus:border-gold/70 focus:outline-none"
          />
          <button type="submit" disabled={saving || !name.trim()} className="rounded-lg bg-gold px-2.5 py-1.5 text-[13px] font-semibold text-black disabled:opacity-50 cursor-pointer">
            {t.files.create}
          </button>
        </form>
      )}

      <ul className="flex gap-1 overflow-x-auto px-2 pb-3 scrollbar-none md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-visible md:scrollbar-thin">
        {loading && <li className="px-3 py-2 text-sm text-stone-500">{t.files.loading}</li>}
        {folders.map((f) => {
          const active = f.id === currentId;
          return (
            <li key={f.id} className="shrink-0 md:shrink">
              <button
                type="button"
                onClick={() => navigate({ name: "files", folderId: f.id })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer",
                  active ? "bg-gold/10 text-gold ring-1 ring-inset ring-gold/40" : "text-stone-300 hover:bg-raised hover:text-stone-100",
                )}
              >
                <Folder className={cn("h-4 w-4 shrink-0", active ? "text-gold" : "text-stone-400")} />
                <span className="min-w-0 flex-1 truncate font-khmer text-[14px] font-medium">{f.name}</span>
                <span className={cn("text-xs tabular-nums", active ? "text-gold/80" : "text-stone-500")}>{f.file_count}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/* ───────────────────────── Files in a folder ───────────────────────── */

function StatCard({ icon: Icon, value, label }: { icon: typeof Check; value: string; label: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface/85 px-3 py-2.5 backdrop-blur-sm sm:px-4 sm:py-3">
      <Icon className="hidden h-6 w-6 shrink-0 text-gold sm:block" aria-hidden="true" />
      <div className="min-w-0">
        <p className="truncate font-heading text-[15px] font-semibold text-stone-100">{value}</p>
        <p className="truncate font-khmer text-xs text-stone-400">{label}</p>
      </div>
    </div>
  );
}

function ConfirmBar({ text, yes, no, onYes, onNo }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="relative my-3 flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3" role="alert">
      <AlertTriangle className="h-4 w-4 text-rose-300" aria-hidden="true" />
      <span className="flex-1 font-khmer text-[13px] text-rose-100">{text}</span>
      <button type="button" onClick={onYes} className="rounded-lg bg-rose-600 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500 cursor-pointer">{yes}</button>
      <button type="button" onClick={onNo} className="rounded-lg border border-line-strong px-3 py-1.5 text-[13px] text-stone-200 hover:bg-raised cursor-pointer">{no}</button>
    </div>
  );
}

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
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);

  // Changing what is listed starts again from the first page.
  const setQuery = (v: string) => (setQueryState(v), setPage(0));
  const setFilter = (v: FilterKey) => (setFilterState(v), setPage(0));
  const setSort = (v: SortKey) => (setSortPref(v), setPage(0));
  const setPerPage = (v: number) => (setPerPagePref(v), setPage(0));

  useEffect(() => {
    dirInput.current?.setAttribute("webkitdirectory", "");
  }, []);

  // Poll while anything is still being transcribed.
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
      } catch (err) {
        toast.error(fmt(t.files.uploadFailed, { name: file.name, reason: apiErrorMessage(err, t.files.failed) }));
      } finally {
        setUploading((u) => u.filter((n) => n !== file.name));
      }
    }
    if (skipped) toast(fmt(t.files.skippedFiles, { n: skipped }));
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
        {/* ── Folder header ── */}
        <header className="relative border-b border-line px-4 pb-5 pt-5 sm:px-6">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <img src="/images/cards/card-angkor.webp" alt="" className="absolute right-0 top-0 h-full w-2/3 max-w-2xl object-cover opacity-20 [mask-image:linear-gradient(to_left,black_30%,transparent)]" />
          </div>
          <div className="relative flex flex-wrap items-start gap-3">
            <FolderOpen className="mt-0.5 h-10 w-10 shrink-0 text-gold" aria-hidden="true" />
            <div className="min-w-[11rem] flex-1">
              {renaming ? (
                <input
                  autoFocus
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  onBlur={saveFolderName}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      setFolderName(folder.name);
                      setRenaming(false);
                    }
                  }}
                  maxLength={120}
                  aria-label={t.files.rename}
                  className="w-full max-w-md rounded-lg border border-gold/60 bg-surface px-2.5 py-1 font-heading text-xl text-stone-100 focus:outline-none"
                />
              ) : (
                <h1 className="truncate font-heading text-2xl font-semibold text-stone-100">{folder.name}</h1>
              )}
              <p className="font-khmer text-[13px] text-stone-400">{folder.file_count === 1 ? t.files.oneFile : fmt(t.files.filesCount, { n: folder.file_count })}</p>
            </div>

            <div className="relative flex shrink-0">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-2 rounded-l-xl bg-gold px-4 py-2.5 font-khmer text-sm font-semibold text-black hover:brightness-110 transition cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                {t.files.upload}
              </button>
              <button
                type="button"
                onClick={() => setMenu(menu === "upload" ? null : "upload")}
                aria-expanded={menu === "upload"}
                aria-haspopup="menu"
                aria-label={t.files.uploadFolder}
                className="rounded-r-xl border-l border-black/20 bg-gold px-2 text-black hover:brightness-110 cursor-pointer"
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
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface/80 text-stone-300 hover:text-gold cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              <Popover open={menu === "folder"} onClose={closeMenu} className="right-0 top-full">
                <MenuItem icon={Pencil} onClick={() => (closeMenu(), setRenaming(true))}>{t.files.rename}</MenuItem>
                <MenuItem icon={Trash2} danger onClick={() => (closeMenu(), setConfirm("folder"))}>{t.files.delete}</MenuItem>
              </Popover>
            </div>
          </div>

          {confirm === "folder" && (
            <ConfirmBar text={t.files.deleteFolderConfirm} yes={t.files.delete} no={t.files.cancel} onYes={removeFolder} onNo={() => setConfirm(null)} />
          )}

          {!empty && (
            <div className="relative mt-4 grid max-w-3xl grid-cols-3 gap-2 sm:gap-3">
              <StatCard icon={FileImage} value={String(all.length)} label={t.files.statFiles} />
              <StatCard icon={HardDrive} value={formatBytes(totalSize)} label={t.files.statSize} />
              <StatCard icon={CalendarDays} value={lastUpdated ? formatConversationDate(toIso(lastUpdated), locale) : "–"} label={t.files.statUpdated} />
            </div>
          )}
        </header>

        <div className="px-4 py-4 sm:px-6">
          {empty ? (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line-strong bg-surface/50 px-6 py-16 text-center transition-colors hover:border-gold/60 hover:bg-surface cursor-pointer"
            >
              <Upload className="h-8 w-8 text-gold/70" aria-hidden="true" />
              <span className="font-khmer text-[15px] text-stone-200">{t.files.emptyFolder}</span>
              <span className="text-[13px] text-stone-500">{t.files.acceptedTypes}</span>
            </button>
          ) : (
            <>
              {/* ── Toolbar ── */}
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface/60 p-2">
                <label className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-raised cursor-pointer" title={t.files.selectAll}>
                  <input type="checkbox" checked={allShownSelected} onChange={toggleAll} aria-label={t.files.selectAll} className="h-4 w-4 accent-[#D4AF37] cursor-pointer" />
                </label>
                <div className="flex rounded-lg border border-line bg-basalt/40 p-0.5">
                  {([["grid", LayoutGrid, t.files.viewGrid], ["list", List, t.files.viewList]] as const).map(([id, Icon, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={view === id}
                      aria-label={label}
                      title={label}
                      onClick={() => setView(id)}
                      className={cn("flex h-8 w-9 items-center justify-center rounded-md transition-colors cursor-pointer", view === id ? "bg-gold/20 text-gold" : "text-stone-400 hover:text-stone-100")}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  ))}
                </div>
                <div className="relative min-w-[10rem] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.files.searchPlaceholder}
                    aria-label={t.files.searchPlaceholder}
                    className="h-9 w-full rounded-lg border border-line bg-basalt/40 pl-8 pr-3 text-base sm:text-sm text-stone-100 placeholder:font-khmer placeholder:text-stone-500 focus:border-gold/60 focus:outline-none"
                  />
                </div>

                {selected.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirm("selection")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-500/50 px-3 font-khmer text-[13px] text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    {t.files.deleteSelected} ({selected.size})
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenu(menu === "sort" ? null : "sort")}
                    aria-expanded={menu === "sort"}
                    aria-haspopup="menu"
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-basalt/40 px-3 font-khmer text-[13px] text-stone-200 hover:border-gold/50 cursor-pointer"
                  >
                    <ArrowDownUp className="h-4 w-4 text-stone-400" aria-hidden="true" />
                    <span className="hidden sm:inline">{t.files.sortBy}:</span> {sortLabels[sort] ?? sortLabels.newest}
                    <ChevronDown className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                  </button>
                  <Popover open={menu === "sort"} onClose={closeMenu} className="right-0 top-full">
                    {(Object.keys(sortLabels) as SortKey[]).map((k) => (
                      <MenuItem key={k} icon={sort === k ? Check : ArrowDownUp} onClick={() => (setSort(k), closeMenu())}>{sortLabels[k]}</MenuItem>
                    ))}
                  </Popover>
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenu(menu === "filter" ? null : "filter")}
                    aria-expanded={menu === "filter"}
                    aria-haspopup="menu"
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-lg border px-3 font-khmer text-[13px] cursor-pointer",
                      filter === "all" ? "border-line bg-basalt/40 text-stone-200 hover:border-gold/50" : "border-gold/60 bg-gold/10 text-gold",
                    )}
                  >
                    <Filter className="h-4 w-4" aria-hidden="true" />
                    {filter === "all" ? t.files.filter : filterLabels[filter]}
                  </button>
                  <Popover open={menu === "filter"} onClose={closeMenu} className="right-0 top-full">
                    {(Object.keys(filterLabels) as FilterKey[]).map((k) => (
                      <MenuItem key={k} icon={filter === k ? Check : Filter} onClick={() => (setFilter(k), closeMenu())}>{filterLabels[k]}</MenuItem>
                    ))}
                  </Popover>
                </div>
              </div>

              {confirm === "selection" && (
                <ConfirmBar text={fmt(t.files.deleteSelectedConfirm, { n: selected.size })} yes={t.files.delete} no={t.files.cancel} onYes={removeSelected} onNo={() => setConfirm(null)} />
              )}

              {uploading.length > 0 && (
                <ul className="mb-2 space-y-2">
                  {uploading.map((name, i) => (
                    <li key={`up-${i}-${name}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface/70 px-4 py-3">
                      <Loader2 className="h-5 w-5 animate-spin text-gold" />
                      <span className="min-w-0 flex-1 truncate text-sm text-stone-200">{name}</span>
                      <span className="font-khmer text-[13px] text-stone-400">{t.files.uploading}</span>
                    </li>
                  ))}
                </ul>
              )}

              {visible.length === 0 ? (
                <p className="py-12 text-center font-khmer text-sm text-stone-400">{isLoading ? t.files.loading : t.files.noMatches}</p>
              ) : view === "grid" ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {shown.map((f) => (
                    <FileCard key={f.id} file={f} locale={locale} selected={selected.has(f.id)} onToggle={() => toggle(f.id)} />
                  ))}
                </ul>
              ) : (
                <ul className="space-y-2">
                  {shown.map((f) => (
                    <FileRow key={f.id} file={f} locale={locale} selected={selected.has(f.id)} onToggle={() => toggle(f.id)} />
                  ))}
                </ul>
              )}

              {/* ── Pagination ── */}
              {visible.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <p className="font-khmer text-[13px] text-stone-400">
                    {fmt(t.files.showingRange, { from: safePage * perPage + 1, to: Math.min(visible.length, (safePage + 1) * perPage), total: visible.length })}
                  </p>
                  <span className="flex-1" />
                  {pageCount > 1 && (
                    <nav className="flex items-center gap-1">
                      <button type="button" onClick={() => setPage(safePage - 1)} disabled={safePage === 0} aria-label={t.files.prevPage} className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-300 hover:bg-raised disabled:opacity-30 cursor-pointer">
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      {Array.from({ length: pageCount }, (_, i) => i)
                        .filter((i) => pageCount <= 7 || i === 0 || i === pageCount - 1 || Math.abs(i - safePage) <= 1)
                        .map((i, idx, arr) => (
                          <span key={i} className="flex items-center">
                            {idx > 0 && i - arr[idx - 1] > 1 && <span className="px-1 text-stone-500">…</span>}
                            <button
                              type="button"
                              onClick={() => setPage(i)}
                              aria-current={i === safePage ? "page" : undefined}
                              className={cn("h-8 min-w-8 rounded-lg px-2 text-[13px] tabular-nums cursor-pointer", i === safePage ? "bg-gold font-semibold text-black" : "text-stone-300 hover:bg-raised")}
                            >
                              {i + 1}
                            </button>
                          </span>
                        ))}
                      <button type="button" onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount - 1} aria-label={t.files.nextPage} className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-300 hover:bg-raised disabled:opacity-30 cursor-pointer">
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </nav>
                  )}
                  <select
                    value={perPage}
                    onChange={(e) => setPerPage(Number(e.target.value))}
                    aria-label={fmt(t.files.perPage, { n: perPage })}
                    className="h-8 rounded-lg border border-line bg-surface px-2 font-khmer text-[13px] text-stone-200 cursor-pointer"
                  >
                    {[10, 20, 50].map((n) => <option key={n} value={n}>{fmt(t.files.perPage, { n })}</option>)}
                  </select>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-gold bg-basalt/80">
          <span className="font-khmer text-lg font-semibold text-gold">{t.files.dropHere}</span>
        </div>
      )}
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
    } catch {
      toast.error(t.files.originalUnavailable);
    }
  };
  return {
    downloadOriginal,
    remove: () => run(deleteFile({ id: file.id, folderId: file.folder_id }).unwrap()),
    retry: () => run(retranscribe(file.id).unwrap()),
    rename: (name: string) => run(updateFile({ id: file.id, name }).unwrap()),
  };
}

function StatusChip({ file }: { file: WorkspaceFile }) {
  const { t } = useTranslation();
  if (file.status === "processing") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 font-khmer text-xs text-gold">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span className="sr-only sm:not-sr-only">{file.progress && file.progress.total > 1 ? fmt(t.files.processingPages, file.progress) : t.files.processing}</span>
      </span>
    );
  }
  if (file.status === "failed") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-khmer text-xs text-rose-300" title={file.error ?? undefined}>
        <AlertTriangle className="h-3.5 w-3.5" />
        <span className="sr-only sm:not-sr-only">{t.files.failed}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-khmer text-xs text-emerald-300">
      <Check className="h-3.5 w-3.5" />
      <span className="sr-only sm:not-sr-only">{t.files.ready}</span>
    </span>
  );
}

function FileMeta({ file, locale }: { file: WorkspaceFile; locale: string }) {
  const { t } = useTranslation();
  return (
    <span className="block truncate font-khmer text-xs text-stone-500">
      {[
        file.page_count ? (file.page_count === 1 ? t.files.onePage : fmt(t.files.pagesCount, { n: file.page_count })) : null,
        file.status === "ready" ? fmt(t.files.wordsCount, { n: file.word_count }) : null,
        formatBytes(file.size_bytes),
        formatConversationDate(toIso(file.updated_at), locale),
      ]
        .filter(Boolean)
        .join(" · ")}
    </span>
  );
}

function FileMenu({ file, onRename }: { file: WorkspaceFile; onRename: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "retry" | null>(null);
  const actions = useFileActions(file);
  const close = () => {
    setOpen(false);
    setConfirm(null);
  };
  const toggle = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (open) return close();
    // The menu is 15rem wide and normally hangs left of the button; flip it when that would leave the scroll area.
    const btn = e.currentTarget.getBoundingClientRect();
    const area = e.currentTarget.closest("[data-scroll-root]")?.getBoundingClientRect();
    setAlignLeft(!!area && btn.right - 240 < area.left + 8);
    setOpen(true);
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
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${t.files.moreActions}: ${file.name}`}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:bg-raised hover:text-stone-100 cursor-pointer"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      <Popover open={open} onClose={close} className={cn("top-full w-60", alignLeft ? "left-0" : "right-0")}>
        {confirm ? (
          <div className="space-y-2 p-2">
            <p className="font-khmer text-[13px] leading-relaxed text-stone-200">{confirm === "delete" ? t.files.deleteFileConfirm : t.files.retranscribeConfirm}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const which = confirm;
                  close();
                  void (which === "delete" ? actions.remove() : actions.retry());
                }}
                className={cn("rounded-lg px-3 py-1.5 font-khmer text-[13px] font-semibold cursor-pointer", confirm === "delete" ? "bg-rose-600 text-white hover:bg-rose-500" : "bg-gold text-black hover:brightness-110")}
              >
                {confirm === "delete" ? t.files.delete : t.files.retranscribe}
              </button>
              <button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-line-strong px-3 py-1.5 font-khmer text-[13px] text-stone-200 hover:bg-raised cursor-pointer">{t.files.cancel}</button>
            </div>
          </div>
        ) : (
          <>
            {file.status !== "processing" && <MenuItem icon={FolderOpen} onClick={() => navigate({ name: "edit", fileId: file.id })}>{t.files.open}</MenuItem>}
            <MenuItem icon={Pencil} onClick={() => (close(), onRename())}>{t.files.rename}</MenuItem>
            <MenuItem icon={Download} onClick={() => (close(), void actions.downloadOriginal())}>{t.files.downloadOriginal}</MenuItem>
            {file.status !== "processing" && <MenuItem icon={RotateCcw} onClick={retry}>{t.files.retranscribe}</MenuItem>}
            <MenuItem icon={Trash2} danger onClick={() => setConfirm("delete")}>{t.files.delete}</MenuItem>
          </>
        )}
      </Popover>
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
    <input
      autoFocus
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onDone();
      }}
      maxLength={200}
      aria-label={t.files.rename}
      className="w-full rounded-md border border-gold/60 bg-basalt px-2 py-0.5 text-[15px] text-stone-100 focus:outline-none"
    />
  );
}

type ItemProps = { file: WorkspaceFile; locale: string; selected: boolean; onToggle: () => void };

function FileRow({ file, locale, selected, onToggle }: ItemProps) {
  const [renaming, setRenaming] = useState(false);
  const openable = file.status !== "processing";
  const open = () => navigate({ name: "edit", fileId: file.id });
  return (
    <li className={cn("group flex items-center gap-3 rounded-xl border bg-surface/70 px-3 py-2.5 transition-colors", selected ? "border-gold/60 bg-gold/5" : "border-line hover:border-line-strong")}>
      <input type="checkbox" checked={selected} onChange={onToggle} aria-label={file.name} className="h-4 w-4 shrink-0 accent-[#D4AF37] cursor-pointer" />
      <button type="button" tabIndex={-1} aria-hidden="true" disabled={!openable} onClick={open} className="shrink-0 cursor-pointer disabled:cursor-default">
        <Thumb file={file} className="h-10 w-14 sm:h-12 sm:w-[4.5rem]" />
      </button>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <RenameInput file={file} onDone={() => setRenaming(false)} />
        ) : (
          <button type="button" disabled={!openable} onClick={open} className="block max-w-full truncate text-left text-[15px] font-medium text-stone-100 group-hover:text-gold transition-colors disabled:cursor-default cursor-pointer">
            {file.name}
          </button>
        )}
        <FileMeta file={file} locale={locale} />
        {file.status === "failed" && file.error && <span className="mt-0.5 block truncate text-xs text-rose-300/90">{file.error}</span>}
      </div>
      <StatusChip file={file} />
      <FileMenu file={file} onRename={() => setRenaming(true)} />
    </li>
  );
}

function FileCard({ file, locale, selected, onToggle }: ItemProps) {
  const [renaming, setRenaming] = useState(false);
  const openable = file.status !== "processing";
  return (
    <li className={cn("group relative flex flex-col rounded-xl border bg-surface/70 transition-colors", selected ? "border-gold/60 ring-1 ring-gold/40" : "border-line hover:border-line-strong")}>
      <button type="button" disabled={!openable} onClick={() => navigate({ name: "edit", fileId: file.id })} className="block overflow-hidden rounded-t-xl cursor-pointer disabled:cursor-default" aria-label={file.name}>
        <Thumb file={file} className="aspect-[4/3] w-full rounded-none border-0 border-b border-line" />
      </button>
      <span className="absolute left-2 top-2 flex rounded-md bg-surface/90 p-1 shadow">
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={file.name} className="h-4 w-4 accent-[#D4AF37] cursor-pointer" />
      </span>
      <div className="flex items-start gap-1 p-2.5">
        <div className="min-w-0 flex-1">
          {renaming ? <RenameInput file={file} onDone={() => setRenaming(false)} /> : <p className="truncate text-sm font-medium text-stone-100" title={file.name}>{file.name}</p>}
          <FileMeta file={file} locale={locale} />
          <div className="mt-1.5">
            <StatusChip file={file} />
          </div>
        </div>
        <FileMenu file={file} onRename={() => setRenaming(true)} />
      </div>
    </li>
  );
}
