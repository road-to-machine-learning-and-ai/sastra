import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { useDispatch } from "react-redux";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  ShieldCheck,
  Loader2,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  ScanText,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { setResponseLanguage } from "../../chat/chatSlice";
import type { Locale } from "../../../i18n/translations";
import { useTranslation } from "../../../i18n/useTranslation";
import { cn } from "../../../lib/utils";
import { fmt, navigate } from "../../../lib/route";
import { API_BASE, authHeaders } from "../../../config/api";
import {
  apiErrorMessage,
  useExportFileMutation,
  useGetFileQuery,
  useListFoldersQuery,
  useRetranscribeMutation,
  useRewriteMutation,
  useSaveContentMutation,
  useTranslateMutation,
  useUpdateFileMutation,
} from "../workspaceApi";
import type { BlockStyle, BlockType, Paper, PaperSize, Script, Shape, TableData, WorkspaceBlock, WorkspaceContent } from "../types";
import {
  PAPER_SIZES,
  TYPE_DEFAULTS,
  blockHtml,
  countWords,
  defaultPaper,
  newBlockId,
  detectScript,
  emptyBlock,
  htmlToText,
  locate,
  sanitizeHtml,
  textToHtml,
  updateBlock,
} from "./blocks";
import { useOriginal } from "./useOriginal";
import { OriginalPane, type Box, type ToolMode } from "./OriginalPane";
import { PageRail } from "./PageRail";
import { usePdfDocument } from "./pdfDoc";
import { PagePane } from "./PagePane";
import { deleteColumn, deleteRow, emptyTable, insertColumn, insertRow, setCellHtml, toggleHeaderRow } from "./table";
import { Toolbar, type InlineCommand, type InsertKind } from "./Toolbar";
import { formatBytes, typeLabel } from "../format";
import { SidePanel, type TableOp } from "./SidePanel";

type SaveState = "saved" | "unsaved" | "saving" | "error" | "conflict";
type View = "side" | "original" | "edited";

/* ───────── Undo history: snapshots of the whole document ───────── */

interface History {
  content: WorkspaceContent | null;
  past: WorkspaceContent[];
  future: WorkspaceContent[];
}
type HistoryAction =
  | { type: "load"; content: WorkspaceContent }
  | { type: "edit"; content: WorkspaceContent; record: boolean }
  | { type: "undo" }
  | { type: "redo" };

const MAX_HISTORY = 100;

function historyReducer(s: History, a: HistoryAction): History {
  switch (a.type) {
    case "load":
      return { content: a.content, past: [], future: [] };
    case "edit":
      if (!s.content) return s;
      return {
        content: a.content,
        past: a.record ? [...s.past, s.content].slice(-MAX_HISTORY) : s.past,
        future: [],
      };
    case "undo":
      if (!s.content || s.past.length === 0) return s;
      return { content: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.content, ...s.future] };
    case "redo":
      if (!s.content || s.future.length === 0) return s;
      return { content: s.future[0], past: [...s.past, s.content], future: s.future.slice(1) };
  }
}

const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const MAX_PAGES = 30; // the server's limit
const LANGS: [Locale, string][] = [["km", "ខ្មែរ"], ["en", "EN"], ["fr", "FR"], ["zh", "中文"]];

/**
 * A ref callback that keeps `map` in sync with mounted elements. It must return nothing:
 * React 19 calls whatever a callback ref returns as its cleanup.
 */
function trackIn<K>(map: Map<K, HTMLElement>) {
  return (key: K, el: HTMLElement | null): void => {
    if (el) map.set(key, el);
    else map.delete(key);
  };
}

/** The element to put the caret in for a block: the block itself, or a table's first cell. */
function editableIn(holder: HTMLElement | undefined): HTMLElement | null {
  if (!holder) return null;
  return holder.matches("[contenteditable]") ? holder : holder.querySelector<HTMLElement>("[contenteditable]");
}

