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
  CircleHelp,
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
} from "lucide-react";
import { setResponseLanguage } from "../../chat/chatSlice";
import type { Locale } from "../../../i18n/translations";
import { useTranslation } from "../../../i18n/useTranslation";
import { cn } from "../../../lib/utils";
import { fmt, navigate } from "../../../lib/route";
import { API_BASE, authHeaders, downloadAuthenticated } from "../../../config/api";
import {
  apiErrorMessage,
  useExportFileMutation,
  useGetElementsQuery,
  useGetFileQuery,
  useListFoldersQuery,
  useRetranscribeMutation,
  useRewriteMutation,
  useSaveContentMutation,
  useTranslateMutation,
  useUpdateFileMutation,
} from "../workspaceApi";
import type { BlockStyle, BlockType, Paper, PaperSize, Shape, TableData, WorkspaceBlock, WorkspaceContent } from "../types";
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
  paperPx,
  sanitizeHtml,
  textToHtml,
  updateBlock,
} from "./blocks";
import { alignBox, framesFromRects, isFreePage, moveLayer, newFrame, nudgeBox, toFlow, type LayerMove, type PageAlign, type Rect } from "./canvas";
import { useOriginal } from "./useOriginal";
import { EditorTour } from "./EditorTour";
import { ElementsPanel, type ElementsTab } from "./ElementsPanel";
import type { PictureChoice } from "./pictures";
import { editorTourSteps, TOUR_SEEN_KEY } from "./tourSteps";
import { OriginalPane, type Box, type ToolMode } from "./OriginalPane";
import { PageRail } from "./PageRail";
import { usePdfDocument } from "./pdfDoc";
import { PagePane } from "./PagePane";
import { TemplateGallery } from "../templates/TemplateGallery";
import { templatePages, type DocTemplate } from "../templates/catalog";
import { applyDocStyle } from "../styles/docStyles";
import { deleteColumn, deleteRow, emptyTable, insertColumn, insertRow, setCellHtml, toggleBorders, toggleHeaderRow } from "./table";
import { Toolbar, type InlineCommand, type InsertKind } from "./Toolbar";
import { formatBytes, typeLabel } from "../format";
import { SidePanel, type TableOp } from "./SidePanel";
import { SidebarToggle } from "../../../components/SidebarToggle";
import { blocksToCheck, findTextRanges, keepPresent, setUncertainHighlight } from "./uncertain";
import { ZoomControls } from "./ZoomControls";
import { clampZoom, computeFitZoom, stepZoom, useElementSize, usePinchZoom, type ZoomMode } from "./zoom";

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
/** The text position under a screen point (where a click should put the caret), or null. */
function caretRangeAt(x: number, y: number): Range | null {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  if (typeof document.caretRangeFromPoint === "function") return document.caretRangeFromPoint(x, y);
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (!pos) return null;
  const range = document.createRange();
  range.setStart(pos.offsetNode, pos.offset);
  range.collapse(true);
  return range;
}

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
  /** False for a document written here (from a template): no scan beside it, nothing to read again. */
  const scanned = file?.has_original !== false;
  const scannedRef = useRef(scanned);
  scannedRef.current = scanned;
  const { data: folders } = useListFoldersQuery();
  const folder = folders?.find((f) => f.id === file?.folder_id);
  const original = useOriginal(fileId, !!file && scanned);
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
  /** Free layout: the block being typed in (otherwise a selected block moves, like on a slide). */
  const [editingId, setEditingId] = useState<string | null>(null);
  const pendingCaret = useRef<{ id: string; point?: [number, number] } | null>(null);
  const [caretTick, setCaretTick] = useState(0);
  const [view, setView] = useState<View>(() => (window.innerWidth < 1024 ? "edited" : "side"));
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  // The elements panel (Canva-like): which tab, and whether a pick replaces the selected picture.
  const [elementsOpen, setElementsOpen] = useState(false);
  const [elementsTab, setElementsTab] = useState<ElementsTab>("elements");
  const [replacing, setReplacing] = useState(false);
  const [jumpTo, setJumpTo] = useState<number | null>(null);
  const [showBoxes, setShowBoxes] = useState(true);
  const shown: View = scanned ? view : "edited";
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit-width");
  const [customZoom, setCustomZoom] = useState(1);
  const [originalEl, setOriginalEl] = useState<HTMLDivElement | null>(null);
  const [editedEl, setEditedEl] = useState<HTMLDivElement | null>(null);
  const originalSize = useElementSize(originalEl);
  const editedSize = useElementSize(editedEl);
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
  const paperSize = paperPx(paper);
  const editedEffectiveZoom = useMemo(() => {
    if (zoomMode === "custom") return customZoom;
    return computeFitZoom(editedSize.width, editedSize.height, paperSize.width, paperSize.height, zoomMode, { x: 48, y: 48 });
  }, [zoomMode, customZoom, editedSize.width, editedSize.height, paperSize.width, paperSize.height]);
  const originalEffectiveZoom = useMemo(() => {
    if (zoomMode === "custom") return customZoom;
    if (shown !== "edited" && originalSize.width > 0) {
      return computeFitZoom(originalSize.width, originalSize.height, paperSize.width, paperSize.height, zoomMode, { x: 48, y: 48 });
    }
    return editedEffectiveZoom;
  }, [zoomMode, customZoom, shown, originalSize.width, originalSize.height, paperSize.width, paperSize.height, editedEffectiveZoom]);
  const effectiveZoom = shown === "original" ? originalEffectiveZoom : editedEffectiveZoom;
  const effectiveZoomRef = useRef(effectiveZoom);
  effectiveZoomRef.current = effectiveZoom;
  const onPinchZoom = useCallback((factor: number) => {
    setZoomMode("custom");
    setCustomZoom(clampZoom(effectiveZoomRef.current * factor));
  }, []);
  usePinchZoom(originalEl, onPinchZoom, !templatesOpen);
  usePinchZoom(editedEl, onPinchZoom, !templatesOpen);
  const editedSheetWidth = editedSize.width > 0 || zoomMode === "custom" ? Math.round(paperSize.width * editedEffectiveZoom) : null;
  const originalSheetWidth = originalSize.width > 0 || zoomMode === "custom" ? Math.round(paperSize.width * originalEffectiveZoom) : null;
  const totalPages = content?.pages.length ?? file?.page_count ?? 1;
  const currentPage = selected ? selected.page.index : Math.min(activePage, totalPages - 1);
  const shape: Shape | null = (shapeSel && content?.pages[shapeSel.page]?.shapes?.find((x) => x.id === shapeSel.id)) || null;
  // The built-in elements' names and settings: for the panel, and for a selected element's settings.
  const { data: elementsManifest } = useGetElementsQuery(undefined, { skip: !elementsOpen && shape?.kind !== "image" });
  const elementInfo = (src: string | undefined) => (src?.startsWith("element:") ? elementsManifest?.elements.find((e) => e.name === src.slice(8)) : undefined);

  const onHtml = useCallback(
    (id: string, html: string) => {
      const c = contentRef.current;
      if (!c) return;
      const now = Date.now();
      const record = now - lastRecordAt.current > 1500; // group a burst of typing into one undo step
      if (record) lastRecordAt.current = now;
      commit(updateBlock(c, id, (b) => {
        const text = htmlToText(html);
        return { ...b, html, script: detectScript(text), uncertain: keepPresent(b.uncertain, text) };
      }), { record });
    },
    [commit],
  );

  /* ───────── Words the OCR wasn't sure of ───────── */

  const toCheck = useMemo(() => blocksToCheck(content), [content]);
  const uncertainCount = toCheck.reduce((n, b) => n + (b.uncertain?.length ?? 0), 0);

  // Re-highlight after every render that can change the text or the block elements.
  useEffect(() => {
    const ranges: Range[] = [];
    for (const b of toCheck) {
      const el = blockEls.current.get(b.id);
      if (el && b.uncertain) ranges.push(...findTextRanges(el, b.uncertain));
    }
    setUncertainHighlight(ranges);
  }, [toCheck, rev, view, effectiveZoom]);
  useEffect(() => () => setUncertainHighlight([]), []);

  const nextToCheck = () => {
    if (!toCheck.length) return;
    const i = toCheck.findIndex((b) => b.id === selectedId);
    const next = toCheck[(i + 1) % toCheck.length];
    setSelectedId(next.id);
    blockEls.current.get(next.id)?.scrollIntoView({ block: "center", behavior: "smooth" });
    originalScroller.current?.querySelector(`[data-box-id="${next.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const markChecked = (blockId: string | null) => {
    const c = contentRef.current;
    if (!c) return;
    const pages = c.pages.map((p) => ({
      ...p,
      blocks: p.blocks.map((b) => (b.uncertain && (blockId === null || b.id === blockId) ? { ...b, uncertain: undefined } : b)),
    }));
    commit({ ...c, pages });
  };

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

  /** A template's pages after the document's ("append"), or instead of them ("replace"; Ctrl+Z undoes it). */
  const applyTemplate = (tpl: DocTemplate, built: WorkspaceContent, how: "append" | "replace") => {
    const c = contentRef.current;
    if (!c) return;
    if (how === "replace") {
      commit({ ...c, paper: built.paper ?? c.paper, pages: templatePages(built, 0) }, { remount: true });
      setJumpTo(0);
    } else {
      if (c.pages.length + built.pages.length > MAX_PAGES) {
        toast.error(t.templateTooManyPages);
        return;
      }
      commit({ ...c, pages: [...c.pages, ...templatePages(built, c.pages.length)] }, { remount: true });
      setJumpTo(c.pages.length);
    }
    setSelectedId(null);
    setShapeSel(null);
    setEditingId(null);
    setTemplatesOpen(false);
    toast.success(`${t.templateApplied} ${tpl.name[locale === "km" ? "km" : "en"]}`);
  };
  // Show the template's first page once it is drawn.
  useEffect(() => {
    if (jumpTo === null || !content || jumpTo >= content.pages.length) return;
    setJumpTo(null);
    const index = jumpTo;
    requestAnimationFrame(() => editedPages.current.get(index)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    setActivePage(index);
  }, [jumpTo, content]);
  // A document without a scan has only the Select tool.
  useEffect(() => {
    if (!scanned && mode !== "select") setMode("select");
  }, [scanned, mode]);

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
      commit(updateBlock(c, blockId, (b) => {
        if (!b.table) return b;
        const table = setCellHtml(b.table, r, col, html);
        const text = table.rows.flat().map((cell) => htmlToText(cell.html)).join(" ");
        return { ...b, table, uncertain: keepPresent(b.uncertain, text) };
      }), { record });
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
      borders: toggleBorders,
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

  /* Free layout (like a slide in Canva or PowerPoint) */
  const marginPx = (paper.margin * 96) / 25.4;
  const marginFrac: [number, number] = [marginPx / paperSize.width, marginPx / paperSize.height];
  const freeLayout = !!content?.pages.some(isFreePage);

  /** Type in a free-layout block, with the caret where it was clicked (or at the end). */
  const startEdit = (id: string, point?: [number, number]) => {
    setSelectedId(id);
    setShapeSel(null);
    setEditingId(id);
    pendingCaret.current = { id, point };
    setCaretTick((n) => n + 1);
  };
  useEffect(() => {
    const want = pendingCaret.current;
    if (!want || want.id !== editingId) return;
    pendingCaret.current = null;
    const holder = blockEls.current.get(want.id);
    if (!holder) return;
    const range = want.point ? caretRangeAt(want.point[0], want.point[1]) : null;
    const node = range?.startContainer;
    const at = node ? (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement) : null;
    const hit = at?.closest<HTMLElement>("[contenteditable]") ?? null;
    const inBlock = !!hit && holder.contains(hit);
    const editable = inBlock ? hit : editableIn(holder);
    if (!editable) return;
    editable.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    if (range && inBlock) {
      sel.addRange(range);
      return;
    }
    const end = document.createRange();
    end.selectNodeContents(editable);
    end.collapse(false);
    sel.addRange(end);
  }, [editingId, caretTick]);
  // Selecting something else stops the typing.
  useEffect(() => {
    if (editingId && editingId !== selectedId) setEditingId(null);
  }, [selectedId, editingId]);

  const onDeselect = () => {
    setSelectedId(null);
    setEditingId(null);
    setShapeSel(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
  };
  const onFrame = (id: string, frame: Box) => {
    const c = contentRef.current;
    const tidy = frame.map((v) => Math.round(v * 100000) / 100000) as Box;
    if (c) commit(updateBlock(c, id, (b) => ({ ...b, frame: tidy })));
  };

  /** Every page becomes a canvas: each block gets a frame where it's drawn now, so nothing moves. */
  const toFreeLayout = () => {
    const c = contentRef.current;
    if (!c) return;
    const ratio = paperSize.height / paperSize.width;
    const pages = c.pages.map((p) => {
      if (p.blocks.length === 0 || p.blocks.every((b) => b.frame)) return p;
      const sheet = editedPages.current.get(p.index);
      const rects = new Map<string, Rect>();
      for (const b of p.blocks) {
        const el = blockEls.current.get(b.id);
        if (el) rects.set(b.id, el.getBoundingClientRect());
      }
      const frames = sheet ? framesFromRects(sheet.getBoundingClientRect(), ratio, rects) : new Map<string, Box>();
      // A block that isn't drawn (e.g. a hidden page) goes below the one before it.
      let next = marginFrac[1];
      const blocks = p.blocks.map((b) => {
        const frame = b.frame ?? frames.get(b.id) ?? ([marginFrac[0], next, 1 - 2 * marginFrac[0], 0.04] as Box);
        next = frame[1] + frame[3] + 0.01;
        return b.frame ? b : { ...b, frame };
      });
      return { ...p, blocks };
    });
    commit({ ...c, pages }, { remount: true });
    setEditingId(null);
  };
  /** Back to a document: the frames go and the blocks flow in reading order. */
  const toFlowLayout = () => {
    const c = contentRef.current;
    if (!c) return;
    commit({ ...c, pages: c.pages.map((p) => (isFreePage(p) ? { ...p, blocks: toFlow(p.blocks) } : p)) }, { remount: true });
    setEditingId(null);
  };

  /** The selected item's place on the page: a free-layout block's frame or a shape's box. */
  const selectedBox: Box | null = block?.frame ?? shape?.box ?? null;
  const setSelectedBox = (box: Box) => {
    if (block?.frame) onFrame(block.id, box);
    else if (shapeSel) onShapeBox(shapeSel.page, shapeSel.id, box);
  };
  const onAlignPage = (how: PageAlign) => {
    if (selectedBox) setSelectedBox(alignBox(selectedBox, how, marginFrac[0], marginFrac[1]));
  };
  const onLayer = (move: LayerMove) => {
    const c = contentRef.current;
    if (!c) return;
    if (block?.frame) {
      const found = locate(c, block.id);
      if (found) commit({ ...c, pages: c.pages.map((p) => (p.index === found.page.index ? { ...p, blocks: moveLayer(p.blocks, block.id, move) } : p)) }, { remount: true });
    } else if (shapeSel) {
      commit({ ...c, pages: c.pages.map((p, i) => (i === shapeSel.page ? { ...p, shapes: moveLayer(p.shapes ?? [], shapeSel.id, move) } : p)) });
    }
  };
  const duplicateSelection = () => {
    const c = contentRef.current;
    if (!c) return;
    if (block?.frame) {
      const found = locate(c, block.id);
      if (!found) return;
      const copy: WorkspaceBlock = { ...found.block, id: newBlockId(), frame: nudgeBox(found.block.frame as Box, 0.02, 0.02) };
      delete copy.uncertain;
      commit({
        ...c,
        pages: c.pages.map((p) => {
          if (p.index !== found.page.index) return p;
          const blocks = [...p.blocks];
          blocks.splice(found.index + 1, 0, copy);
          return { ...p, blocks };
        }),
      }, { remount: true });
      setSelectedId(copy.id);
      setEditingId(null);
    } else if (shapeSel && shape) {
      const copy: Shape = { ...shape, id: `s${newBlockId()}`, box: nudgeBox(shape.box, 0.02, 0.02) };
      commit({ ...c, pages: c.pages.map((p, i) => (i === shapeSel.page ? { ...p, shapes: [...(p.shapes ?? []), copy] } : p)) });
      selectShape(shapeSel.page, copy.id);
    }
  };

  /* Pictures (the elements panel) */
  const openElements = (tab: ElementsTab = "elements") => {
    setElementsTab(tab);
    setElementsOpen(true);
  };
  /** A picture's box on the page: `choice.width` of the page wide at its own proportions, centred on (cx, cy). */
  const pictureBox = (choice: PictureChoice, cx = 0.5, cy = 0.4): Box => {
    if (choice.frame) return [0, 0, 1, 1];
    let w = Math.min(0.9, Math.max(0.03, choice.width));
    let h = (w * paperSize.width) / Math.max(0.05, choice.aspect) / paperSize.height;
    if (h > 0.9) {
      w *= 0.9 / h;
      h = 0.9;
    }
    const x = Math.min(1 - w, Math.max(0, cx - w / 2));
    const y = Math.min(1 - h, Math.max(0, cy - h / 2));
    return [x, y, w, h];
  };
  const insertPicture = (choice: PictureChoice, at?: { page: number; x: number; y: number }) => {
    const c = contentRef.current;
    if (!c) return;
    if (replacing && shapeSel && shape?.kind === "image") {
      // Same place and width; the new picture's own proportions.
      const [x, y, w, h] = shape.box;
      const cy = y + h / 2;
      const nh = choice.stretch ? h : Math.min(1, (w * paperSize.width) / Math.max(0.05, choice.aspect) / paperSize.height);
      const ny = Math.min(1 - nh, Math.max(0, cy - nh / 2));
      updateShape(shapeSel.page, shapeSel.id, (s) => ({
        ...s,
        src: choice.src,
        box: [x, ny, w, nh],
        fill: choice.recolor ? s.fill : null,
        stretch: choice.stretch || undefined,
      }));
      setReplacing(false);
      return;
    }
    const pageIndex = at?.page ?? Math.min(currentPage, c.pages.length - 1);
    const created: Shape = {
      id: `s${newBlockId()}`,
      kind: "image",
      src: choice.src,
      box: pictureBox(choice, at?.x, at?.y),
      stroke: "#262624",
      fill: null,
      strokeWidth: 0,
      ...(choice.stretch ? { stretch: true } : {}),
      ...(choice.frame ? { behind: true } : {}),
    };
    commit({ ...c, pages: c.pages.map((p, i) => (i === pageIndex ? { ...p, shapes: [...(p.shapes ?? []), created] } : p)) });
    selectShape(pageIndex, created.id);
  };
  const onDropPicture = (page: number, data: string, x: number, y: number) => {
    try {
      const choice = JSON.parse(data) as PictureChoice;
      if (typeof choice?.src === "string" && /^(element|asset):[a-z0-9-]{1,64}$/.test(choice.src)) insertPicture(choice, { page, x, y });
    } catch {
      /* not a picture from the panel */
    }
  };

  /* Insert menu */
  const onInsert = (kind: InsertKind) => {
    const c = contentRef.current;
    if (!c) return;
    if (kind === "picture") return openElements("uploads");
    const pageIndex = Math.min(currentPage, c.pages.length - 1);
    const freePage = c.pages[pageIndex] && isFreePage(c.pages[pageIndex]) ? c.pages[pageIndex] : null;
    if (freePage && (kind === "text" || kind === "table")) {
      // On a canvas page, a new text box (or table) lands in view, on top.
      const created: WorkspaceBlock = kind === "text"
        ? { ...emptyBlock("body"), frame: newFrame(freePage, 0.4, 0.05) }
        : { ...emptyBlock("table"), table: emptyTable(3, 3), frame: [marginFrac[0], 0.4, 1 - 2 * marginFrac[0], 0.15] };
      commit({ ...c, pages: c.pages.map((p, i) => (i === pageIndex ? { ...p, blocks: [...p.blocks, created] } : p)) }, { remount: true });
      if (kind === "text") startEdit(created.id);
      else {
        setSelectedId(created.id);
        setShapeSel(null);
      }
      return;
    }
    if (kind === "text") return insertAfter(selectedId, emptyBlock("body"), pageIndex);
    if (kind === "table") return insertAfter(selectedId, { ...emptyBlock("table"), table: emptyTable(3, 3) }, pageIndex);
    const created: Shape = {
      id: `s${newBlockId()}`,
      kind: kind as "rect" | "ellipse" | "line",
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

  const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  /** Arrow keys move the selected item 1 px on the paper (10 with Shift). */
  const nudgeBy = (e: KeyboardEvent, box: Box): Box | null => {
    const arrow = ARROWS[e.key];
    if (!arrow) return null;
    const step = e.shiftKey ? 10 : 1;
    return nudgeBox(box, (arrow[0] * step) / paperSize.width, (arrow[1] * step) / paperSize.height);
  };
  const frameKeyRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  frameKeyRef.current = (e: KeyboardEvent) => {
    const framed = block?.frame ? block : null;
    if (framed && editingId === framed.id) {
      if (e.key !== "Escape") return false; // typing
      e.preventDefault();
      setEditingId(null); // stop typing; the box stays selected
      return true;
    }
    if (!framed && !shapeSel) return false;
    const el = e.target as HTMLElement | null;
    const onCanvas = !el || el === document.body || !!el.closest?.("[data-frame-id]");
    if (!onCanvas || e.altKey) return false;
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() !== "d") return false;
      e.preventDefault();
      duplicateSelection();
      return true;
    }
    if (!framed) return false; // shapes: shapeKeyRef
    const moved = nudgeBy(e, framed.frame as Box);
    if (moved) {
      e.preventDefault();
      onFrame(framed.id, moved);
      return true;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeBlock(framed.id, false);
      setSelectedId(null);
      return true;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      startEdit(framed.id);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onDeselect();
      return true;
    }
    return false;
  };

  const shapeKeyRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  shapeKeyRef.current = (e: KeyboardEvent) => {
    if (!shapeSel) return false;
    const moved = shape ? nudgeBy(e, shape.box) : null;
    if (moved) {
      e.preventDefault();
      onShapeBox(shapeSel.page, shapeSel.id, moved);
      return true;
    }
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
  const templatesOpenRef = useRef(templatesOpen);
  templatesOpenRef.current = templatesOpen;
  const tourOpenRef = useRef(tourOpen);
  tourOpenRef.current = tourOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (templatesOpenRef.current || tourOpenRef.current) return;
      if (frameKeyRef.current(e)) return;
      if (!(e.ctrlKey || e.metaKey)) {
        // V / R / T pick a tool, unless the key is being typed into something.
        const el = e.target as HTMLElement | null;
        if (e.altKey || !el || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
        if (shapeKeyRef.current(e)) return;
        const tool = ({ v: "select", r: "region", t: "text" } as const)[e.key.toLowerCase() as "v" | "r" | "t"];
        if (tool && (tool === "select" || scannedRef.current)) {
          e.preventDefault();
          setMode(tool);
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "=" || k === "+") {
        e.preventDefault();
        setZoomMode("custom");
        setCustomZoom(stepZoom(effectiveZoomRef.current, 1));
      } else if (k === "-") {
        e.preventDefault();
        setZoomMode("custom");
        setCustomZoom(stepZoom(effectiveZoomRef.current, -1));
      } else if (k === "0") {
        e.preventDefault();
        setZoomMode("custom");
        setCustomZoom(1);
      } else if (k === "z") {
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
    // While adjusting regions, keep the keyboard out of the text; a free-layout block's box takes it.
    const el = editableIn(holder);
    const framed = !!(contentRef.current && locate(contentRef.current, id)?.block.frame);
    if (mode !== "region" && !framed) el?.focus({ preventScroll: true });
  };
  const selectFromText = (id: string) => {
    setSelectedId(id);
    setShapeSel(null);
    if (id !== editingId) setEditingId(null);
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
      await downloadAuthenticated(r.download_url, r.filename);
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

  /* ───────── Tour ───────── */

  // Everything the tour points at has to be on screen: no focus mode, no menus or gallery over it.
  const startTour = () => {
    setFocusMode(false);
    setExportOpen(false);
    setMoreOpen(false);
    setTemplatesOpen(false);
    setTourOpen(true);
  };
  const endTour = useCallback(() => {
    setTourOpen(false);
    writePref(TOUR_SEEN_KEY, true);
  }, []);
  // The first time someone opens the editor, the tour starts by itself once the document is shown.
  const editorReady = file?.status === "ready" && !!content;
  useEffect(() => {
    if (!editorReady || readPref(TOUR_SEEN_KEY, false)) return;
    const id = window.setTimeout(() => {
      if (!templatesOpenRef.current) setTourOpen(true);
    }, 900);
    return () => window.clearTimeout(id);
  }, [editorReady]);

  /* ───────── Render ───────── */

  const saveLabel = {
    saved: t.saved,
    saving: t.saving,
    unsaved: t.unsaved,
    error: t.saveFailed,
    conflict: t.conflict,
  }[saveState];

  const header = (
    <header className="flex h-14 shrink-0 items-center gap-2 border-0 bg-transparent shadow-none px-2.5 sm:px-4">
      <SidebarToggle />
      <button type="button" onClick={close} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-amber-700 dark:hover:text-gold cursor-pointer" title={t.back} aria-label={t.back}>
        <ArrowLeft className="h-4 w-4" />
      </button>
      <nav data-tour="document" className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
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
          {scanned ? `${file.mime_type === "application/pdf" ? "PDF" : file.mime_type.split("/")[1].toUpperCase()} · ${formatBytes(file.size_bytes)}` : t.writtenDocument} · {file.page_count === 1 ? t.onePage : file.page_count ? fmt(t.pagesCount, { n: file.page_count }) : "—"}
        </span>
      )}
      {file?.status === "ready" && (
        <span data-tour="document" className={cn("hidden shrink-0 whitespace-nowrap items-center gap-1.5 text-xs md:inline-flex", saveState === "error" || saveState === "conflict" ? "text-rose-600 dark:text-rose-300" : "text-stone-600 dark:text-stone-400")} role="status">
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
          <button type="button" data-tour="ask-ai" onClick={attach} className="hidden shrink-0 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-stone-900 dark:text-[#F5F3EA] hover:border-gold xl:inline-flex cursor-pointer">Ask AI</button>
          {scanned && <div data-tour="view" className="hidden shrink-0 items-center rounded-xl border border-line bg-surface p-0.5 sm:flex" role="radiogroup" aria-label={t.viewSide}>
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
          </div>}
          {scanned && <button
            type="button"
            data-tour="view"
            onClick={() => setShowBoxes((s) => !s)}
            aria-pressed={showBoxes}
            className={cn(
              "hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors md:inline-flex cursor-pointer",
              showBoxes ? "border-gold/40 bg-gold/10 text-amber-800 dark:text-gold" : "border-line bg-surface text-stone-700 dark:text-stone-300 hover:bg-raised",
            )}
          >
            <ScanText className="h-3.5 w-3.5" />
            <span>{showBoxes ? t.hideBoxes : t.showBoxes}</span>
          </button>}
          <div data-tour="paper" className="hidden shrink-0 items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5 sm:flex" role="group" aria-label={t.paper}>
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
              data-tour="export"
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
            <button type="button" data-tour="more" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} className="whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-stone-900 dark:text-[#F5F3EA] hover:border-gold cursor-pointer">More <ChevronDown className="inline h-3 w-3" /></button>
            {moreOpen && <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl border border-line-strong bg-surface p-1.5 shadow-2xl">
              <button type="button" onClick={() => { setMoreOpen(false); void rename(); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Rename</button>
              {scanned && <button type="button" onClick={() => { setMoreOpen(false); void downloadOriginal(); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Download original</button>}
              {scanned && <button type="button" onClick={() => { setMoreOpen(false); if (window.confirm("Re-transcribing will replace this document's corrected text. Continue?")) void retranscribe(file.id).unwrap().catch((err) => toast.error(apiErrorMessage(err, t.failed))); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-stone-900 dark:text-[#F5F3EA] hover:bg-raised cursor-pointer">Re-transcribe</button>}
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
            data-tour="help"
            onClick={startTour}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-700 hover:bg-raised hover:text-amber-700 dark:text-stone-300 dark:hover:text-gold cursor-pointer"
            title={t.tour.start}
            aria-label={t.tour.start}
          >
            <CircleHelp className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-tour="panel-toggle"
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
              {/* The server's message may already start with "Transcription failed:"; show it once, in the user's language. */}
              <p className="max-w-md font-khmer text-stone-800 dark:text-stone-200">{fmt(t.failedHere, { error: (file.error ?? "").replace(/^\s*Transcription failed:\s*/i, "") })}</p>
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

  const zoomLabels = {
    zoomIn: t.zoomIn,
    zoomOut: t.zoomOut,
    zoomLevel: t.zoomLevel,
    fitWidth: t.zoomFitWidth,
    fitPage: t.zoomFitPage,
    actualSize: t.zoomActualSize,
  };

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
        freeLayout={freeLayout}
        onFreeLayout={() => (freeLayout ? toFlowLayout() : toFreeLayout())}
        scanTools={scanned}
        onTemplates={() => setTemplatesOpen(true)}
        onElements={() => (elementsOpen ? setElementsOpen(false) : openElements(elementsTab))}
        elementsOpen={elementsOpen}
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
        {focusMode && (
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="absolute right-4 top-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface/90 px-3 py-1.5 text-xs font-medium text-stone-800 shadow-lg backdrop-blur hover:border-gold/60 hover:text-amber-700 dark:text-stone-100 dark:hover:text-gold cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Exit focus mode
          </button>
        )}
        {elementsOpen && !focusMode && (
          <ElementsPanel
            t={t}
            locale={locale}
            tab={elementsTab}
            onTab={setElementsTab}
            replacing={replacing && shape?.kind === "image"}
            onCancelReplace={() => setReplacing(false)}
            onPick={(choice) => insertPicture(choice)}
            onClose={() => {
              setElementsOpen(false);
              setReplacing(false);
            }}
          />
        )}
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
        {shown !== "edited" && (
          <div
            ref={(el) => {
              originalScroller.current = el;
              setOriginalEl(el);
            }}
            style={shown === "side" ? { width: `${split}%` } : undefined}
            data-tour="original"
            className={cn("min-h-0 overflow-auto scrollbar-thin bg-[#E7E3DA] dark:bg-[#151A14]", shown === "side" ? "hidden shrink-0 lg:block" : "flex-1")}
            aria-label={t.original}
          >
            <OriginalPane
              mimeType={file.mime_type}
              url={original.url}
              pdf={pdf}
              failed={original.error}
              unavailable={t.originalUnavailable}
              content={content}
              selectedId={selectedId}
              showBoxes={showBoxes}
              zoom={originalEffectiveZoom}
              sheetWidth={originalSheetWidth}
              mode={mode}
              onSelect={selectFromBox}
              onBoxChange={onBoxChange}
              onCreateBox={onCreateBox}
              pageRef={trackIn(originalPages.current)}
            />
          </div>
        )}
        {shown === "side" && <div role="separator" aria-label="Resize original and text panels" aria-orientation="vertical" aria-valuenow={split} tabIndex={0} onKeyDown={(e) => { if (e.key === "ArrowLeft") setSplit((n) => Math.max(25, n - 5)); if (e.key === "ArrowRight") setSplit((n) => Math.min(70, n + 5)); }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.buttons !== 1) return; const area = e.currentTarget.parentElement; if (!area) return; setSplit(Math.max(25, Math.min(70, ((e.clientX - area.getBoundingClientRect().left) / area.clientWidth) * 100))); }} className="hidden w-1.5 shrink-0 cursor-col-resize bg-line hover:bg-[#DFB646] focus:bg-[#DFB646] lg:block" />}
        {shown !== "original" && (
          <div
            ref={setEditedEl}
            data-tour="page"
            className={cn("min-h-0 min-w-0 flex-1 overflow-auto scrollbar-thin", darkCanvas ? "editor-dark-canvas bg-[#111510]" : "bg-[#ECE8DF] dark:bg-[#1B2119]")}
            aria-label={t.edited}
          >
            {uncertainCount > 0 && (
              <div role="status" className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-amber-400/40 bg-amber-50/95 px-4 py-2 text-xs text-amber-900 backdrop-blur dark:bg-amber-950/90 dark:text-amber-100">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                <span className="min-w-0 flex-1">{fmt(t.uncertainBanner, { n: uncertainCount })}</span>
                <button type="button" onClick={nextToCheck} className="rounded-md border border-amber-500/50 px-2.5 py-1 font-medium hover:bg-amber-100 dark:hover:bg-amber-900">
                  {t.uncertainNext}
                </button>
                {block?.uncertain?.length ? (
                  <button type="button" onClick={() => markChecked(block.id)} className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 px-2.5 py-1 font-medium hover:bg-amber-100 dark:hover:bg-amber-900">
                    <Check className="h-3.5 w-3.5" /> {t.uncertainBlockDone}
                  </button>
                ) : null}
                <button type="button" onClick={() => markChecked(null)} className="rounded-md bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700">
                  {t.uncertainAllDone}
                </button>
              </div>
            )}
            <PagePane
              content={content}
              paper={paper}
              selectedId={selectedId}
              editingId={editingId}
              selectedShapeId={shapeSel?.id ?? null}
              rev={rev}
              zoom={editedEffectiveZoom}
              sheetWidth={editedSheetWidth}
              labels={{
                emptyPage: t.emptyPage,
                page: (n) => fmt(t.page, { n }),
                block: (b) => typeLabel(t, b.type),
                cell: (r, c) => fmt(t.cellLabel, { r, c }),
                shape: (x) => (x.kind === "image" ? ((locale === "km" ? elementInfo(x.src)?.km : elementInfo(x.src)?.en) ?? t.shapeImage) : { rect: t.shapeRect, ellipse: t.shapeEllipse, line: t.shapeLine }[x.kind]),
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
              onStartEdit={startEdit}
              onFrame={onFrame}
              onDeselect={onDeselect}
              onDropPicture={onDropPicture}
              blockRef={trackIn(blockEls.current)}
              pageRef={trackIn(editedPages.current)}
            />
          </div>
        )}

        {panelOpen && !focusMode && (
          <aside data-tour="panel" className="absolute inset-y-0 right-0 z-30 w-80 max-w-[90vw] border-l border-line bg-panel shadow-2xl xl:static xl:shadow-none" aria-label={t.design}>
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
              onAddBlock={() => onInsert("text")}
              onDeleteBlock={() => selectedId && removeBlock(selectedId, false)}
              onTableOp={onTableOp}
              onShape={(patch) => shapeSel && updateShape(shapeSel.page, shapeSel.id, (x) => ({ ...x, ...patch }))}
              onDeleteShape={deleteShape}
              picture={shape?.kind === "image" ? {
                label: (locale === "km" ? elementInfo(shape.src)?.km : elementInfo(shape.src)?.en) ?? "",
                recolor: !!elementInfo(shape.src)?.recolor,
              } : null}
              onReplacePicture={() => {
                setReplacing(true);
                openElements(shape?.src?.startsWith("asset:") ? "uploads" : elementsTab);
              }}
              onPaper={setPaper}
              onDocStyle={(styleId) => { const c = contentRef.current; if (c) commit(applyDocStyle(c, styleId), { remount: true }); }}
              freeLayout={freeLayout}
              onFreeLayout={toFreeLayout}
              arrange={selectedBox ? {
                box: selectedBox,
                paperWidth: paperSize.width,
                paperHeight: paperSize.height,
                onBox: setSelectedBox,
                onAlign: onAlignPage,
                onLayer,
                onDuplicate: duplicateSelection,
              } : null}
            />
          </aside>
        )}
      </div>

      {templatesOpen && <TemplateGallery mode="apply" onClose={() => setTemplatesOpen(false)} onApply={applyTemplate} />}
      <footer className="flex h-10 shrink-0 items-center gap-2.5 border-t border-line bg-panel px-3 text-xs text-stone-600 dark:text-[#A3AA9E]">
        {totalPages === 1 && <button type="button" data-tour="pages" onClick={addPage} disabled={content.pages.length >= MAX_PAGES} className="whitespace-nowrap rounded-md px-2 py-1 text-amber-700 dark:text-gold hover:bg-raised disabled:opacity-45 cursor-pointer">{t.addPage}</button>}
        <button
          type="button"
          data-tour="pages"
          onClick={() => setRailOpen(!railOpen)}
          aria-pressed={railOpen}
          className={cn("hidden h-7 w-7 items-center justify-center rounded hover:bg-raised md:flex cursor-pointer", railOpen ? "text-amber-700 dark:text-gold" : "text-stone-600 dark:text-stone-400", totalPages <= 1 && "hidden")}
          title={railOpen ? t.hidePages : t.showPages}
          aria-label={railOpen ? t.hidePages : t.showPages}
        >
          <PanelLeftOpen className="h-3.5 w-3.5" />
        </button>
        <div data-tour="pages" className="flex shrink-0 items-center gap-1 whitespace-nowrap">
          <button type="button" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 0} className="flex h-7 w-7 items-center justify-center rounded hover:bg-raised disabled:opacity-35 cursor-pointer" aria-label={t.prevPage}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="tabular-nums">{fmt(t.pageOf, { n: currentPage + 1, total: totalPages })}</span>
          <button type="button" onClick={() => goToPage(currentPage + 1)} disabled={currentPage >= totalPages - 1} className="flex h-7 w-7 items-center justify-center rounded hover:bg-raised disabled:opacity-35 cursor-pointer" aria-label={t.nextPage}>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <span className="hidden h-4 w-px bg-line sm:inline-block" aria-hidden="true" />
        <span className="shrink-0 whitespace-nowrap">{fmt(t.wordsCount, { n: wordCount })}</span>
        <span className="hidden shrink-0 whitespace-nowrap sm:inline">{characterCount.toLocaleString()} characters</span>
        {scanned && <span className="hidden shrink-0 whitespace-nowrap 2xl:inline" title="The OCR service does not supply confidence or verification data">OCR review unavailable</span>}
        {block && <span className="hidden shrink-0 rounded bg-raised px-1.5 py-0.5 font-khmer text-[11px] sm:inline">{{ khmer: t.scriptKhmer, latin: t.scriptLatin, mixed: t.scriptMixed }[block.script]}</span>}
        <span className="hidden max-w-[12rem] truncate text-stone-600 dark:text-stone-500 xl:inline" title={file.name}>{file.name}</span>
        {/* Opt-in: this document and the owner's corrections may be used to improve Khmer reading. */}
        {scanned && <label className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap sm:flex" title={t.trainingConsentHelp}>
          <input
            type="checkbox"
            checked={!!file.training_consent}
            onChange={(e) => {
              updateFile({ id: file.id, training_consent: e.target.checked }).unwrap().catch(() => toast.error(t.trainingConsentFailed));
            }}
            aria-describedby="training-consent-help"
            className="h-3.5 w-3.5 cursor-pointer accent-[#D4AF37]"
          />
          {t.trainingConsent}
        </label>}
        <span id="training-consent-help" className="sr-only">{t.trainingConsentHelp}</span>
        <span className="hidden min-w-0 flex-1 truncate text-center font-khmer text-stone-500 dark:text-stone-500 2xl:inline">
          {freeLayout && mode === "select" ? t.freeHint : { select: t.toolSelectHint, region: t.toolRegionHint, text: t.toolTextHint }[mode]}
        </span>
        <span className="flex-1 2xl:hidden" />
        <span className="md:hidden" role="status">{saveLabel}</span>
        <ZoomControls
          tour="zoom"
          mode={zoomMode}
          effectiveZoom={effectiveZoom}
          onMode={setZoomMode}
          onZoom={setCustomZoom}
          labels={zoomLabels}
          showSlider
          menuDirection="up"
        />
        {canFullscreen && (
          <button
            type="button"
            data-tour="zoom"
            onClick={toggleFullscreen}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
            title={isFull ? t.exitFullscreen : t.fullscreen}
            aria-label={isFull ? t.exitFullscreen : t.fullscreen}
          >
            {isFull ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}
      </footer>
      {tourOpen && <EditorTour steps={editorTourSteps(t)} labels={t.tour} onClose={endTour} />}
    </div>
  );
}
