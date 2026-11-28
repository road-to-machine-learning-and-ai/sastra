import { useLayoutEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "../../../lib/utils";
import type { Paper, Shape, WorkspaceBlock, WorkspaceContent, WorkspacePage } from "../types";
import { TYPE_DEFAULTS, blockCss, paperLen, paperPx, sanitizeHtml } from "./blocks";
import { HANDLES, HANDLE_NAMES, moveBox, placed, pointIn, resizeBox, type Box, type Handle } from "./boxes";
import { columnFractions, emptyTable } from "./table";

export interface PagePaneProps {
  content: WorkspaceContent;
  paper: Paper;
  selectedId: string | null;
  selectedShapeId: string | null;
  /** Bumped by undo/redo/AI edits so blocks re-read their HTML from state. */
  rev: number;
  zoom: number;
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
  blockRef: (id: string, el: HTMLElement | null) => void;
  pageRef: (index: number, el: HTMLElement | null) => void;
}

/**
 * The rebuilt document: one sheet of the chosen paper per original page, drawn at the
 * paper's real proportions. Every size is in paper px and scales with the sheet (`--u`).
 */
export function PagePane(props: PagePaneProps) {
  return (
    <div className="mx-auto w-full max-w-[860px] space-y-8 px-4 pt-5 pb-10" style={{ zoom: props.zoom }}>
      {props.content.pages.map((page) => (
        <Sheet key={page.index} page={page} {...props} />
      ))}
    </div>
  );
}

function Sheet({ page, ...props }: PagePaneProps & { page: WorkspacePage }) {
  const { paper, labels } = props;
  const { width, height } = paperPx(paper);
  const margin = (paper.margin * 96) / 25.4;
  const ref = useRef<HTMLElement | null>(null);
  const [overflow, setOverflow] = useState(false);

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
      className="relative bg-[#FAF8F2] text-[#20241E] shadow-xl shadow-black/40"
      style={{ aspectRatio: `${width} / ${height}`, containerType: "inline-size", ["--u" as string]: `calc(100cqw / ${width})` } as CSSProperties}
    >
      <div style={{ padding: paperLen(margin) }}>
        {page.blocks.length === 0 ? (
          <p className="text-center font-khmer text-sm text-stone-400">{labels.emptyPage}</p>
        ) : (
          page.blocks.map((b) =>
            b.type === "table" ? (
              <TableBlock key={`${b.id}:${props.rev}`} block={b} {...props} />
            ) : (
              <TextBlock key={`${b.id}:${props.rev}`} block={b} {...props} />
            ),
          )
        )}
      </div>

      {/* Exactly one paper tall, even when the text overflows: shapes and the page edge live here. */}
      <div className="pointer-events-none absolute inset-x-0 top-0" style={{ aspectRatio: `${width} / ${height}` }}>
        <ShapeLayer page={page} {...props} />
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

function TextBlock({ block, selectedId, labels, onSelect, onHtml, onSplit, onRemoveEmpty, blockRef }: PagePaneProps & { block: WorkspaceBlock }) {
  const ref = useRef<HTMLDivElement>(null);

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
    if (e.key === "Enter" && e.shiftKey) {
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
    if (e.key === "Backspace" && (el.textContent || "") === "") {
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
        block.id === selectedId ? "ring-2 ring-gold/70" : "hover:ring-1 hover:ring-stone-300",
      )}
      style={{ ...blockCss(block), ...(block.type === "list_item" ? { marginLeft: paperLen((block.style.indent ?? 0) + 18) } : null) }}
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

function TableBlock({ block, selectedId, labels, onSelect, onCellHtml, onCellFocus, blockRef }: PagePaneProps & { block: WorkspaceBlock }) {
  const table = block.table ?? emptyTable(1, 1);
  const s = { ...TYPE_DEFAULTS.table, ...block.style };
  const fractions = columnFractions(table);
  const css = blockCss(block);
  const border = `max(1px, ${paperLen(1)}) solid #262624`;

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
      className={cn("rounded-sm outline-none", block.id === selectedId ? "ring-2 ring-gold/70 ring-offset-2" : "hover:ring-1 hover:ring-stone-300")}
      style={{ marginTop: css.marginTop, marginBottom: css.marginBottom, marginLeft: css.marginLeft }}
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
                      backgroundColor: cell.header ? "#EFEBE2" : undefined,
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

function ShapeLayer({ page, selectedShapeId, labels, onSelectShape, onShapeBox }: PagePaneProps & { page: WorkspacePage }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<ShapeDrag | null>(null);
  const shapes = page.shapes ?? [];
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
    setDrag({ ...drag, box: drag.handle ? resizeBox(drag.orig, drag.handle, px, py) : moveBox(drag.orig, px - drag.start[0], py - drag.start[1]) });
  };
  const end = () => {
    if (!drag) return;
    if (drag.box.some((v, i) => Math.abs(v - drag.orig[i]) > 0.0005)) onShapeBox(page.index, drag.id, drag.box);
    setDrag(null);
  };
  // Pointer capture sends a drag's moves to the element that started it; they bubble up to the shape's box.
  const tracking = { onPointerMove: move, onPointerUp: end, onPointerCancel: () => setDrag(null) };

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
            {selected && (
              <>
                <div className="pointer-events-none absolute -inset-1 rounded-sm border border-dashed border-gold" />
                {HANDLE_NAMES.map((hd) => (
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
    </div>
  );
}
