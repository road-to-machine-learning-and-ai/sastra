/**
 * A roadmap as a mind map (like NotebookLM's): the major on the left, each open branch's topics to
 * its right with curved connectors. Click a topic to study it; the arrow on a node's edge opens or
 * closes its branch. Drag to move around, scroll (or the buttons) to zoom.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, Circle, Maximize, Minus, Plus } from "lucide-react";
import { cn } from "../../lib/utils";
import { fmt } from "../../lib/route";
import type { TranslationSchema } from "../../i18n/translations";
import type { RoadmapNode } from "./learningApi";
import { isLesson, label, layoutMap, lessonsUnder, linkPath, panInto, type Placed, type Size, type View } from "./roadmap";

type T = TranslationSchema["learning"];

/** One colour per area of the roadmap (Tailwind needs whole class names). */
const BRANCH_STYLES = [
  "border-amber-300 bg-amber-50 dark:border-amber-700/70 dark:bg-amber-950/50",
  "border-sky-300 bg-sky-50 dark:border-sky-700/70 dark:bg-sky-950/50",
  "border-emerald-300 bg-emerald-50 dark:border-emerald-700/70 dark:bg-emerald-950/50",
  "border-violet-300 bg-violet-50 dark:border-violet-700/70 dark:bg-violet-950/50",
  "border-rose-300 bg-rose-50 dark:border-rose-700/70 dark:bg-rose-950/50",
  "border-teal-300 bg-teal-50 dark:border-teal-700/70 dark:bg-teal-950/50",
  "border-indigo-300 bg-indigo-50 dark:border-indigo-700/70 dark:bg-indigo-950/50",
  "border-lime-300 bg-lime-50 dark:border-lime-700/70 dark:bg-lime-950/50",
  "border-orange-300 bg-orange-50 dark:border-orange-700/70 dark:bg-orange-950/50",
  "border-cyan-300 bg-cyan-50 dark:border-cyan-700/70 dark:bg-cyan-950/50",
  "border-fuchsia-300 bg-fuchsia-50 dark:border-fuchsia-700/70 dark:bg-fuchsia-950/50",
];
const LINK_COLORS = ["#d97706", "#0284c7", "#059669", "#7c3aed", "#e11d48", "#0d9488", "#4f46e5", "#65a30d", "#ea580c", "#0891b2", "#c026d3"];

const FONT = '"Kantumruy Pro", "Noto Sans Khmer", Inter, sans-serif';
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;
/** Height of the page header that floats over the top of the map. */
const HEADER_SPACE = 64;

let measureCtx: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string, px: number, weight: number): number {
  if (measureCtx === undefined) {
    try {
      measureCtx = document.createElement("canvas").getContext("2d");
    } catch {
      measureCtx = null;
    }
  }
  if (measureCtx) {
    measureCtx.font = `${weight} ${px}px ${FONT}`;
    const w = measureCtx.measureText(text).width;
    if (w > 0) return w;
  }
  return text.length * px * 0.55; // no canvas (tests): a fair estimate
}

/** A node's box from its label: wraps at a maximum width, room for the arrow and the progress line. */
function sizeFor(locale: string) {
  return (n: RoadmapNode, depth: number): Size => {
    const root = depth === 0;
    const px = root ? 16 : 13;
    const maxText = root ? 220 : depth === 1 ? 210 : 190;
    const tw = textWidth(label(n, locale), px, root ? 700 : 500);
    const lines = Math.max(1, Math.ceil(tw / maxText));
    const lineH = root ? 26 : 21;
    const lesson = isLesson(n);
    const w = Math.ceil(Math.min(tw, maxText) + (root ? 40 : 26) + (lesson ? 22 : 18));
    const h = lines * lineH + (root ? 24 : 16) + (lesson ? 0 : 15);
    return { w: Math.max(w, root ? 150 : 96), h };
  };
}

