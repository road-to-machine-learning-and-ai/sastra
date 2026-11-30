import { useLayoutEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "../../../lib/utils";
import type { Paper, Shape, WorkspaceBlock, WorkspaceContent, WorkspacePage } from "../types";
import { TYPE_DEFAULTS, blockCss, paperLen, paperPx, sanitizeHtml } from "./blocks";
import { CORNER_HANDLES, HANDLES, HANDLE_NAMES, lockAspect, moveBox, placed, pointIn, resizeBox, type Box, type Handle } from "./boxes";
import { ShapePicture } from "./Picture";
import { PICTURE_DRAG } from "./pictures";
import { NO_GUIDES, snapMove, snapResize, snapTargets, type Guides } from "./canvas";
import { columnFractions, emptyTable } from "./table";
import { getDocStyle } from "../styles/docStyles";
import { PaperFrame } from "../styles/PaperFrame";

export interface PagePaneProps {
  content: WorkspaceContent;
  paper: Paper;
  selectedId: string | null;
  /** A free-layout block being typed in (its text takes the pointer instead of moving it). */
  editingId: string | null;
  selectedShapeId: string | null;
  /** Bumped by undo/redo/AI edits so blocks re-read their HTML from state. */
  rev: number;
  zoom: number;
  /** Scaled CSS width of each paper sheet (null falls back to responsive container width). */
  sheetWidth?: number | null;
  labels: {
    emptyPage: string;
    page: (n: number) => string;
    block: (b: WorkspaceBlock) => string;
    cell: (r: number, c: number) => string;
    shape: (s: Shape) => string;
    overflow: string;
  };
  onSelect: (id: string) => void;
  onHtml: (id: string, html: string) => void;
  onSplit: (id: string, headHtml: string, tailHtml: string) => void;
  onRemoveEmpty: (id: string) => void;
  onCellHtml: (blockId: string, r: number, c: number, html: string) => void;
  onCellFocus: (blockId: string, r: number, c: number) => void;
  onSelectShape: (pageIndex: number, shapeId: string) => void;
  onShapeBox: (pageIndex: number, shapeId: string, box: Box) => void;
  /** Free layout: start typing in a block, with the caret at a screen point when given. */
  onStartEdit: (id: string, point?: [number, number]) => void;
  /** Free layout: a block moved or resized. */
  onFrame: (id: string, frame: Box) => void;
  /** Free layout: a click on the empty page. */
  onDeselect: () => void;
  /** A picture dragged from the elements panel and dropped at (x, y), fractions of the page. */
  onDropPicture?: (pageIndex: number, data: string, x: number, y: number) => void;
  blockRef: (id: string, el: HTMLElement | null) => void;
  pageRef: (index: number, el: HTMLElement | null) => void;
}

/**
 * The rebuilt document: one sheet of the chosen paper per original page, drawn at the
 * paper's real proportions. Every size is in paper px and scales with the sheet (`--u`).
 */
export function PagePane(props: PagePaneProps) {
  const scaledWidth = props.sheetWidth && props.sheetWidth > 0 ? props.sheetWidth : null;
  const multi = props.content.pages.length > 1;
  return (
    <div
      className={cn(
        "mx-auto flex flex-col items-center gap-8 px-4 pt-5 pb-12 sm:px-6",
        scaledWidth ? "w-fit min-w-full" : "w-full max-w-[860px]",
      )}
    >
      {props.content.pages.map((page) => (
        <div key={page.index} style={scaledWidth ? { width: scaledWidth } : undefined} className={cn("shrink-0", !scaledWidth && "w-full")}>
          {multi && (
            <div aria-hidden="true" className="mb-1.5 flex items-center justify-end px-0.5">
              <span className="rounded-md bg-black/[0.06] px-2 py-0.5 font-khmer text-[10.5px] font-medium tabular-nums text-stone-600 dark:bg-white/[0.08] dark:text-stone-400">
                {props.labels.page(page.index + 1)}
              </span>
            </div>
          )}
          <Sheet page={page} {...props} />
        </div>
      ))}
    </div>
  );
}

function Sheet({ page, ...props }: PagePaneProps & { page: WorkspacePage }) {
  const { paper, labels } = props;
  const { width, height } = paperPx(paper);
  const docStyle = getDocStyle(paper.style);
  const margin = (paper.margin * 96) / 25.4;
  const ref = useRef<HTMLElement | null>(null);
  const flowRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [overflow, setOverflow] = useState(false);
  const flowing = page.blocks.filter((b) => !b.frame);
  const free = flowing.length < page.blocks.length;

  // The sheet grows when the text is longer than the paper: say so where the paper ends.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflow(el.offsetWidth > 0 && el.offsetHeight > (el.offsetWidth * height) / width + 2);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  return (
    <article
      ref={(el) => {
        ref.current = el;
        props.pageRef(page.index, el);
      }}
      aria-label={labels.page(page.index + 1)}
      // Free layout: a click on the empty page lets go of the selection, like a slide.
      onPointerDown={free ? (e) => { if (e.target === e.currentTarget || e.target === flowRef.current) props.onDeselect(); } : undefined}
      onDragOver={props.onDropPicture ? (e) => { if (e.dataTransfer.types.includes(PICTURE_DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } } : undefined}
      onDrop={props.onDropPicture ? (e) => {
        const data = e.dataTransfer.getData(PICTURE_DRAG);
        const sheet = sheetRef.current;
        if (!data || !sheet) return;
        e.preventDefault();
        const [x, y] = pointIn(sheet, e.clientX, e.clientY);
        props.onDropPicture?.(page.index, data, x, y);
      } : undefined}
      className="relative shadow-[0_2px_12px_rgba(20,24,19,0.08),0_12px_32px_rgba(20,24,19,0.10)] ring-1 ring-black/[0.06] dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)] dark:ring-white/10"
      style={{ aspectRatio: `${width} / ${height}`, backgroundColor: docStyle.paperBg, color: docStyle.inkColor, containerType: "inline-size", ["--u" as string]: `calc(100cqw / ${width})` } as CSSProperties}
    >
      <div ref={flowRef} className="relative z-[1]" style={{ padding: paperLen(margin) }}>
        {page.blocks.length === 0 ? (
          <p className="text-center font-khmer text-sm text-stone-400">{labels.emptyPage}</p>
        ) : (
          flowing.map((b) =>
            b.type === "table" ? (
              <TableBlock key={`${b.id}:${props.rev}`} block={b} {...props} />
            ) : (
              <TextBlock key={`${b.id}:${props.rev}`} block={b} {...props} />
            ),
          )
        )}
      </div>

      {/* Exactly one paper tall, even when the text overflows: frames, shapes and the page edge live here. */}
      <div ref={sheetRef} className="pointer-events-none absolute inset-x-0 top-0" style={{ aspectRatio: `${width} / ${height}` }}>
        <PaperFrame paper={paper} />
        <ShapeLayer page={page} {...props} />
        {free && <FreeLayer page={page} {...props} />}
      </div>
      {/* Pictures sit over the text (Canva-like), unless they're set behind it. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[2]" style={{ aspectRatio: `${width} / ${height}` }}>
        <ShapeLayer page={page} {...props} front />
        {overflow && (
          <div className="absolute inset-x-0 bottom-0 border-b-2 border-dashed border-amber-500/80" role="note">
            <span className="absolute top-1.5 right-2 max-w-[85%] rounded-md border border-amber-600/40 bg-panel/95 px-2.5 py-1 text-right font-khmer text-[11px] text-amber-800 dark:border-amber-500/40 dark:bg-[#1D241C]/95 dark:text-amber-200 shadow-lg">
              {labels.overflow}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

/* ───────── Text ───────── */

function TextBlock({ block, paper, selectedId, labels, onSelect, onHtml, onSplit, onRemoveEmpty, blockRef, free = false }: PagePaneProps & { block: WorkspaceBlock; free?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const docStyle = getDocStyle(paper.style);

  // Set the HTML once per mount (remounted via `rev` after undo / AI edits); typing
  // updates state from the DOM, never the other way round, so the caret stays put.
  useLayoutEffect(() => {
    if (ref.current) ref.current.innerHTML = block.html;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => ref.current && onHtml(block.id, sanitizeHtml(ref.current.innerHTML));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    if (e.key === "Enter" && (e.shiftKey || free)) {
      // A text box on a free-layout page keeps its lines together, like a slide's.
      e.preventDefault();
      insertLineBreak();
      emit();
      return;
    }
    if (e.key === "Enter") {
      // Split the paragraph at the caret into two blocks.
      e.preventDefault();
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const tail = document.createRange();
      tail.selectNodeContents(el);
      tail.setStart(range.endContainer, range.endOffset);
      const holder = document.createElement("div");
      holder.appendChild(tail.extractContents());
      onSplit(block.id, sanitizeHtml(el.innerHTML), sanitizeHtml(holder.innerHTML));
      return;
    }
    if (!free && e.key === "Backspace" && (el.textContent || "") === "") {
      e.preventDefault();
      onRemoveEmpty(block.id);
    }
  };

  return (
    <div
      ref={(el) => {
        ref.current = el;
        blockRef(block.id, el);
      }}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={labels.block(block)}
      spellCheck={false}
      data-block-id={block.id}
      onFocus={() => onSelect(block.id)}
      onInput={emit}
      onKeyDown={onKeyDown}
      onPaste={pastePlain}
      className={cn(
        "relative rounded-sm outline-none transition-shadow empty:before:text-stone-400 empty:before:content-['…']",
        block.type === "list_item" && "list-item list-disc",
        !free && (block.id === selectedId ? "ring-2 ring-gold/70" : "hover:ring-1 hover:ring-stone-300"),
      )}
      style={{
        ...blockCss(block, docStyle),
        ...(block.type === "list_item" ? { marginLeft: paperLen((free ? 0 : block.style.indent ?? 0) + 18) } : null),
        // In a frame, the frame is the place: no spacing around the text.
        ...(free ? { marginTop: 0, marginBottom: 0, ...(block.type === "list_item" ? null : { marginLeft: 0 }) } : null),
      }}
    />
  );
}

function insertLineBreak() {
  if (!document.execCommand("insertLineBreak")) document.execCommand("insertHTML", false, "<br>");
}

function pastePlain(e: ClipboardEvent<HTMLElement>) {
  e.preventDefault();
  document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
}

/* ───────── Tables ───────── */

function TableBlock({ block, paper, selectedId, labels, onSelect, onCellHtml, onCellFocus, blockRef, free = false }: PagePaneProps & { block: WorkspaceBlock; free?: boolean }) {
  const table = block.table ?? emptyTable(1, 1);
  const docStyle = getDocStyle(paper.style);
  const s = { ...TYPE_DEFAULTS.table, ...block.style };
  const fractions = columnFractions(table);
  const css = blockCss(block, docStyle);
  // A table without lines still shows faint guides here, so its cells can be found; exports have none.
  const border = table.borderless ? "1px dashed rgba(120, 113, 108, 0.35)" : `max(1px, ${paperLen(1)}) solid ${docStyle.borderColor}`;

  return (
    <div
      ref={(el) => {
        blockRef(block.id, el);
      }}
      tabIndex={-1}
      role="group"
      aria-label={labels.block(block)}
      data-block-id={block.id}
      onFocus={() => onSelect(block.id)}
      className={cn("rounded-sm outline-none", !free && (block.id === selectedId ? "ring-2 ring-gold/70 ring-offset-2" : "hover:ring-1 hover:ring-stone-300"))}
      style={free ? undefined : { marginTop: css.marginTop, marginBottom: css.marginBottom, marginLeft: css.marginLeft }}
    >
      <table
        className="w-full table-fixed border-collapse"
        style={{ fontFamily: css.fontFamily, fontSize: css.fontSize, color: css.color, lineHeight: s.lineHeight, fontStyle: css.fontStyle, textDecoration: css.textDecoration, backgroundColor: css.backgroundColor }}
      >
        <colgroup>
          {fractions.map((f, i) => (
            <col key={i} style={{ width: `${f * 100}%` }} />
          ))}
        </colgroup>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) =>
                cell.covered ? null : (
                  <td
                    key={c}
                    colSpan={cell.colspan && cell.colspan > 1 ? cell.colspan : undefined}
                    rowSpan={cell.rowspan && cell.rowspan > 1 ? cell.rowspan : undefined}
                    className="align-middle"
                    style={{
                      border,
                      padding: `${paperLen(3)} ${paperLen(5)}`,
                      backgroundColor: cell.header ? docStyle.tableHeaderBg : undefined,
                      fontWeight: cell.header ? 700 : s.fontWeight,
                      textAlign: s.align,
                    }}
                  >
                    <Cell html={cell.html} label={labels.cell(r + 1, c + 1)} onInput={(html) => onCellHtml(block.id, r, c, html)} onFocus={() => onCellFocus(block.id, r, c)} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({ html, label, onInput, onFocus }: { html: string; label: string; onInput: (html: string) => void; onFocus: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.innerHTML = html;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter") {
      // A new line inside the cell.
      e.preventDefault();
      insertLineBreak();
      if (ref.current) onInput(sanitizeHtml(ref.current.innerHTML));
      return;
    }
    if (e.key === "Tab") {
      // Move between cells like a word processor.
      const cells = [...(ref.current?.closest("table")?.querySelectorAll<HTMLElement>("[data-cell]") ?? [])];
      const next = cells[cells.indexOf(ref.current as HTMLElement) + (e.shiftKey ? -1 : 1)];
      if (next) {
        e.preventDefault();
        next.focus();
      }
    }
  };

  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      data-cell
      spellCheck={false}
      onFocus={onFocus}
      onInput={() => ref.current && onInput(sanitizeHtml(ref.current.innerHTML))}
      onKeyDown={onKeyDown}
      onPaste={pastePlain}
      className="min-h-[1.2em] outline-none"
    />
  );
}

/* ───────── Shapes ───────── */

type ShapeDrag = { id: string; handle: Handle | null; start: [number, number]; orig: Box; box: Box };

/** How close (in screen px) an edge or centre must come to a guide to snap to it. */
const SNAP_PX = 6;

/** What a moving box can snap to on a page: its margins and centre, and every other item. */
function pageTargets(page: WorkspacePage, paper: Paper, movingId: string): Guides {
  const { width, height } = paperPx(paper);
  const margin = (paper.margin * 96) / 25.4;
  const others: Box[] = [
    ...page.blocks.filter((b) => b.frame && b.id !== movingId).map((b) => b.frame as Box),
    ...(page.shapes ?? []).filter((x) => x.id !== movingId).map((x) => x.box),
  ];
  return snapTargets(others, margin / width, margin / height);
}

/** Guide lines across the page while something snaps to them. */
function GuideLines({ guides }: { guides: Guides }) {
  return (
    <>
      {guides.x.map((x) => <div key={`x${x}`} aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-fuchsia-500" style={{ left: `${x * 100}%` }} />)}
      {guides.y.map((y) => <div key={`y${y}`} aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-px bg-fuchsia-500" style={{ top: `${y * 100}%` }} />)}
    </>
  );
}

/** Pictures in front of the text; drawings and pictures set behind it go on the layer below. */
const inFront = (s: Shape) => s.kind === "image" && !s.behind;
/** Pictures keep their proportions (corner handles only), unless they stretch like a frame. */
const keepsProportions = (s: Shape | undefined) => !!s && s.kind === "image" && !s.stretch;

function ShapeLayer({ page, paper, selectedShapeId, labels, onSelectShape, onShapeBox, front = false }: PagePaneProps & { page: WorkspacePage; front?: boolean }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<ShapeDrag | null>(null);
  const [guides, setGuides] = useState<Guides>(NO_GUIDES);
  const shapes = (page.shapes ?? []).filter((s) => inFront(s) === front);
  if (shapes.length === 0) return null;

  const start = (e: ReactPointerEvent, shape: Shape, handle: Handle | null) => {
    if (e.button !== 0 || !layerRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    if (shape.id !== selectedShapeId) onSelectShape(page.index, shape.id);
    setDrag({ id: shape.id, handle, start: pointIn(layerRef.current, e.clientX, e.clientY), orig: shape.box, box: shape.box });
  };
  const move = (e: ReactPointerEvent) => {
    if (!drag || !layerRef.current) return;
    const [px, py] = pointIn(layerRef.current, e.clientX, e.clientY);
    const rect = layerRef.current.getBoundingClientRect();
    const targets = pageTargets(page, paper, drag.id);
    const [tx, ty] = [SNAP_PX / (rect.width || 1), SNAP_PX / (rect.height || 1)];
    const snapped = drag.handle
      ? snapResize(resizeBox(drag.orig, drag.handle, px, py), drag.handle, targets, tx, ty)
      : snapMove(moveBox(drag.orig, px - drag.start[0], py - drag.start[1]), targets, tx, ty);
    const locked = drag.handle && keepsProportions(shapes.find((s) => s.id === drag.id));
    setDrag({ ...drag, box: locked && drag.handle ? lockAspect(drag.orig, snapped.box, drag.handle) : snapped.box });
    setGuides(locked ? NO_GUIDES : snapped.guides);
  };
  const end = () => {
    if (!drag) return;
    if (drag.box.some((v, i) => Math.abs(v - drag.orig[i]) > 0.0005)) onShapeBox(page.index, drag.id, drag.box);
    setDrag(null);
    setGuides(NO_GUIDES);
  };
  // Pointer capture sends a drag's moves to the element that started it; they bubble up to the shape's box.
  const tracking = { onPointerMove: move, onPointerUp: end, onPointerCancel: () => { setDrag(null); setGuides(NO_GUIDES); } };

  return (
    <div ref={layerRef} className="absolute inset-0">
      {shapes.map((shape) => {
        const box = drag?.id === shape.id ? drag.box : shape.box;
        const selected = shape.id === selectedShapeId;
        const common = { vectorEffect: "non-scaling-stroke" as const, stroke: shape.stroke, style: { strokeWidth: `max(1px, ${paperLen(shape.strokeWidth)})` } };
        // A wide invisible stroke makes thin lines and empty shapes easy to grab.
        const hit = {
          vectorEffect: "non-scaling-stroke" as const,
          stroke: "transparent",
          strokeWidth: 12,
          fill: shape.fill ? "transparent" : "none",
          className: "pointer-events-auto cursor-pointer",
          style: { pointerEvents: shape.fill ? ("all" as const) : ("stroke" as const) },
          onPointerDown: (e: ReactPointerEvent) => start(e, shape, null),
        };
        const y1 = shape.flip ? "100%" : "0";
        const y2 = shape.flip ? "0" : "100%";
        return (
          <div
            key={shape.id}
            className={cn("absolute", selected && "pointer-events-auto cursor-move")}
            style={placed(box)}
            onPointerDown={selected ? (e) => start(e, shape, null) : undefined}
            {...tracking}
          >
            {shape.kind === "image" ? (
              <div className="pointer-events-auto absolute inset-0 cursor-pointer" onPointerDown={(e) => start(e, shape, null)}>
                <ShapePicture shape={shape} alt={labels.shape(shape)} />
              </div>
            ) : (
            <svg className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none" role="img" aria-label={labels.shape(shape)}>
              {shape.kind === "line" ? (
                <>
                  <line x1="0" y1={y1} x2="100%" y2={y2} {...common} strokeLinecap="round" />
                  <line x1="0" y1={y1} x2="100%" y2={y2} {...hit} />
                </>
              ) : shape.kind === "ellipse" ? (
                <>
                  <ellipse cx="50%" cy="50%" rx="50%" ry="50%" {...common} fill={shape.fill ?? "none"} />
                  <ellipse cx="50%" cy="50%" rx="50%" ry="50%" {...hit} />
                </>
              ) : (
                <>
                  <rect x="0" y="0" width="100%" height="100%" {...common} fill={shape.fill ?? "none"} />
                  <rect x="0" y="0" width="100%" height="100%" {...hit} />
                </>
              )}
            </svg>
            )}
            {selected && (
              <>
                <div className="pointer-events-none absolute -inset-1 rounded-sm border border-dashed border-gold" />
                {(keepsProportions(shape) ? CORNER_HANDLES : HANDLE_NAMES).map((hd) => (
                  <span
                    key={hd}
                    aria-hidden="true"
                    onPointerDown={(e) => start(e, shape, hd)}
                    className={cn("pointer-events-auto absolute h-2.5 w-2.5 rounded-[2px] border border-gold bg-white shadow", HANDLES[hd])}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}
      <GuideLines guides={guides} />
    </div>
  );
}

/* ───────── Free layout ───────── */

type FrameDrag = {
  id: string;
  handle: Handle | null;
  startClient: [number, number];
  start: [number, number];
  orig: Box;
  box: Box;
  moved: boolean;
  /** Already selected when pressed: a click (no drag) then starts typing, like Canva. */
  wasSelected: boolean;
};

/**
 * A free-layout page's blocks, each in its frame. Press and drag to move (snapping to the page
 * and the other items), drag a handle to resize, click a selected block (or double-click) to
 * type in it; the keyboard nudges, deletes and duplicates (see EditorView).
 */
function FreeLayer(props: PagePaneProps & { page: WorkspacePage }) {
  const { page, paper, selectedId, editingId, onSelect, onStartEdit, onFrame } = props;
  const layerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<FrameDrag | null>(null);
  const [guides, setGuides] = useState<Guides>(NO_GUIDES);
  const framed = page.blocks.filter((b) => b.frame);

  const begin = (e: ReactPointerEvent, block: WorkspaceBlock, handle: Handle | null) => {
    if (e.button !== 0 || !layerRef.current || !block.frame) return;
    if (!handle && block.id === editingId) return; // typing: the pointer selects text
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const wasSelected = block.id === selectedId;
    if (!wasSelected) onSelect(block.id);
    const start = pointIn(layerRef.current, e.clientX, e.clientY);
    setDrag({ id: block.id, handle, startClient: [e.clientX, e.clientY], start, orig: block.frame, box: block.frame, moved: false, wasSelected });
  };
  const move = (e: ReactPointerEvent) => {
    if (!drag || !layerRef.current) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startClient[0], e.clientY - drag.startClient[1]) < 3) return;
    const [px, py] = pointIn(layerRef.current, e.clientX, e.clientY);
    const rect = layerRef.current.getBoundingClientRect();
    const targets = pageTargets(page, paper, drag.id);
    const [tx, ty] = [SNAP_PX / (rect.width || 1), SNAP_PX / (rect.height || 1)];
    const snapped = drag.handle
      ? snapResize(resizeBox(drag.orig, drag.handle, px, py), drag.handle, targets, tx, ty)
      : snapMove(moveBox(drag.orig, px - drag.start[0], py - drag.start[1]), targets, tx, ty);
    setDrag({ ...drag, box: snapped.box, moved: true });
    setGuides(snapped.guides);
  };
  const end = (e: ReactPointerEvent) => {
    if (!drag) return;
    if (drag.moved) {
      if (drag.box.some((v, i) => Math.abs(v - drag.orig[i]) > 0.0005)) onFrame(drag.id, drag.box);
    } else if (!drag.handle && drag.wasSelected) {
      onStartEdit(drag.id, [e.clientX, e.clientY]); // a click on the selected box: type where clicked
    }
    setDrag(null);
    setGuides(NO_GUIDES);
  };
  const tracking = { onPointerMove: move, onPointerUp: end, onPointerCancel: () => { setDrag(null); setGuides(NO_GUIDES); } };

  return (
    <div ref={layerRef} className="absolute inset-0">
      {framed.map((b) => (
        <FramedBlock
          key={b.id}
          {...props}
          block={b}
          frame={drag?.id === b.id ? drag.box : (b.frame as Box)}
          selected={b.id === selectedId}
          editing={b.id === editingId}
          onBoxDown={(e) => begin(e, b, null)}
          onHandleDown={(e, handle) => begin(e, b, handle)}
          tracking={tracking}
        />
      ))}
      <GuideLines guides={guides} />
    </div>
  );
}

function FramedBlock({ block, frame, selected, editing, onBoxDown, onHandleDown, tracking, ...props }: PagePaneProps & {
  block: WorkspaceBlock;
  frame: Box;
  selected: boolean;
  editing: boolean;
  onBoxDown: (e: ReactPointerEvent) => void;
  onHandleDown: (e: ReactPointerEvent, handle: Handle) => void;
  tracking: Record<string, (e: ReactPointerEvent) => void>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Selected but not typing: the box has the keyboard (arrows nudge it, Delete removes it, Enter types).
  useLayoutEffect(() => {
    if (selected && !editing) ref.current?.focus({ preventScroll: true });
  }, [selected, editing]);
  const [x, y, w, h] = frame;
  const inner = { ...props, block, free: true };
  return (
    <div
      ref={ref}
      data-frame-id={block.id}
      role="group"
      aria-label={props.labels.block(block)}
      tabIndex={selected && !editing ? 0 : -1}
      onPointerDown={onBoxDown}
      onDoubleClick={(e) => props.onStartEdit(block.id, [e.clientX, e.clientY])}
      {...tracking}
      className={cn(
        "pointer-events-auto absolute outline-none",
        editing ? "cursor-text" : "cursor-move [&_[contenteditable]]:pointer-events-none",
        !selected && "hover:outline hover:outline-1 hover:outline-fuchsia-400/70",
      )}
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, minHeight: `${h * 100}%` }}
    >
      {block.type === "table" ? <TableBlock key={`${block.id}:${props.rev}`} {...inner} /> : <TextBlock key={`${block.id}:${props.rev}`} {...inner} />}
      {selected && (
        <>
          <div aria-hidden="true" className={cn("pointer-events-none absolute -inset-1 rounded-sm border-2", editing ? "border-fuchsia-500/50" : "border-fuchsia-500")} />
          {!editing &&
            HANDLE_NAMES.map((hd) => (
              <span
                key={hd}
                aria-hidden="true"
                onPointerDown={(e) => onHandleDown(e, hd)}
                className={cn("pointer-events-auto absolute h-2.5 w-2.5 rounded-full border border-fuchsia-500 bg-white shadow", HANDLES[hd])}
              />
            ))}
        </>
      )}
    </div>
  );
}
