import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  Check,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { cn, formatConversationDate } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import {
  apiErrorMessage,
  useCreateFolderMutation,
  useDeleteFileMutation,
  useDeleteFolderMutation,
  useListFilesQuery,
  useListFoldersQuery,
  useRenameFolderMutation,
  useRetranscribeMutation,
  useUploadFileMutation,
} from "./workspaceApi";
import type { WorkspaceFile, WorkspaceFolder } from "./types";

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";
const OK_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const OK_EXT = /\.(pdf|png|jpe?g|webp)$/i;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const toIso = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString();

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
          <FolderFiles folder={current} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <FolderOpen className="h-10 w-10 text-gold/60" aria-hidden="true" />
            <h1 className="font-heading text-xl font-semibold text-stone-100">{t.files.title}</h1>
            <p className="max-w-md font-khmer text-[15px] leading-relaxed text-stone-400">{t.files.subtitle}</p>
            {!isLoading && (folders?.length ?? 0) === 0 && (
              <p className="font-khmer text-sm text-stone-400">{t.files.noFolders}</p>
            )}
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
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <h2 className="font-heading text-sm font-semibold text-stone-300">{t.files.folders}</h2>
        <button
          type="button"
          onClick={() => setCreating((c) => !c)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1.5 text-[13px] font-semibold text-gold hover:bg-gold/20 transition-colors cursor-pointer"
        >
          <FolderPlus className="h-4 w-4" />
          {t.files.newFolder}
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
        {folders.map((f) => (
          <FolderRow key={f.id} folder={f} active={f.id === currentId} />
        ))}
      </ul>
    </aside>
  );
}