export interface MindMapProps {
  tree: RoadmapNode;
  locale: string;
  open: ReadonlySet<string>;
  selectedId: string | null;
  done: ReadonlySet<string>;
  t: T;
  onToggle: (id: string) => void;
  onSelect: (node: RoadmapNode) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

export function MindMap({ tree, locale, open, selectedId, done, t, onToggle, onSelect, onExpandAll, onCollapseAll }: MindMapProps) {
  const layout = useMemo(() => layoutMap(tree, open, sizeFor(locale)), [tree, open, locale]);
  const totals = useMemo(() => {
    const m = new Map<string, { done: number; total: number }>();
    for (const p of layout.nodes) {
      if (isLesson(p.node)) continue;
      const all = lessonsUnder(p.node);
      m.set(p.node.id, { done: all.filter((l) => done.has(l.id)).length, total: all.length });
    }
    return m;
  }, [layout, done]);

  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 24, y: 24, k: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const fit = useCallback(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const pad = 48;
    const top = HEADER_SPACE; // the page's header floats over the top of the map
    const k = Math.min(MAX_ZOOM, 1, Math.max(MIN_ZOOM, Math.min((r.width - pad * 2) / layout.width, (r.height - top - pad) / layout.height)));
    setView({ k, x: Math.max(pad, (r.width - layout.width * k) / 2), y: top + (r.height - top - pad - layout.height * k) / 2 });
  }, [layout]);

  // Fit once when the map first appears.
  const fitted = useRef(false);
  useLayoutEffect(() => {
    if (!fitted.current) {
      fitted.current = true;
      fit();
    }
  }, [fit]);

  // Opening or closing a branch keeps that node where it was on screen; an opened one then
  // moves just enough to show its new children.
  const anchor = useRef<{ id: string; sx: number; sy: number } | null>(null);
  useLayoutEffect(() => {
    const a = anchor.current;
    if (!a) return;
    anchor.current = null;
    const p = layout.nodes.find((n) => n.node.id === a.id);
    if (!p) return;
    const r = box.current?.getBoundingClientRect();
    const kids = layout.nodes.filter((n) => n.parent === p);
    setView((v) => {
      const kept = { ...v, x: a.sx - p.x * v.k, y: a.sy - p.y * v.k };
      if (!r?.width || !r.height || !kids.length) return kept;
      const top = Math.min(p.y, ...kids.map((c) => c.y));
      const bottom = Math.max(p.y + p.h, ...kids.map((c) => c.y + c.h));
      const right = Math.max(...kids.map((c) => c.x + c.w));
      return panInto(kept, { x: p.x, y: top, w: right - p.x, h: bottom - top }, r.width, r.height);
    });
  }, [layout]);

