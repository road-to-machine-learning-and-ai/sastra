import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Files,
  Info,
  LayoutTemplate,
  Loader2,
  Maximize2,
  Minimize2,
  Replace,
  Search,
  X,
  ZoomIn,
} from "lucide-react";
import { cn } from "../../../lib/utils";
import { useTranslation } from "../../../i18n/useTranslation";
import { fmt } from "../../../lib/route";
import type { DocStyleId, WorkspaceContent } from "../types";
import { paperPx } from "../editor/blocks";
import { ZoomControls } from "../editor/ZoomControls";
import { clampZoom, computeFitZoom, useElementSize, usePinchZoom, type ZoomMode } from "../editor/zoom";
import { DocStylePicker } from "../styles/DocStylePicker";
import { applyDocStyle, getDocStyle } from "../styles/docStyles";
import { TEMPLATE_CATEGORIES, TEMPLATES, type DocTemplate, type TemplateCategory } from "./catalog";
import { A4 } from "./kit";
import { TemplatePreview } from "./TemplatePreview";

export type TemplateGalleryProps = {
  onClose: () => void;
  busy?: boolean;
} & (
  | { mode: "create"; onCreate: (template: DocTemplate, content: WorkspaceContent) => void }
  | { mode: "apply"; onApply: (template: DocTemplate, content: WorkspaceContent, how: "append" | "replace") => void }
);

const TEMPLATE_ZOOM_MIN = 0.5;
const TEMPLATE_ZOOM_MAX = 2.5;
const TEMPLATE_ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5] as const;

/**
 * Ready-made Khmer documents to start from, with a live zoomable paper inspector
 * so every Moul heading, clause, table, and dotted blank can be read clearly before applying.
 */