function FolderRow({ folder, active }: { folder: WorkspaceFolder; active: boolean }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(folder.name);
  const [renameFolder] = useRenameFolderMutation();

  const save = async () => {
    const trimmed = name.trim();
    setEditing(false);
    if (!trimmed || trimmed === folder.name) return setName(folder.name);
    try {
      await renameFolder({ id: folder.id, name: trimmed }).unwrap();
    } catch (err) {
      setName(folder.name);
      toast.error(apiErrorMessage(err, t.files.failed));
    }
  };

  if (editing) {
    return (
      <li className="shrink-0 md:shrink">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              setName(folder.name);
              setEditing(false);
            }
          }}
          maxLength={120}
          aria-label={t.files.rename}
          className="w-full rounded-lg border border-gold/60 bg-surface px-2.5 py-2 text-base sm:text-sm text-stone-100 focus:outline-none"
        />
      </li>
    );
  }

  return (
    <li className="group relative shrink-0 md:shrink">
      <button
        type="button"
        onClick={() => navigate({ name: "files", folderId: folder.id })}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 pr-9 text-left transition-colors",
          active ? "bg-gold/10 text-gold ring-1 ring-inset ring-gold/40" : "text-stone-300 hover:bg-raised hover:text-stone-100",
        )}
      >
        {active ? <FolderOpen className="h-4 w-4 shrink-0" /> : <Folder className="h-4 w-4 shrink-0 text-stone-400" />}
        <span className="min-w-0 flex-1 truncate font-khmer text-[14px] font-medium">{folder.name}</span>
        <span className="text-xs tabular-nums text-stone-500">{folder.file_count}</span>
      </button>
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="absolute right-1.5 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 hover:bg-raised hover:text-gold md:flex md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
        title={t.files.rename}
        aria-label={`${t.files.rename}: ${folder.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

/* ───────────────────────── Files in a folder ───────────────────────── */

function FolderFiles({ folder }: { folder: WorkspaceFolder }) {
  const { t, locale } = useTranslation();
  const [polling, setPolling] = useState(0);
  const { data: files, isLoading } = useListFilesQuery(folder.id, { pollingInterval: polling });
  const [uploadFile] = useUploadFileMutation();
  const [deleteFolder] = useDeleteFolderMutation();
  const [uploading, setUploading] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Poll while anything is still being transcribed.
  const anyProcessing = !!files?.some((f) => f.status === "processing");
  useEffect(() => setPolling(anyProcessing ? 2000 : 0), [anyProcessing]);

  const uploadAll = async (list: FileList | File[]) => {
    for (const file of Array.from(list)) {
      if (!OK_TYPES.includes(file.type) && !OK_EXT.test(file.name)) {
        toast.error(fmt(t.files.unsupported, { name: file.name }));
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

  const empty = !isLoading && (files?.length ?? 0) === 0 && uploading.length === 0;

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
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-heading text-lg font-semibold text-stone-100">{folder.name}</h1>
          <p className="text-[13px] text-stone-400">{fmt(t.files.filesCount, { n: folder.file_count })}</p>
        </div>
        <input ref={inputRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => e.target.files && uploadAll(e.target.files).then(() => (e.target.value = ""))} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-black hover:brightness-110 transition cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          {t.files.upload}
        </button>
        {confirmDelete ? (
          <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-2.5 sm:w-auto" role="alert">
            <span className="font-khmer text-[13px] text-rose-200">{t.files.deleteFolderConfirm}</span>
            <button type="button" onClick={removeFolder} className="rounded-lg bg-rose-600 px-3 py-1 text-[13px] font-semibold text-white hover:bg-rose-500 cursor-pointer">
              {t.files.delete}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-lg border border-line-strong px-3 py-1 text-[13px] text-stone-200 hover:bg-raised cursor-pointer">
              {t.files.cancel}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-stone-400 hover:border-rose-500/50 hover:text-rose-300 transition-colors cursor-pointer"
            title={t.files.delete}
            aria-label={`${t.files.delete}: ${folder.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-4 py-4 sm:px-6">
        {empty ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line-strong bg-surface/50 px-6 py-16 text-center transition-colors hover:border-gold/60 hover:bg-surface cursor-pointer"
          >
            <Upload className="h-8 w-8 text-gold/70" aria-hidden="true" />
            <span className="font-khmer text-[15px] text-stone-200">{t.files.emptyFolder}</span>
            <span className="text-[13px] text-stone-500">{t.files.acceptedTypes}</span>
          </button>
        ) : (
          <ul className="space-y-2">
            {uploading.map((name) => (
              <li key={`up-${name}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface/70 px-4 py-3">
                <Loader2 className="h-5 w-5 animate-spin text-gold" />
                <span className="min-w-0 flex-1 truncate text-sm text-stone-200">{name}</span>
                <span className="text-[13px] text-stone-400">{t.files.uploading}</span>
              </li>
            ))}
            {files?.map((f) => (
              <FileRow key={f.id} file={f} locale={locale} />
            ))}
          </ul>
        )}
        {!empty && <p className="mt-4 text-center text-xs text-stone-500">{t.files.acceptedTypes}</p>}
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-gold bg-basalt/80">
          <span className="font-khmer text-lg font-semibold text-gold">{t.files.dropHere}</span>
        </div>
      )}
    </div>
  );
}

function FileRow({ file, locale }: { file: WorkspaceFile; locale: string }) {
  const { t } = useTranslation();
  const [deleteFile] = useDeleteFileMutation();
  const [retranscribe, { isLoading: retrying }] = useRetranscribeMutation();
  const [confirming, setConfirming] = useState(false);
  const Icon = file.mime_type === "application/pdf" ? FileText : FileImage;
  const openable = file.status !== "processing";

  const status =
    file.status === "processing" ? (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-gold">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {file.progress && file.progress.total > 1 ? fmt(t.files.processingPages, file.progress) : t.files.processing}
      </span>
    ) : file.status === "failed" ? (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-rose-300" title={file.error ?? undefined}>
        <AlertTriangle className="h-3.5 w-3.5" />
        {t.files.failed}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-300">
        <Check className="h-3.5 w-3.5" />
        {t.files.ready}
      </span>
    );

  return (
    <li className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line bg-surface/70 px-4 py-3 transition-colors hover:border-line-strong">
      <Icon className="h-6 w-6 shrink-0 text-gold/80" aria-hidden="true" />
      <button
        type="button"
        disabled={!openable}
        onClick={() => navigate({ name: "edit", fileId: file.id })}
        className="min-w-0 flex-1 text-left disabled:cursor-default cursor-pointer"
      >
        <span className="block truncate text-[15px] font-medium text-stone-100 group-hover:text-gold transition-colors">{file.name}</span>
        <span className="block text-xs text-stone-500">
          {[
            file.page_count ? fmt(t.files.pagesCount, { n: file.page_count }) : null,
            file.status === "ready" ? fmt(t.files.wordsCount, { n: file.word_count }) : null,
            formatBytes(file.size_bytes),
            formatConversationDate(toIso(file.updated_at), locale),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {file.status === "failed" && file.error && <span className="mt-0.5 block text-xs text-rose-300/90">{file.error}</span>}
      </button>
      {status}
      <div className="flex items-center gap-1">
        {file.status === "failed" && (
          <button
            type="button"
            onClick={() => retranscribe(file.id)}
            disabled={retrying}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-2.5 py-1.5 text-[13px] text-stone-200 hover:border-gold/60 hover:text-gold cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t.files.retry}
          </button>
        )}
        {confirming ? (
          <>
            <button
              type="button"
              onClick={() => deleteFile({ id: file.id, folderId: file.folder_id })}
              className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-500 cursor-pointer"
            >
              {t.files.delete}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:bg-raised cursor-pointer"
              aria-label={t.files.cancel}
            >
              <X className="h-4 w-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-raised hover:text-rose-300 cursor-pointer"
            title={t.files.delete}
            aria-label={`${t.files.delete}: ${file.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </li>
  );
}