  // A topic picked here or from the lesson ("Next topic") comes into view if it's off screen,
  // e.g. behind the lesson panel that just opened.
  const revealed = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (selectedId === revealed.current) return;
    revealed.current = selectedId;
    const p = selectedId ? layout.nodes.find((n) => n.node.id === selectedId) : null;
    const r = box.current?.getBoundingClientRect();
    if (!p || !r?.width || !r.height) return;
    setView((v) => panInto(v, p, r.width, r.height));
  }, [selectedId, layout]);

  // When the map's room changes (the lesson card resized, the window resized), the picked topic
  // stays in view.
  const selectedRef = useRef<Placed | null>(null);
  selectedRef.current = selectedId ? layout.nodes.find((n) => n.node.id === selectedId) ?? null : null;
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const p = selectedRef.current;
      const r = el.getBoundingClientRect();
      if (p && r.width && r.height) setView((v) => panInto(v, p, r.width, r.height));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const toggle = (p: Placed) => {
    const v = viewRef.current;
    anchor.current = { id: p.node.id, sx: v.x + p.x * v.k, sy: v.y + p.y * v.k };
    onToggle(p.node.id);
  };

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    setView((v) => {
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor));
      const r = box.current?.getBoundingClientRect();
      const px = cx ?? (r ? r.width / 2 : 0);
      const py = cy ?? (r ? r.height / 2 : 0);
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  }, []);

  // Scrolling zooms around the pointer (a native listener: React's wheel events can't preventDefault).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Dragging the background moves the map.
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
  };
  const endDrag = () => {
    drag.current = null;
  };

  const TOOL = "flex h-8 w-8 items-center justify-center rounded-lg text-stone-700 hover:bg-raised hover:text-stone-950 dark:text-stone-300 dark:hover:text-stone-50 cursor-pointer";

  return (
    <div
      ref={box}
      className="relative h-full w-full touch-none select-none overflow-hidden cursor-grab active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      data-testid="mind-map"
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={layout.width} height={layout.height} aria-hidden="true">
          {layout.nodes.filter((p) => p.parent).map((p) => (
            <path key={p.node.id} d={linkPath(p.parent!, p)} fill="none" stroke={LINK_COLORS[(p.branch >= 0 ? p.branch : 0) % LINK_COLORS.length]} strokeOpacity={0.55} strokeWidth={1.6} />
          ))}
        </svg>
        {layout.nodes.map((p) => {
          const lesson = isLesson(p.node);
          const name = label(p.node, locale);
          const selected = p.node.id === selectedId;
          const count = totals.get(p.node.id);
          const isDone = lesson && done.has(p.node.id);
          return (
            <div key={p.node.id} className="absolute" style={{ left: p.x, top: p.y, width: p.w, minHeight: p.h }}>
              <button
                type="button"
                onClick={() => onSelect(p.node)}
                aria-pressed={selected}
                aria-label={count ? `${name} (${count.done}/${count.total})` : isDone ? `${name} ✓` : name}
                className={cn(
                  "flex h-full min-h-[inherit] w-full items-start gap-1.5 rounded-xl border text-left shadow-sm transition-shadow hover:shadow-md cursor-pointer",
                  p.depth === 0
                    ? "border-gold bg-gradient-to-br from-[#F4CD60] to-[#D99A1F] px-4 py-3 text-[#1b1205]"
                    : cn("px-2.5 py-2 text-stone-900 dark:text-stone-100", BRANCH_STYLES[p.branch % BRANCH_STYLES.length]),
                  !lesson && p.depth > 0 && "pr-5",
                  selected && "ring-2 ring-gold ring-offset-2 ring-offset-basalt",
                  isDone && "opacity-80",
                )}
                style={{ minHeight: p.h }}
              >
                {lesson && (isDone
                  ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />)}
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-khmer leading-[1.55]", p.depth === 0 ? "text-[16px] font-bold" : "text-[13px] font-medium")}>{name}</span>
                  {count && <span className={cn("block text-[11px] tabular-nums", p.depth === 0 ? "text-[#4a3207]" : "text-stone-500 dark:text-stone-400")}>{count.done} / {count.total}</span>}
                </span>
              </button>
              {!lesson && (
                <button
                  type="button"
                  onClick={() => toggle(p)}
                  aria-expanded={p.open}
                  aria-label={fmt(p.open ? t.closeBranch : t.openBranch, { name })}
                  title={fmt(p.open ? t.closeBranch : t.openBranch, { name })}
                  className="absolute -right-3 top-1/2 z-[1] flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-line-strong bg-surface text-stone-700 shadow hover:border-gold hover:text-amber-700 dark:text-stone-200 dark:hover:text-gold cursor-pointer"
                >
                  {p.open ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="absolute right-3 top-16 flex items-center gap-0.5 rounded-xl border border-line bg-surface/95 p-1 shadow-lg backdrop-blur" role="toolbar" aria-label={t.title}>
        <button type="button" onClick={() => zoomAt(1 / 1.2)} className={TOOL} aria-label={t.zoomOut} title={t.zoomOut}><Minus className="h-4 w-4" /></button>
        <span className="w-11 text-center text-xs tabular-nums text-stone-600 dark:text-stone-400">{Math.round(view.k * 100)}%</span>
        <button type="button" onClick={() => zoomAt(1.2)} className={TOOL} aria-label={t.zoomIn} title={t.zoomIn}><Plus className="h-4 w-4" /></button>
        <button type="button" onClick={fit} className={TOOL} aria-label={t.fit} title={t.fit}><Maximize className="h-4 w-4" /></button>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button type="button" onClick={onExpandAll} className={TOOL} aria-label={t.expandAll} title={t.expandAll}><ChevronsUpDown className="h-4 w-4" /></button>
        <button type="button" onClick={onCollapseAll} className={TOOL} aria-label={t.collapseAll} title={t.collapseAll}><ChevronsDownUp className="h-4 w-4" /></button>
      </div>
      <p className="pointer-events-none absolute bottom-3 left-3 max-w-[min(520px,70%)] rounded-lg bg-surface/90 px-2.5 py-1.5 font-khmer text-[11px] text-stone-600 shadow backdrop-blur dark:text-stone-400">{t.mapHint}</p>
    </div>
  );
}