function readPref(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}
function writePref(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

export default function EditorView({ fileId }: { fileId: string }) {
  const { t: all, locale } = useTranslation();
  const t = all.files;

  const [poll, setPoll] = useState(0);
  const { data, error, isLoading, refetch } = useGetFileQuery(fileId, { pollingInterval: poll, refetchOnMountOrArgChange: true });
  const file = data?.file;
  const { data: folders } = useListFoldersQuery();
  const folder = folders?.find((f) => f.id === file?.folder_id);
  const original = useOriginal(fileId, !!file);
  const isPdf = file?.mime_type === "application/pdf";
  const pdf = usePdfDocument(isPdf ? original.bytes : null);

  // Page proportions of the original (height ÷ width), so the edited pages can match them.
  const [pdfAspects, setPdfAspects] = useState<number[]>([]);
  useEffect(() => {
    const doc = pdf.doc;
    if (!doc) return;
    let cancelled = false;
    Promise.all(
      Array.from({ length: doc.numPages }, (_, i) =>
        doc.getPage(i + 1).then((pg) => {
          const v = pg.getViewport({ scale: 1 });
          return v.height / v.width;
        }),
      ),
    )
      .then((a) => !cancelled && setPdfAspects(a))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pdf.doc]);
  const [imageAspect, setImageAspect] = useState<number | null>(null);
  useEffect(() => {
    if (isPdf || !original.url) return;
    const img = new Image();
    img.onload = () => img.naturalWidth && setImageAspect(img.naturalHeight / img.naturalWidth);
    img.src = original.url;
  }, [isPdf, original.url]);
  const appDispatch = useDispatch();

  const [hist, dispatch] = useReducer(historyReducer, { content: null, past: [], future: [] });
  const [rev, setRev] = useState(0); // remounts blocks so they re-read HTML after undo / AI edits
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => (window.innerWidth < 1024 ? "edited" : "side"));
  const [showBoxes, setShowBoxes] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 1280);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<"rewrite" | "translate" | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [darkCanvas, setDarkCanvas] = useState(false);
  const [split, setSplit] = useState(45);
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceWith, setReplaceWith] = useState("");
  const [suggestion, setSuggestion] = useState<{ id: string; source: string; proposed: string } | null>(null);
  const [mode, setMode] = useState<ToolMode>("select");
  const [railOpen, setRailOpenState] = useState(() => readPref("sastra_editor_rail", window.innerWidth >= 1024));
  const setRailOpen = (open: boolean) => {
    setRailOpenState(open);
    writePref("sastra_editor_rail", open);
  };
  const [activePage, setActivePage] = useState(0);
  /** A selected shape on the new paper (a block and a shape are never selected together). */
  const [shapeSel, setShapeSel] = useState<{ page: number; id: string } | null>(null);
  /** The table cell the caret was last in, for row / column actions. */
  const [activeCell, setActiveCell] = useState<{ blockId: string; r: number; c: number } | null>(null);
  const [isFull, setIsFull] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const contentRef = useRef<WorkspaceContent | null>(null);
  contentRef.current = hist.content;
  const versionRef = useRef(0);
  const editCount = useRef(0);
  const lastRecordAt = useRef(0);
  const loaded = useRef(false);
  const saving = useRef(false);
  const pendingFocus = useRef<{ id: string; atEnd: boolean } | null>(null);
  const blockEls = useRef(new Map<string, HTMLElement>());
  const originalPages = useRef(new Map<number, HTMLElement>());
  const editedPages = useRef(new Map<number, HTMLElement>());
  const originalScroller = useRef<HTMLDivElement>(null);

  const [saveContent] = useSaveContentMutation();
  const [retranscribe] = useRetranscribeMutation();
  const [exportFile, { isLoading: exporting }] = useExportFileMutation();
  const [rewrite] = useRewriteMutation();
  const [translate] = useTranslateMutation();
  const [updateFile] = useUpdateFileMutation();

  // Poll while the AI is transcribing; load the document once it's ready.
  useEffect(() => {
    setPoll(file?.status === "processing" ? 2000 : 0);
    if (file?.status === "processing") loaded.current = false;
  }, [file?.status]);

  useEffect(() => {
    if (loaded.current || !data?.content || data.file.status !== "ready") return;
    loaded.current = true;
    versionRef.current = data.file.version;
    setVersion(data.file.version);
    editCount.current = 0;
    dispatch({ type: "load", content: data.content });
    setRev((r) => r + 1);
    setSaveState("saved");
  }, [data]);

  /* ───────── Saving ───────── */

  const doSave = useCallback(async () => {
    if (saving.current || !contentRef.current) return false;
    saving.current = true;
    setSaveState("saving");
    const startedAt = editCount.current;
    try {
      const r = await saveContent({ id: fileId, content: contentRef.current, base_version: versionRef.current }).unwrap();
      versionRef.current = r.version;
      setVersion(r.version);
      setSaveState(editCount.current === startedAt ? "saved" : "unsaved");
      return true;
    } catch (err) {
      setSaveState((err as { status?: unknown })?.status === 409 ? "conflict" : "error");
      return false;
    } finally {
      saving.current = false;
    }
  }, [fileId, saveContent]);

  // Autosave a moment after the last change; retry a little later after an error.
  useEffect(() => {
    if (saveState !== "unsaved" && saveState !== "error") return;
    const id = window.setTimeout(doSave, saveState === "error" ? 5000 : 1000);
    return () => window.clearTimeout(id);
  }, [saveState, hist.content, doSave]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saveState === "unsaved" || saveState === "saving" || saveState === "error") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  const reloadLatest = async () => {
    loaded.current = false;
    await refetch();
  };

  /* ───────── Editing ───────── */

  const commit = useCallback((next: WorkspaceContent, opts: { record?: boolean; remount?: boolean } = {}) => {
    editCount.current += 1;
    dispatch({ type: "edit", content: next, record: opts.record ?? true });
    if (opts.remount) setRev((r) => r + 1);
    setSaveState((s) => (s === "conflict" ? s : "unsaved"));
  }, []);

  // After blocks remount, put the caret where the edit expects it.
  useEffect(() => {
    const want = pendingFocus.current;
    if (!want) return;
    pendingFocus.current = null;
    const el = editableIn(blockEls.current.get(want.id));
    if (!el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(!want.atEnd);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, [rev]);

  const content = hist.content;
  const selected = content ? locate(content, selectedId) : null;
  const block = selected?.block ?? null;
  const wordCount = useMemo(() => countWords(content), [content]);
  const plainText = useMemo(() => content?.pages.map((p) => p.blocks.map((b) => htmlToText(blockHtml(b))).join("\n")).join("\n\n") ?? "", [content]);
  const characterCount = Array.from(plainText).length;

  // Height ÷ width of the original's first page: picks the paper for files transcribed before papers existed.
  const firstPage = content?.pages[0];
  const originalAspect = isPdf
    ? (pdfAspects[0] ?? null)
    : (imageAspect ?? (firstPage?.width && firstPage.height ? firstPage.height / firstPage.width : null));
  const paper: Paper = content?.paper ?? defaultPaper(originalAspect);
  const totalPages = content?.pages.length ?? file?.page_count ?? 1;
  const currentPage = selected ? selected.page.index : Math.min(activePage, totalPages - 1);
  const shape: Shape | null = (shapeSel && content?.pages[shapeSel.page]?.shapes?.find((x) => x.id === shapeSel.id)) || null;

  const onHtml = useCallback(
    (id: string, html: string) => {
      const c = contentRef.current;
      if (!c) return;
      const now = Date.now();
      const record = now - lastRecordAt.current > 1500; // group a burst of typing into one undo step
      if (record) lastRecordAt.current = now;
      commit(updateBlock(c, id, (b) => ({ ...b, html, script: detectScript(htmlToText(html)) })), { record });
    },
    [commit],
  );

  const insertAfter = (afterId: string | null, newBlock: WorkspaceBlock, pageIndex = currentPage) => {
    const c = contentRef.current;
    if (!c) return;
    const pages = c.pages.map((p) => {
      if (afterId ? !p.blocks.some((b) => b.id === afterId) : p.index !== pageIndex) return p;
      const i = afterId ? p.blocks.findIndex((b) => b.id === afterId) : p.blocks.length - 1;
      const blocks = [...p.blocks];
      blocks.splice(i + 1, 0, newBlock);
      return { ...p, blocks };
    });
    commit({ ...c, pages }, { remount: true });
    setSelectedId(newBlock.id);
    pendingFocus.current = { id: newBlock.id, atEnd: false };
  };

  const onSplit = (id: string, head: string, tail: string) => {
    const c = contentRef.current;
    const found = c && locate(c, id);
    if (!c || !found) return;
    const nextType: BlockType = found.block.type === "list_item" ? "list_item" : "body";
    const tailBlock: WorkspaceBlock = { ...emptyBlock(nextType), html: tail, script: detectScript(htmlToText(tail)) };
    const pages = c.pages.map((p) => {
      if (p.index !== found.page.index) return p;
      const blocks = [...p.blocks];
      blocks.splice(found.index, 1, { ...found.block, html: head }, tailBlock);
      return { ...p, blocks };
    });
    commit({ ...c, pages }, { remount: true });
    setSelectedId(tailBlock.id);
    pendingFocus.current = { id: tailBlock.id, atEnd: false };
  };

  const removeBlock = (id: string, focusPrevious: boolean) => {
    const c = contentRef.current;
    const found = c && locate(c, id);
    if (!c || !found) return;
    const prev = found.page.blocks[found.index - 1] ?? null;
    const pages = c.pages.map((p) => (p.index === found.page.index ? { ...p, blocks: p.blocks.filter((b) => b.id !== id) } : p));
    commit({ ...c, pages }, { remount: true });
    setSelectedId(prev?.id ?? null);
    if (focusPrevious && prev) pendingFocus.current = { id: prev.id, atEnd: true };
  };

  /** A region moved or resized on the original. */
  const onBoxChange = (id: string, box: Box) => {
    const c = contentRef.current;
    if (c) commit(updateBlock(c, id, (b) => ({ ...b, box })));
  };

  /** A new region drawn (or a spot clicked with the Text tool): a new empty block, in reading order. */
  const onCreateBox = (pageIndex: number, box: Box) => {
    const c = contentRef.current;
    if (!c || !c.pages[pageIndex]) return;
    const created: WorkspaceBlock = { ...emptyBlock("body"), box };
    const pages = c.pages.map((p, i) => {
      if (i !== pageIndex) return p;
      const at = p.blocks.findIndex((b) => b.box && (b.box[1] > box[1] || (b.box[1] === box[1] && b.box[0] > box[0])));
      const blocks = [...p.blocks];
      blocks.splice(at === -1 ? blocks.length : at, 0, created);
      return { ...p, blocks };
    });
    commit({ ...c, pages }, { remount: true });
    setSelectedId(created.id);
    pendingFocus.current = { id: created.id, atEnd: false };
  };

  const addPage = () => {
    const c = contentRef.current;
    if (!c || c.pages.length >= MAX_PAGES) return;
    const first = emptyBlock("body");
    const index = c.pages.length;
    commit({ ...c, pages: [...c.pages, { index, width: null, height: null, blocks: [first] }] }, { remount: true });
    setActivePage(index);
    setSelectedId(first.id);
    pendingFocus.current = { id: first.id, atEnd: false };
  };

  /* Paper */
  const setPaper = (patch: Partial<Paper>) => {
    const c = contentRef.current;
    if (c) commit({ ...c, paper: { ...paper, ...patch } });
  };

  /* Tables */
  const onCellHtml = useCallback(
    (blockId: string, r: number, col: number, html: string) => {
      const c = contentRef.current;
      if (!c) return;
      const now = Date.now();
      const record = now - lastRecordAt.current > 1500;
      if (record) lastRecordAt.current = now;
      commit(updateBlock(c, blockId, (b) => (b.table ? { ...b, table: setCellHtml(b.table, r, col, html) } : b)), { record });
    },
    [commit],
  );
  const onCellFocus = useCallback((blockId: string, r: number, c: number) => setActiveCell({ blockId, r, c }), []);
  const onTableOp = (op: TableOp) => {
    const c = contentRef.current;
    if (!c || !block?.table) return;
    const cell = activeCell?.blockId === block.id ? activeCell : { r: block.table.rows.length - 1, c: block.table.rows[0].length - 1 };
    const ops: Record<TableOp, (t: TableData) => TableData> = {
      rowAbove: (t) => insertRow(t, cell.r),
      rowBelow: (t) => insertRow(t, cell.r + 1),
      colLeft: (t) => insertColumn(t, cell.c),
      colRight: (t) => insertColumn(t, cell.c + 1),
      deleteRow: (t) => deleteRow(t, Math.min(cell.r, t.rows.length - 1)),
      deleteColumn: (t) => deleteColumn(t, Math.min(cell.c, t.rows[0].length - 1)),
      headerRow: toggleHeaderRow,
    };
    commit(updateBlock(c, block.id, (b) => (b.table ? { ...b, table: ops[op](b.table) } : b)), { remount: true });
    setActiveCell(null);
  };

  /* Shapes */
  const selectShape = useCallback((page: number, id: string) => {
    setShapeSel({ page, id });
    setSelectedId(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, []);
  const updateShape = (page: number, id: string, fn: (s: Shape) => Shape) => {
    const c = contentRef.current;
    if (!c) return;
    commit({ ...c, pages: c.pages.map((p, i) => (i === page ? { ...p, shapes: (p.shapes ?? []).map((s) => (s.id === id ? fn(s) : s)) } : p)) });
  };
  const onShapeBox = (page: number, id: string, box: Box) => updateShape(page, id, (s) => ({ ...s, box }));
  const deleteShape = () => {
    const c = contentRef.current;
    if (!c || !shapeSel) return;
    commit({ ...c, pages: c.pages.map((p, i) => (i === shapeSel.page ? { ...p, shapes: (p.shapes ?? []).filter((s) => s.id !== shapeSel.id) } : p)) });
    setShapeSel(null);
  };

  /* Insert menu */
  const onInsert = (kind: InsertKind) => {
    const c = contentRef.current;
    if (!c) return;
    const pageIndex = Math.min(currentPage, c.pages.length - 1);
    if (kind === "text") return insertAfter(selectedId, emptyBlock("body"), pageIndex);
    if (kind === "table") return insertAfter(selectedId, { ...emptyBlock("table"), table: emptyTable(3, 3) }, pageIndex);
    const created: Shape = {
      id: `s${newBlockId()}`,
      kind,
      box: kind === "line" ? [0.2, 0.5, 0.6, 0] : kind === "ellipse" ? [0.35, 0.35, 0.3, 0.15] : [0.25, 0.35, 0.5, 0.15],
      stroke: "#262624",
      fill: null,
      strokeWidth: 2,
    };
    commit({ ...c, pages: c.pages.map((p, i) => (i === pageIndex ? { ...p, shapes: [...(p.shapes ?? []), created] } : p)) });
    selectShape(pageIndex, created.id);
  };

  const onStyle = (patch: Partial<BlockStyle>) => {
    const c = contentRef.current;
    if (!c || !selectedId) return;
    commit(updateBlock(c, selectedId, (b) => ({ ...b, style: { ...b.style, ...patch } })));
  };

  const onType = (type: BlockType) => {
    const c = contentRef.current;
    if (!c || !selectedId) return;
    // Size, weight and italics follow the new type; colours, font and alignment stay.
    commit(updateBlock(c, selectedId, (b) => ({ ...b, type, style: { ...b.style, fontSize: undefined, fontWeight: undefined, italic: undefined, lineHeight: undefined } })));
  };

  const onScript = (script: Script) => {
    const c = contentRef.current;
    if (c && selectedId) commit(updateBlock(c, selectedId, (b) => ({ ...b, script })));
  };

  /** Format the selected words if there is a selection inside the block, otherwise the whole block. */
  const onInline = (cmd: InlineCommand, value?: string) => {
    const c = contentRef.current;
    if (!c || !selectedId || !block) return;
    const el = blockEls.current.get(selectedId);
    const sel = window.getSelection();
    const inBlock = !!el && !!sel && !sel.isCollapsed && el.contains(sel.anchorNode) && el.contains(sel.focusNode);
    if (inBlock && el) {
      document.execCommand("styleWithCSS", false, String(cmd === "foreColor" || cmd === "hiliteColor"));
      document.execCommand(cmd, false, cmd === "hiliteColor" && !value ? "transparent" : value);
      if (block.type === "table") {
        // Read back the cell that was formatted.
        const cellEl = (sel?.anchorNode instanceof Element ? sel.anchorNode : sel?.anchorNode?.parentElement)?.closest<HTMLElement>("[data-cell]");
        if (cellEl) cellEl.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
      commit(updateBlock(c, selectedId, (b) => ({ ...b, html: sanitizeHtml(el.innerHTML) })));
      return;
    }
    const s = { ...TYPE_DEFAULTS[block.type], ...block.style };
    if (cmd === "bold") onStyle({ fontWeight: (s.fontWeight ?? 400) >= 600 ? 400 : 700 });
    if (cmd === "italic") onStyle({ italic: !s.italic });
    if (cmd === "underline") onStyle({ underline: !s.underline });
    if (cmd === "foreColor") onStyle({ color: value });
    if (cmd === "hiliteColor") onStyle({ highlight: value || null });
  };

  const replaceText = (id: string, text: string) => {
    const c = contentRef.current;
    if (!c) return;
    commit(updateBlock(c, id, (b) => ({ ...b, html: textToHtml(text), script: detectScript(text) })), { remount: true });
  };

  const replaceMatches = () => {
    const c = contentRef.current;
    if (!c || !findText) return;
    let changed = false;
    const pages = c.pages.map((page) => ({ ...page, blocks: page.blocks.map((b) => {
      if (b.type === "table") return b;
      const holder = document.createElement("div");
      holder.innerHTML = b.html;
      const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      let blockChanged = false;
      while ((node = walker.nextNode())) {
        const value = node.textContent || "";
        if (!value.includes(findText)) continue;
        node.textContent = value.split(findText).join(replaceWith);
        blockChanged = true;
      }
      if (!blockChanged) return b;
      changed = true;
      return { ...b, html: sanitizeHtml(holder.innerHTML), script: detectScript(holder.textContent || "") };
    }) }));
    if (changed) commit({ ...c, pages }, { remount: true });
  };

  const runAi = async (kind: "rewrite" | "translate", target?: "km" | "en" | "fr" | "zh") => {
    if (!block || busy || block.type === "table") return;
    const text = htmlToText(blockHtml(block)).trim();
    if (!text) return;
    const id = block.id;
    setBusy(kind);
    try {
      const r = kind === "rewrite" ? await rewrite({ text }).unwrap() : await translate({ text, target: target ?? "en" }).unwrap();
      setSuggestion({ id, source: text, proposed: r.text });
    } catch (err) {
      toast.error(apiErrorMessage(err, t.failed));
    } finally {
      setBusy(null);
    }
  };

  const undo = useCallback(() => {
    dispatch({ type: "undo" });
    editCount.current += 1;
    setRev((r) => r + 1);
    setSaveState((s) => (s === "conflict" ? s : "unsaved"));
  }, []);
  const redo = useCallback(() => {
    dispatch({ type: "redo" });
    editCount.current += 1;
    setRev((r) => r + 1);
    setSaveState((s) => (s === "conflict" ? s : "unsaved"));
  }, []);

  const shapeKeyRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  shapeKeyRef.current = (e: KeyboardEvent) => {
    if (!shapeSel) return false;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      deleteShape();
      return true;
    }
    if (e.key === "Escape") {
      setShapeSel(null);
      return true;
    }
    return false;
  };

  // Keyboard shortcuts: the editor's own undo (the browser's per-block undo would fight it).
  const onInlineRef = useRef(onInline);
  onInlineRef.current = onInline;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        // V / R / T pick a tool, unless the key is being typed into something.
        const el = e.target as HTMLElement | null;
        if (e.altKey || !el || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
        if (shapeKeyRef.current(e)) return;
        const tool = ({ v: "select", r: "region", t: "text" } as const)[e.key.toLowerCase() as "v" | "r" | "t"];
        if (tool) {
          e.preventDefault();
          setMode(tool);
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (k === "y") {
        e.preventDefault();
        redo();
      } else if (k === "s") {
        e.preventDefault();
        void doSave();
      } else if (k === "b" || k === "i" || k === "u") {
        e.preventDefault();
        onInlineRef.current(k === "b" ? "bold" : k === "i" ? "italic" : "underline");
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [undo, redo, doSave]);

  /* ───────── Selection & scrolling ───────── */

  const selectFromBox = (id: string) => {
    setSelectedId(id);
    setShapeSel(null);
    const holder = blockEls.current.get(id);
    holder?.scrollIntoView({ block: "center", behavior: "smooth" });
    // While adjusting regions, keep the keyboard out of the text.
    const el = editableIn(holder);
    if (mode !== "region") el?.focus({ preventScroll: true });
  };
  const selectFromText = (id: string) => {
    setSelectedId(id);
    setShapeSel(null);
    originalScroller.current?.querySelector(`[data-box-id="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const goToPage = (i: number) => {
    const index = Math.max(0, Math.min(totalPages - 1, i));
    setActivePage(index);
    originalPages.current.get(index)?.scrollIntoView({ block: "start", behavior: "smooth" });
    editedPages.current.get(index)?.scrollIntoView({ block: "start", behavior: "smooth" });
    const first = content?.pages[index]?.blocks[0];
    if (first) setSelectedId(first.id);
  };

  const doExport = async (format: "docx" | "pdf" | "md" | "txt") => {
    setExportOpen(false);
    if (format === "txt") {
      const url = URL.createObjectURL(new Blob([plainText], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${file?.name.replace(/\.[^.]+$/, "") || "document"}.txt`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if ((saveState === "unsaved" || saveState === "error") && !(await doSave())) {
      toast.error(t.saveFailed);
      return;
    }
    try {
      const r = await exportFile({ id: fileId, format }).unwrap();
      const a = document.createElement("a");
      a.href = `${API_BASE}${r.download_url}`;
      a.download = r.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.failed));
    }
  };

  const close = () => {
    if (["unsaved", "saving", "error", "conflict"].includes(saveState) && !window.confirm("Changes have not been saved. Leave the document?")) return;
    navigate(file ? { name: "files", folderId: file.folder_id } : { name: "files" });
  };
  const attach = () => {
    if (!file) return;
    navigate({ name: "chat" });
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("cambo-attach-doc", { detail: { id: file.id, name: file.name } })), 30);
  };
  const rename = async () => {
    if (!file) return;
    const name = window.prompt("Document filename", file.name)?.trim();
    if (!name || name === file.name) return;
    try { await updateFile({ id: file.id, name }).unwrap(); }
    catch (err) { toast.error(apiErrorMessage(err, t.failed)); }
  };
  const downloadOriginal = async () => {
    if (!file) return;
    try {
      const response = await fetch(`${API_BASE}/api/workspace/files/${file.id}/original`, { headers: authHeaders() });
      if (!response.ok) throw new Error(String(response.status));
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error(t.originalUnavailable); }
  };

  useEffect(() => {
    const onChange = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const canFullscreen = typeof document !== "undefined" && !!document.fullscreenEnabled;
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  /* ───────── Render ───────── */

  const saveLabel = {
    saved: t.saved,
    saving: t.saving,
    unsaved: t.unsaved,
    error: t.saveFailed,
    conflict: t.conflict,
  }[saveState];

  const header = (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-panel px-2.5 sm:px-4">
      <button type="button" onClick={close} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-amber-700 dark:hover:text-gold cursor-pointer" title={t.back} aria-label={t.back}>
        <ArrowLeft className="h-4 w-4" />
      </button>
      <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
        <button type="button" onClick={close} className="hidden whitespace-nowrap text-stone-600 dark:text-[#A3AA9E] hover:text-amber-700 dark:hover:text-[#DFB646] sm:inline cursor-pointer">Documents</button>
        <span className="hidden text-stone-400 dark:text-[#A3AA9E] sm:inline">/</span>
        {folder && (
          <>
            <button type="button" onClick={close} className="hidden max-w-[10rem] truncate font-khmer text-stone-600 dark:text-stone-400 hover:text-amber-700 dark:hover:text-gold sm:block cursor-pointer">
              {folder.name}
            </button>
            <span className="hidden text-stone-400 dark:text-stone-600 sm:inline">/</span>
          </>
        )}
        <span className="max-w-[12rem] truncate font-semibold text-stone-900 dark:text-[#F5F3EA]" title={file?.name}>{file?.name ?? t.loading}</span>
      </nav>
      {file && (
        <span className="hidden shrink-0 whitespace-nowrap text-[11px] text-stone-600 dark:text-[#A3AA9E] 2xl:inline">
          {file.mime_type === "application/pdf" ? "PDF" : file.mime_type.split("/")[1].toUpperCase()} · {formatBytes(file.size_bytes)} · {file.page_count === 1 ? t.onePage : file.page_count ? fmt(t.pagesCount, { n: file.page_count }) : "—"}
        </span>
      )}
      {file?.status === "ready" && (
        <span className={cn("hidden shrink-0 whitespace-nowrap items-center gap-1.5 text-xs md:inline-flex", saveState === "error" || saveState === "conflict" ? "text-rose-600 dark:text-rose-300" : "text-stone-600 dark:text-stone-400")} role="status">
          <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-[11px] text-stone-700 dark:text-stone-300">v{version}</span>
          {saveState === "saving" && <Loader2 className="h-3 w-3 animate-spin" />}
          {saveState === "saved" && <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />}
          <span className="max-w-[12rem] truncate">{saveLabel}</span>
          {saveState === "conflict" && (
            <button type="button" onClick={reloadLatest} className="rounded-md border border-rose-400/50 px-2 py-0.5 text-rose-200 hover:bg-rose-500/10 cursor-pointer">
              {t.reload}
            </button>
          )}
        </span>
      )}
      <span className="flex-1" />

      {file?.status === "ready" && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => void doSave()} disabled={saveState === "saved" || saveState === "saving"} className="hidden shrink-0 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-stone-900 dark:text-[#F5F3EA] hover:border-gold disabled:opacity-45 sm:inline-flex cursor-pointer">Save</button>
          <button type="button" onClick={attach} className="hidden shrink-0 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-stone-900 dark:text-[#F5F3EA] hover:border-gold xl:inline-flex cursor-pointer">Ask AI</button>
          <div className="hidden shrink-0 items-center rounded-xl border border-line bg-surface p-0.5 sm:flex" role="radiogroup" aria-label={t.viewSide}>
            {([["original", t.viewOriginal], ["edited", t.viewEdited], ["side", t.viewSide]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={view === id}
                onClick={() => setView(id)}
                className={cn("whitespace-nowrap rounded-lg px-2.5 py-1 font-khmer text-xs transition-colors cursor-pointer", view === id ? "bg-raised text-amber-700 dark:text-gold" : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100", id === "side" && "hidden lg:block")}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowBoxes((s) => !s)}
            aria-pressed={showBoxes}
            className={cn(
              "hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors md:inline-flex cursor-pointer",
              showBoxes ? "border-gold/40 bg-gold/10 text-amber-800 dark:text-gold" : "border-line bg-surface text-stone-700 dark:text-stone-300 hover:bg-raised",
            )}
          >
            <ScanText className="h-3.5 w-3.5" />
            <span>{showBoxes ? t.hideBoxes : t.showBoxes}</span>
          </button>
          <div className="hidden shrink-0 items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5 sm:flex" role="group" aria-label={t.paper}>
            <select
              value={paper.size}
              onChange={(e) => setPaper({ size: e.target.value as PaperSize })}
              aria-label={t.paper}
              title={t.paper}
              className="h-7 rounded-lg bg-transparent px-1.5 text-xs text-stone-800 dark:text-stone-200 hover:bg-raised focus:outline-none cursor-pointer"
            >
              {PAPER_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            <button
              type="button"
              onClick={() => setPaper({ orientation: paper.orientation === "portrait" ? "landscape" : "portrait" })}
              aria-label={paper.orientation === "portrait" ? t.portrait : t.landscape}
              title={paper.orientation === "portrait" ? t.portrait : t.landscape}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-amber-700 dark:hover:text-gold cursor-pointer"
            >
              {paper.orientation === "portrait" ? <RectangleVertical className="h-4 w-4" /> : <RectangleHorizontal className="h-4 w-4" />}
            </button>
          </div>
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              aria-expanded={exportOpen}
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-gold px-3 py-1.5 text-xs font-semibold text-black hover:brightness-110 cursor-pointer"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{exporting ? t.exporting : t.export}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-44 rounded-xl border border-line-strong bg-surface p-1 shadow-2xl" role="menu">
                {([["docx", t.exportDocx], ["pdf", t.exportPdf], ["md", t.exportMd], ["txt", "Plain text (.txt)"]] as const).map(([f, label]) => (
                  <button key={f} type="button" role="menuitem" onClick={() => doExport(f)} className="block w-full rounded-lg px-3 py-2 text-left text-[13px] text-stone-800 dark:text-stone-200 hover:bg-raised cursor-pointer">
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="relative shrink-0">
            <button type="button" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} className="whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-stone-900 dark:text-[#F5F3EA] hover:border-gold cursor-pointer">More <ChevronDown className="inline h-3 w-3" /></button>
            {moreOpen && <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl border border-line-strong bg-surface p-1.5 shadow-2xl">
              <button type="button" onClick={() => { setMoreOpen(false); void rename(); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Rename</button>
              <button type="button" onClick={() => { setMoreOpen(false); void downloadOriginal(); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Download original</button>
              <button type="button" onClick={() => { setMoreOpen(false); if (window.confirm("Re-transcribing will replace this document's corrected text. Continue?")) void retranscribe(file.id).unwrap().catch((err) => toast.error(apiErrorMessage(err, t.failed))); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Re-transcribe</button>
              <button type="button" onClick={() => { setMoreOpen(false); setFindOpen(true); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Find and replace</button>
              <button type="button" onClick={() => { setMoreOpen(false); setDarkCanvas((v) => !v); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">{darkCanvas ? "Light canvas" : "Dark canvas"}</button>
              <button type="button" onClick={() => { setMoreOpen(false); setFocusMode((v) => !v); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">{focusMode ? "Exit focus mode" : "Focus mode"}</button>
              <button type="button" onClick={() => { setMoreOpen(false); void navigator.clipboard.writeText(plainText).catch(() => toast.error(t.failed)); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Copy all text</button>
              <button type="button" onClick={() => { setMoreOpen(false); attach(); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised xl:hidden cursor-pointer">Attach to Ask AI</button>
              <div className="mt-1 border-t border-line px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-stone-600 dark:text-[#A3AA9E]">{all.settings.prefs.interfaceLanguage}</span>
                <select
                  value={locale}
                  onChange={(e) => appDispatch(setResponseLanguage(e.target.value as Locale))}
                  aria-label={all.settings.prefs.interfaceLanguage}
                  className="h-7 rounded-md border border-line bg-panel px-1.5 font-khmer text-xs text-stone-800 dark:text-stone-200 focus:outline-none cursor-pointer"
                >
                  {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </div>
              <div className="border-t border-line px-3 py-2 text-[11px] text-stone-600 dark:text-[#A3AA9E]">OCR review and version history require backend support.</div>
            </div>}
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            aria-pressed={panelOpen}
            className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-raised cursor-pointer", panelOpen ? "text-amber-700 dark:text-gold bg-gold/10" : "text-stone-700 dark:text-stone-300")}
            title={t.design}
            aria-label={t.design}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      )}
    </header>
  );

  if (isLoading || (!file && !error)) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-basalt">
        {header}
        <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-basalt">
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <AlertTriangle className="h-8 w-8 text-rose-300" />
          <p className="font-khmer text-stone-800 dark:text-stone-200">{t.notFound}</p>
          <button type="button" onClick={() => navigate({ name: "files" })} className="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-stone-800 dark:text-stone-200 hover:text-amber-700 dark:hover:text-gold cursor-pointer">{t.back}</button>
        </div>
      </div>
    );
  }

  if (file.status !== "ready" || !content) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-basalt">
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          {file.status === "failed" ? (
            <>
              <AlertTriangle className="h-8 w-8 text-rose-300" />
              <p className="max-w-md font-khmer text-stone-800 dark:text-stone-200">{fmt(t.failedHere, { error: file.error ?? "" })}</p>
              <button type="button" onClick={() => retranscribe(file.id)} className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-black cursor-pointer">
                <RotateCcw className="h-4 w-4" />
                {t.retry}
              </button>
            </>
          ) : (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-gold" />
              <p className="font-khmer text-stone-800 dark:text-stone-200">
                {file.progress && file.progress.total > 1 ? fmt(t.processingPages, file.progress) : t.stillProcessing}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  const zoomIndex = ZOOMS.indexOf(zoom);

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col overflow-hidden bg-basalt">
      {!focusMode && header}
      {!focusMode && <Toolbar
        t={t}
        block={block}
        mode={mode}
        onMode={setMode}
        canUndo={hist.past.length > 0}
        canRedo={hist.future.length > 0}
        busy={busy}
        onUndo={undo}
        onRedo={redo}
        onType={onType}
        onStyle={onStyle}
        onInline={onInline}
        onRewrite={() => runAi("rewrite")}
        onTranslate={(target) => runAi("translate", target)}
        onInsert={onInsert}
      />}

      {findOpen && <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2 text-sm">
        <Search className="h-4 w-4 text-amber-700 dark:text-[#DFB646]" />
        <input value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find text" aria-label="Find text" className="rounded border border-line bg-basalt px-2 py-1 text-stone-900 dark:text-[#F5F3EA]" />
        <input value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} placeholder="Replace with" aria-label="Replace with" className="rounded border border-line bg-basalt px-2 py-1 text-stone-900 dark:text-[#F5F3EA]" />
        <span className="text-xs text-stone-600 dark:text-[#A3AA9E]">{findText ? plainText.split(findText).length - 1 : 0} matches</span>
        <button type="button" onClick={replaceMatches} disabled={!findText} className="rounded bg-[#DFB646] px-3 py-1 font-semibold text-[#111510] disabled:opacity-40">Replace all</button>
        <button type="button" onClick={() => setFindOpen(false)} aria-label="Close find and replace" title="Close find and replace"><X className="h-4 w-4 text-stone-600 dark:text-[#A3AA9E]" /></button>
      </div>}
      {suggestion && <div className="flex shrink-0 items-start gap-3 border-b border-line bg-raised px-4 py-3 text-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-[#DFB646]" />
        <div className="min-w-0 flex-1"><strong className="text-stone-900 dark:text-[#F5F3EA]">AI suggestion</strong><p className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap font-['Noto_Serif_Khmer'] text-stone-900 dark:text-[#F5F3EA]">{suggestion.proposed}</p></div>
        <button type="button" onClick={() => {
          const current = contentRef.current && locate(contentRef.current, suggestion.id)?.block;
          if (!current || htmlToText(blockHtml(current)).trim() !== suggestion.source) {
            toast.error("This text changed after the suggestion was created. Review it again before applying.");
          } else replaceText(suggestion.id, suggestion.proposed);
          setSuggestion(null);
        }} className="rounded bg-[#DFB646] px-3 py-1 font-semibold text-[#111510]">Accept</button>
        <button type="button" onClick={() => setSuggestion(null)} className="rounded border border-line px-3 py-1 text-stone-900 dark:text-[#F5F3EA]">Reject</button>
      </div>}

      <div className="relative flex min-h-0 flex-1">
        {railOpen && totalPages > 1 && !focusMode && (
          <div className="hidden md:flex">
            <PageRail
              t={t}
              content={content}
              current={currentPage}
              imageUrl={file.mime_type === "application/pdf" ? null : original.url}
              pdf={pdf.doc}
              canAdd={content.pages.length < MAX_PAGES}
              onGo={goToPage}
              onAdd={addPage}
              onHide={() => setRailOpen(false)}
            />
          </div>
        )}
        {view !== "edited" && (
          <div ref={originalScroller} style={view === "side" ? { width: `${split}%` } : undefined} className={cn("min-h-0 overflow-auto scrollbar-thin bg-panel", view === "side" ? "hidden shrink-0 lg:block" : "flex-1")} aria-label={t.original}>
            <OriginalPane
              mimeType={file.mime_type}
              url={original.url}
              pdf={pdf}
              failed={original.error}
              unavailable={t.originalUnavailable}
              content={content}
              selectedId={selectedId}
              showBoxes={showBoxes}
              zoom={zoom}
              mode={mode}
              onSelect={selectFromBox}
              onBoxChange={onBoxChange}
              onCreateBox={onCreateBox}
              pageRef={trackIn(originalPages.current)}
            />
          </div>
        )}
        {view === "side" && <div role="separator" aria-label="Resize original and text panels" aria-orientation="vertical" aria-valuenow={split} tabIndex={0} onKeyDown={(e) => { if (e.key === "ArrowLeft") setSplit((n) => Math.max(25, n - 5)); if (e.key === "ArrowRight") setSplit((n) => Math.min(70, n + 5)); }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.buttons !== 1) return; const area = e.currentTarget.parentElement; if (!area) return; setSplit(Math.max(25, Math.min(70, ((e.clientX - area.getBoundingClientRect().left) / area.clientWidth) * 100))); }} className="hidden w-1.5 shrink-0 cursor-col-resize bg-line hover:bg-[#DFB646] focus:bg-[#DFB646] lg:block" />}
        {view !== "original" && (
          <div className={cn("min-h-0 min-w-0 flex-1 overflow-y-auto scrollbar-thin", darkCanvas ? "editor-dark-canvas bg-[#111510]" : "bg-surface dark:bg-[#252D23]")} aria-label={t.edited}>
            <PagePane
              content={content}
              paper={paper}
              selectedId={selectedId}
              selectedShapeId={shapeSel?.id ?? null}
              rev={rev}
              zoom={zoom}
              labels={{
                emptyPage: t.emptyPage,
                page: (n) => fmt(t.page, { n }),
                block: (b) => typeLabel(t, b.type),
                cell: (r, c) => fmt(t.cellLabel, { r, c }),
                shape: (x) => ({ rect: t.shapeRect, ellipse: t.shapeEllipse, line: t.shapeLine })[x.kind],
                overflow: fmt(t.pageOverflow, { size: paper.size }),
              }}
              onSelect={selectFromText}
              onHtml={onHtml}
              onSplit={onSplit}
              onRemoveEmpty={(id) => removeBlock(id, true)}
              onCellHtml={onCellHtml}
              onCellFocus={onCellFocus}
              onSelectShape={selectShape}
              onShapeBox={onShapeBox}
              blockRef={trackIn(blockEls.current)}
              pageRef={trackIn(editedPages.current)}
            />
          </div>
        )}

        {panelOpen && !focusMode && (
          <aside className="absolute inset-y-0 right-0 z-30 w-80 max-w-[90vw] border-l border-line bg-panel shadow-2xl xl:static xl:shadow-none" aria-label={t.design}>
            <button type="button" onClick={() => setPanelOpen(false)} className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 dark:text-stone-400 hover:bg-raised xl:hidden" aria-label={t.cancel}>
              <X className="h-4 w-4" />
            </button>
            <SidePanel
              t={t}
              locale={locale}
              file={file}
              version={version}
              wordCount={wordCount}
              block={block}
              shape={shape}
              paper={paper}
              onType={onType}
              onStyle={onStyle}
              onScript={onScript}
              onAddBlock={() => onInsert("text")}
              onDeleteBlock={() => selectedId && removeBlock(selectedId, false)}
              onTableOp={onTableOp}
              onShape={(patch) => shapeSel && updateShape(shapeSel.page, shapeSel.id, (x) => ({ ...x, ...patch }))}
              onDeleteShape={deleteShape}
              onPaper={setPaper}
            />
          </aside>
        )}
      </div>

      <footer className="flex h-10 shrink-0 items-center gap-3 border-t border-line bg-panel px-3 text-xs text-stone-600 dark:text-[#A3AA9E]">
        {totalPages === 1 && <button type="button" onClick={addPage} disabled={content.pages.length >= MAX_PAGES} className="whitespace-nowrap rounded-md px-2 py-1 text-amber-700 dark:text-gold hover:bg-raised disabled:opacity-45 cursor-pointer">{t.addPage}</button>}
        <button
          type="button"
          onClick={() => setRailOpen(!railOpen)}
          aria-pressed={railOpen}
          className={cn("hidden h-7 w-7 items-center justify-center rounded hover:bg-raised md:flex cursor-pointer", railOpen ? "text-amber-700 dark:text-gold" : "text-stone-600 dark:text-stone-400", totalPages <= 1 && "hidden")}
          title={railOpen ? t.hidePages : t.showPages}
          aria-label={railOpen ? t.hidePages : t.showPages}
        >
          <PanelLeftOpen className="h-3.5 w-3.5" />
        </button>
        <div className="flex shrink-0 items-center gap-1 whitespace-nowrap">
          <button type="button" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 0} className="flex h-7 w-7 items-center justify-center rounded hover:bg-raised disabled:opacity-35 cursor-pointer" aria-label={t.prevPage}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="tabular-nums">{fmt(t.pageOf, { n: currentPage + 1, total: totalPages })}</span>
          <button type="button" onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= totalPages - 1} className="flex h-7 w-7 items-center justify-center rounded hover:bg-raised disabled:opacity-35 cursor-pointer" aria-label={t.nextPage}>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <span className="shrink-0 whitespace-nowrap">{fmt(t.wordsCount, { n: wordCount })}</span>
        <span className="hidden shrink-0 whitespace-nowrap sm:inline">{characterCount.toLocaleString()} characters</span>
        <span className="hidden shrink-0 whitespace-nowrap lg:inline" title="The OCR service does not supply confidence or verification data">OCR review unavailable</span>
        {block && <span className="hidden shrink-0 font-khmer sm:inline">{{ khmer: t.scriptKhmer, latin: t.scriptLatin, mixed: t.scriptMixed }[block.script]}</span>}
        <span className="hidden max-w-[14rem] truncate text-stone-600 dark:text-stone-500 lg:inline" title={file.name}>{file.name}</span>
        <span className="hidden min-w-0 flex-1 truncate text-center font-khmer text-stone-600 dark:text-stone-500 xl:inline">
          {{ select: t.toolSelectHint, region: t.toolRegionHint, text: t.toolTextHint }[mode]}
        </span>
        <span className="flex-1 xl:hidden" />
        <span className="md:hidden" role="status">{saveLabel}</span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setZoom(ZOOMS[Math.max(0, zoomIndex - 1)])} disabled={zoomIndex <= 0} className="flex h-6 w-6 items-center justify-center rounded hover:bg-raised disabled:opacity-30 cursor-pointer" aria-label={t.zoomOut}>
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => setZoom(1)} className="w-11 text-center tabular-nums hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer">{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)])} disabled={zoomIndex >= ZOOMS.length - 1} className="flex h-6 w-6 items-center justify-center rounded hover:bg-raised disabled:opacity-30 cursor-pointer" aria-label={t.zoomIn}>
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
        {canFullscreen && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
            title={isFull ? t.exitFullscreen : t.fullscreen}
            aria-label={isFull ? t.exitFullscreen : t.fullscreen}
          >
            {isFull ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}
      </footer>
    </div>
  );
}
