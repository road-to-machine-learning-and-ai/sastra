import { useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle, ChevronLeft, ChevronRight, FileImage, FileText, Folder, FolderOpen, Loader2 } from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { cn } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { useListFilesQuery, useListFoldersQuery } from "./workspaceApi";
import type { WorkspaceFile, WorkspaceFolder } from "./types";

export interface DocPickerHandle {
  /** Keys typed in the chat box while the picker is open; true when the picker used the key. */
  onKey: (e: KeyboardEvent) => boolean;
}

interface DocPickerProps {
  /** What was typed after "/": filters the folders, or the files of the open folder. */
  query: string;
  onPick: (file: WorkspaceFile) => void;
  /** The query should be emptied (after opening or leaving a folder). */
  onResetQuery: () => void;
  onClose: () => void;
  ref?: Ref<DocPickerHandle>;
}

/** The chat box's "/" menu: the user's Files folders, then a folder's documents to summarise. */
export default function DocPicker({ query, onPick, onResetQuery, onClose, ref }: DocPickerProps) {
  const { t } = useTranslation();
  const [folder, setFolder] = useState<WorkspaceFolder | null>(null);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const folders = useListFoldersQuery();
  const files = useListFilesQuery(folder ? folder.id : skipToken);

  const q = query.trim().toLowerCase();
  const folderItems = (folders.data ?? []).filter((f) => f.name.toLowerCase().includes(q));
  const fileItems = (files.data ?? []).filter((f) => f.name.toLowerCase().includes(q));
  const count = folder ? fileItems.length : folderItems.length;
  const loading = folder ? files.isLoading : folders.isLoading;

  // A new list starts at its first item.
  const listKey = `${folder?.id ?? ""}|${q}`;
  const [shownKey, setShownKey] = useState(listKey);
  if (shownKey !== listKey) {
    setShownKey(listKey);
    setActive(0);
  }

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  const openFolder = (f: WorkspaceFolder) => {
    setFolder(f);
    onResetQuery();
  };
  const back = () => {
    setFolder(null);
    onResetQuery();
  };
  const choose = (i: number) => {
    if (!folder) {
      const f = folderItems[i];
      if (f) openFolder(f);
      return;
    }
    const file = fileItems[i];
    if (file && file.status === "ready") onPick(file);
  };

  useImperativeHandle(ref, () => ({
    onKey(e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (count) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
        return true;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        choose(active);
        return true;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        if (folder) back();
        else onClose();
        return true;
      }
      // Backspace on an empty query leaves the folder instead of closing the menu.
      if (e.key === "Backspace" && folder && !query) {
        e.preventDefault();
        back();
        return true;
      }
      if ((e.key === "ArrowLeft" && folder && !query)) {
        e.preventDefault();
        back();
        return true;
      }
      return false;
    },
  }));

  const row = (i: number) =>
    cn(
      "flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors",
      i === active ? "border-gold/50 bg-gold/15 text-amber-800 dark:text-gold" : "border-transparent text-stone-700 dark:text-stone-300 hover:bg-raised",
    );

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={folder ? folder.name : t.input.docsFolders}
      className="absolute bottom-full left-0 right-0 z-40 mb-3 max-h-80 overflow-y-auto rounded-2xl border border-gold/50 bg-surface/98 p-2 shadow-2xl shadow-black/20 dark:shadow-black/90 backdrop-blur-2xl scrollbar-thin animate-fade-in"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 pb-1.5 pt-1 text-[11px] text-stone-600 dark:text-stone-400">
        {folder ? (
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={back} className="flex min-w-0 items-center gap-1 font-semibold text-amber-700 dark:text-gold hover:opacity-80 cursor-pointer" title={t.input.docsBack}>
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
            <FolderOpen className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-khmer">{folder.name}</span>
          </button>
        ) : (
          <span className="flex items-center gap-1.5 font-khmer font-semibold text-amber-700 dark:text-gold">
            <FolderOpen className="h-3.5 w-3.5" />
            {t.input.docsFolders}
          </span>
        )}
        <span className="hidden shrink-0 font-mono text-[10px] text-stone-500 sm:inline">{t.input.shortcutsHelp}</span>
      </div>

      <div className="mt-1 space-y-0.5">
        {loading && (
          <div className="flex items-center gap-2 px-3 py-3 text-xs text-stone-600 dark:text-stone-400">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}

        {!loading && !folder && (folders.data?.length ?? 0) === 0 && (
          <div className="space-y-2 px-3 py-3">
            <p className="font-khmer text-[13px] text-stone-700 dark:text-stone-300">{t.input.docsNoFolders}</p>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onClose();
                navigate({ name: "files" });
              }}
              className="rounded-lg border border-gold/50 px-3 py-1.5 font-khmer text-[13px] text-amber-700 dark:text-gold hover:bg-gold/10 cursor-pointer"
            >
              {t.input.docsOpenFiles}
            </button>
          </div>
        )}
        {!loading && folder && (files.data?.length ?? 0) === 0 && <p className="px-3 py-3 font-khmer text-[13px] text-stone-600 dark:text-stone-400">{t.input.docsEmptyFolder}</p>}
        {!loading && q && count === 0 && ((folder ? files.data?.length : folders.data?.length) ?? 0) > 0 && (
          <p className="px-3 py-3 font-khmer text-[13px] text-stone-600 dark:text-stone-400">{fmt(t.input.docsNoMatch, { q: query.trim() })}</p>
        )}

        {!folder &&
          folderItems.map((f, i) => (
            <button
              key={f.id}
              type="button"
              role="option"
              aria-selected={i === active}
              data-index={i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => openFolder(f)}
              onMouseEnter={() => setActive(i)}
              className={cn(row(i), "cursor-pointer")}
            >
              <Folder className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-khmer text-[13.5px] font-medium">{f.name}</span>
              <span className="shrink-0 font-khmer text-[11px] text-stone-500">{f.file_count === 1 ? t.files.oneFile : fmt(t.files.filesCount, { n: f.file_count })}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-stone-500" />
            </button>
          ))}

        {folder &&
          fileItems.map((f, i) => {
            const ready = f.status === "ready";
            const Icon = f.mime_type === "application/pdf" ? FileText : FileImage;
            return (
              <button
                key={f.id}
                type="button"
                role="option"
                aria-selected={i === active}
                aria-disabled={!ready}
                data-index={i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                onMouseEnter={() => setActive(i)}
                className={cn(row(i), ready ? "cursor-pointer" : "cursor-default opacity-60")}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium">{f.name}</span>
                  <span className="block truncate font-khmer text-[11px] text-stone-500">
                    {f.status === "processing" ? t.input.docsNotReady : f.status === "failed" ? t.input.docsFailed : fmt(t.files.wordsCount, { n: f.word_count })}
                  </span>
                </span>
                {f.status === "processing" && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700/70 dark:text-gold/70" />}
                {f.status === "failed" && <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />}
              </button>
            );
          })}
      </div>
    </div>
  );
}