export function TemplateGallery(props: TemplateGalleryProps) {
  const { t: all, locale } = useTranslation();
  const t = all.files;
  const titleId = useId();
  const [category, setCategory] = useState<TemplateCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [styleOverride, setStyleOverride] = useState<DocStyleId | null>(null);
  const [previewPage, setPreviewPage] = useState(0);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit-width");
  const [customZoom, setCustomZoom] = useState(1);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [previewScroller, setPreviewScroller] = useState<HTMLDivElement | null>(null);
  const previewPageRefs = useRef(new Map<number, HTMLElement>());
  const previewSize = useElementSize(previewScroller);
  const local = locale === "km" ? "km" : "en";
  const other = local === "km" ? "en" : "km";

  // Built once per opening: previews and the document made from a choice are the same content.
  const built = useMemo(() => new Map(TEMPLATES.map((tpl) => [tpl.id, tpl.build()])), []);

  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        props.onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = query.trim().toLowerCase();
  const shown = TEMPLATES.filter(
    (tpl) =>
      (category === "all" || tpl.category === category) &&
      (!q || `${tpl.name.km} ${tpl.name.en} ${tpl.desc.km} ${tpl.desc.en}`.toLowerCase().includes(q)),
  );
  const counts = useMemo(() => {
    const m = new Map<TemplateCategory, number>();
    for (const tpl of TEMPLATES) m.set(tpl.category, (m.get(tpl.category) ?? 0) + 1);
    return m;
  }, []);
  const selected = TEMPLATES.find((tpl) => tpl.id === selectedId) ?? null;
  const content = useMemo(() => {
    if (!selected) return null;
    const base = built.get(selected.id)!;
    return styleOverride ? applyDocStyle(base, styleOverride) : base;
  }, [selected, built, styleOverride]);
  const pageCount = content?.pages.length ?? 1;
  const safePage = Math.min(previewPage, pageCount - 1);

  const paper = content?.paper ?? A4;
  const paperSize = paperPx(paper);
  const effectiveZoom = useMemo(() => {
    if (zoomMode === "custom") return customZoom;
    return computeFitZoom(previewSize.width, previewSize.height, paperSize.width, paperSize.height, zoomMode, { x: 48, y: 48 });
  }, [zoomMode, customZoom, previewSize.width, previewSize.height, paperSize.width, paperSize.height]);

  const effectiveZoomRef = useRef(effectiveZoom);
  effectiveZoomRef.current = effectiveZoom;
  const onPinch = useCallback((factor: number) => {
    setZoomMode("custom");
    setCustomZoom(clampZoom(effectiveZoomRef.current * factor, TEMPLATE_ZOOM_MIN, TEMPLATE_ZOOM_MAX));
  }, []);
  usePinchZoom(previewScroller, onPinch, !!selected);

  const selectTemplate = (id: string) => {
    setSelectedId(id);
    setStyleOverride(null);
    setPreviewPage(0);
    if (previewScroller) previewScroller.scrollTop = 0;
  };

  const jumpPreviewPage = (index: number) => {
    const next = Math.max(0, Math.min(pageCount - 1, index));
    setPreviewPage(next);
    previewPageRefs.current.get(next)?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };

  const primary = (tpl: DocTemplate) => {
    const base = built.get(tpl.id)!;
    const c = tpl.id === selectedId && styleOverride ? applyDocStyle(base, styleOverride) : base;
    if (props.mode === "create") props.onCreate(tpl, c);
    else props.onApply(tpl, c, "append");
  };

  const zoomLabels = {
    zoomIn: t.zoomIn,
    zoomOut: t.zoomOut,
    zoomLevel: t.zoomLevel,
    fitWidth: t.zoomFitWidth,
    fitPage: t.zoomFitPage,
    actualSize: t.zoomActualSize,
  };

  const previewSheetWidth = previewSize.width > 0 ? Math.round(paperSize.width * effectiveZoom) : undefined;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-2 backdrop-blur-[2px] sm:p-5"
      onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-[min(92vh,880px)] w-full max-w-[1320px] flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl animate-scale-in"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-panel/60 px-4 py-3 sm:px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gold/15 text-amber-700 dark:text-gold">
            <LayoutTemplate className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-khmer text-base font-semibold leading-snug text-stone-900 dark:text-stone-100">
              {t.templates}
            </h2>
            <p className="truncate font-khmer text-xs leading-normal text-stone-600 dark:text-stone-400">
              {t.templatesIntro}
            </p>
          </div>
          <label className="order-last flex h-9 w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-gold/60 sm:order-none sm:w-64">
            <Search className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.templateSearch}
              aria-label={t.templateSearch}
              className="h-full min-w-0 flex-1 bg-transparent font-khmer text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none dark:text-stone-100 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchRef.current?.focus();
                }}
                aria-label={t.templateClearSearch}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-raised hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={props.onClose}
            aria-label={all.common.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-600 hover:bg-raised hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-line bg-surface px-4 py-2.5 scrollbar-thin sm:px-5" role="group" aria-label={t.templates}>
          {(["all", ...TEMPLATE_CATEGORIES] as const).map((cat) => {
            const active = category === cat;
            const count = cat === "all" ? TEMPLATES.length : counts.get(cat);
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 font-khmer text-[13px] leading-snug transition-colors cursor-pointer",
                  active
                    ? "border-gold/60 bg-gold/15 font-medium text-amber-800 dark:text-gold"
                    : "border-line text-stone-700 hover:border-gold/40 hover:bg-raised/60 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100",
                )}
              >
                <span>{cat === "all" ? t.templateAll : t.templateCategories[cat]}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums leading-none",
                    active ? "bg-gold/20 text-amber-900 dark:text-gold" : "bg-black/[0.06] text-stone-500 dark:bg-white/[0.08] dark:text-stone-400",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Studio Split Body: Template Grid + Live Zoom Inspector */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Template Grid */}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto bg-[#F4F1EA]/70 px-4 py-4 pb-6 scrollbar-thin dark:bg-panel/70 sm:px-5",
              expandedPreview && "hidden",
            )}
          >
            {shown.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                <p className="font-khmer text-sm text-stone-600 dark:text-stone-400">{t.templateNone}</p>
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-khmer text-xs text-stone-700 hover:border-gold/60 hover:text-amber-700 dark:text-stone-300 dark:hover:text-gold cursor-pointer"
                  >
                    {t.templateClearSearch}
                  </button>
                )}
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-3">
                {shown.map((tpl) => {
                  const isSelected = tpl.id === selectedId;
                  const tplContent = built.get(tpl.id)!;
                  const pages = tplContent.pages.length;
                  return (
                    <li key={tpl.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectTemplate(tpl.id)}
                        onDoubleClick={() => !props.busy && primary(tpl)}
                        className={cn(
                          "group flex h-full w-full flex-col gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                          isSelected
                            ? "border-gold bg-gold/[0.09] ring-2 ring-gold/40 shadow-md"
                            : "border-line bg-surface hover:border-gold/50 hover:shadow-md",
                        )}
                      >
                        <div className="relative overflow-hidden rounded-lg border border-stone-200/90 bg-[#FDFCF8] shadow-sm transition-transform duration-200 group-hover:scale-[1.01] dark:border-white/10">
                          <TemplatePreview content={tplContent} />
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute left-2 top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-gold text-black shadow"
                            >
                              <Check className="h-3 w-3 stroke-[2.5]" />
                            </span>
                          )}
                          {pages > 1 && (
                            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                              <Files className="h-3 w-3" />
                              {pages}
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute bottom-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-lg bg-stone-900/70 text-white opacity-0 shadow transition-opacity group-hover:opacity-100"
                          >
                            <ZoomIn className="h-3.5 w-3.5" />
                          </span>
                        </div>
                        <div className="min-w-0 px-0.5 pb-0.5">
                          <p className="truncate font-khmer text-[13.5px] font-semibold leading-normal text-stone-900 dark:text-stone-100">
                            {tpl.name[local]}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-full border border-black/15"
                              style={{ backgroundColor: getDocStyle(tpl.style).accentColor }}
                            />
                            <p className="min-w-0 flex-1 truncate font-khmer text-[11.5px] leading-normal text-stone-500 dark:text-stone-400">
                              {tpl.name[other]}
                            </p>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mx-auto mt-6 flex max-w-3xl items-start gap-2 rounded-xl border border-line bg-surface/80 px-3.5 py-2.5 font-khmer text-[12px] leading-relaxed text-stone-600 dark:text-stone-400">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
              {t.templateNotIncluded}
            </p>
          </div>

          {/* Right Live Khmer Document Zoom Inspector */}
          <section
            aria-label={t.zoomLevel}
            className={cn(
              "min-h-0 flex-col border-t border-line bg-[#EAE6DC]/80 dark:bg-[#141812] lg:border-l lg:border-t-0",
              expandedPreview ? "flex flex-1" : "hidden lg:flex lg:w-[46%] xl:w-[48%]",
            )}
          >
            {selected && content ? (
              <>
                {/* Inspector Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel/90 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {expandedPreview && (
                      <button
                        type="button"
                        onClick={() => setExpandedPreview(false)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-line bg-surface px-2 font-khmer text-xs text-stone-700 hover:border-gold/50 hover:text-amber-700 dark:text-stone-200 dark:hover:text-gold cursor-pointer lg:hidden"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        {t.back}
                      </button>
                    )}
                    <span className="truncate rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 font-khmer text-[11px] font-medium text-amber-800 dark:text-gold">
                      {t.templateCategories[selected.category]}
                    </span>
                    <span className="hidden text-[11px] font-medium text-stone-500 dark:text-stone-400 sm:inline">
                      {paper.size} · {content.pages.length === 1 ? t.onePage : fmt(t.pagesCount, { n: content.pages.length })}
                    </span>
                    {pageCount > 1 && (
                      <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5">
                        <button
                          type="button"
                          onClick={() => jumpPreviewPage(safePage - 1)}
                          disabled={safePage === 0}
                          aria-label={t.prevPage}
                          className="flex h-5 w-5 items-center justify-center rounded text-stone-600 hover:bg-raised disabled:opacity-35 dark:text-stone-300 cursor-pointer"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-1 text-[11px] tabular-nums text-stone-700 dark:text-stone-300">
                          {safePage + 1} / {pageCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => jumpPreviewPage(safePage + 1)}
                          disabled={safePage >= pageCount - 1}
                          aria-label={t.nextPage}
                          className="flex h-5 w-5 items-center justify-center rounded text-stone-600 hover:bg-raised disabled:opacity-35 dark:text-stone-300 cursor-pointer"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <ZoomControls
                      mode={zoomMode}
                      effectiveZoom={effectiveZoom}
                      onMode={setZoomMode}
                      onZoom={setCustomZoom}
                      labels={zoomLabels}
                      min={TEMPLATE_ZOOM_MIN}
                      max={TEMPLATE_ZOOM_MAX}
                      presets={TEMPLATE_ZOOM_PRESETS}
                      menuDirection="down"
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedPreview((v) => !v)}
                      aria-label={expandedPreview ? t.templateCollapsePreview : t.templateExpandPreview}
                      title={expandedPreview ? t.templateCollapsePreview : t.templateExpandPreview}
                      className="hidden h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-stone-600 hover:border-gold/50 hover:text-amber-700 dark:text-stone-300 dark:hover:text-gold lg:inline-flex cursor-pointer"
                    >
                      {expandedPreview ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Khmer Style Switcher Strip */}
                <DocStylePicker
                  variant="strip"
                  value={content.paper?.style ?? selected.style}
                  locale={locale}
                  label={t.documentStyle}
                  onChange={setStyleOverride}
                />

                {/* Zoomable Khmer Paper Stage */}
                <div
                  ref={setPreviewScroller}
                  className="min-h-0 flex-1 overflow-auto p-5 sm:p-6 scrollbar-thin"
                >
                  <div className="mx-auto flex w-fit min-w-full flex-col items-center gap-6">
                    {content.pages.map((pg) => (
                      <div
                        key={pg.index}
                        ref={(el) => {
                          if (el) previewPageRefs.current.set(pg.index, el);
                          else previewPageRefs.current.delete(pg.index);
                        }}
                        style={previewSheetWidth ? { width: previewSheetWidth } : undefined}
                        className={cn(
                          "overflow-hidden rounded-sm shadow-[0_4px_24px_rgba(20,24,19,0.13)] ring-1 ring-black/10 dark:shadow-[0_12px_36px_rgba(0,0,0,0.55)] dark:ring-white/10",
                          !previewSheetWidth && "w-full max-w-[520px]",
                        )}
                      >
                        <TemplatePreview content={content} pageIndex={pg.index} interactive />
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="flex aspect-[210/297] w-36 flex-col items-center justify-center gap-2 rounded-lg border border-stone-300/80 bg-[#FDFCF8] p-4 shadow-md dark:border-white/10 dark:bg-[#1E241C]">
                  <span className="font-moul text-xs text-stone-400 dark:text-stone-500">❧❀☙</span>
                  <div className="h-1.5 w-16 rounded-full bg-stone-200 dark:bg-stone-700" />
                  <div className="h-1 w-20 rounded-full bg-stone-200/80 dark:bg-stone-700/70" />
                  <div className="mt-2 h-1 w-full rounded-full bg-stone-200/70 dark:bg-stone-700/60" />
                  <div className="h-1 w-4/5 rounded-full bg-stone-200/70 dark:bg-stone-700/60" />
                  <div className="h-1 w-full rounded-full bg-stone-200/70 dark:bg-stone-700/60" />
                </div>
                <div className="max-w-xs space-y-1">
                  <p className="font-khmer text-sm font-semibold text-stone-800 dark:text-stone-200">{t.templatePick}</p>
                  <p className="font-khmer text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                    {t.templatePreviewHint}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer / Selection CTA */}
        <div className="flex flex-col gap-3 border-t border-line bg-panel/70 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5" aria-live="polite">
            {selected && content ? (
              <>
                <button
                  type="button"
                  onClick={() => setExpandedPreview((v) => !v)}
                  aria-label={expandedPreview ? t.templateCollapsePreview : t.templateExpandPreview}
                  title={expandedPreview ? t.templateCollapsePreview : t.templateExpandPreview}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-stone-700 hover:border-gold/60 hover:text-amber-700 dark:text-stone-200 dark:hover:text-gold lg:hidden cursor-pointer"
                >
                  {expandedPreview ? <Minimize2 className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-khmer text-sm font-semibold leading-normal text-stone-900 dark:text-stone-100">
                    {selected.name[local]}
                    <span className="ml-2 text-xs font-normal text-stone-500 dark:text-stone-400">
                      {content.pages.length === 1 ? t.onePage : fmt(t.pagesCount, { n: content.pages.length })}
                    </span>
                  </p>
                  <p className="truncate font-khmer text-xs leading-normal text-stone-600 dark:text-stone-400">
                    {selected.desc[local]}
                  </p>
                </div>
              </>
            ) : (
              <p className="font-khmer text-sm text-stone-600 dark:text-stone-400">{t.templatePick}</p>
            )}
          </div>
          {props.mode === "create" ? (
            <button
              type="button"
              disabled={!selected || props.busy}
              onClick={() => selected && content && props.onCreate(selected, content)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-gold px-4 font-khmer text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light disabled:opacity-45 cursor-pointer"
            >
              {props.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FilePlus2 className="h-4 w-4" />}
              {props.busy ? t.templateCreating : t.useTemplate}
            </button>
          ) : (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <span className="hidden font-khmer text-[11px] text-stone-500 dark:text-stone-400 xl:inline">{t.templateUndoNote}</span>
              <button
                type="button"
                disabled={!selected}
                onClick={() => selected && content && props.onApply(selected, content, "replace")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-3.5 font-khmer text-sm text-stone-800 transition-colors hover:border-gold/60 hover:text-amber-700 disabled:opacity-45 dark:text-stone-200 dark:hover:text-gold cursor-pointer"
              >
                <Replace className="h-4 w-4" />
                {t.replaceWithTemplate}
              </button>
              <button
                type="button"
                disabled={!selected}
                onClick={() => selected && content && props.onApply(selected, content, "append")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gold px-4 font-khmer text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light disabled:opacity-45 cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4" />
                {t.addTemplatePages}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
