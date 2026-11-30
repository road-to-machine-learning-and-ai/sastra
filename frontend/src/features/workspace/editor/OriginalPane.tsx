import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Loader2 } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "../../../lib/utils";
import type { WorkspaceContent } from "../types";
import { renderPdfPage, type PdfState } from "./pdfDoc";
import { HANDLES, HANDLE_NAMES, fromCorners, moveBox, placed, resizeBox, clamp01, type Box, type Handle } from "./boxes";

const MIN_SIZE = 0.01;

/** select: click boxes to pick blocks · region: draw, move and resize boxes · text: click an empty spot to add text. */
export type ToolMode = "select" | "region" | "text";
export type { Box } from "./boxes";

interface OriginalPaneProps {
  mimeType: string;
  url: string | null;
  /** Shown instead of the original when it can't be loaded or rendered. */
  unavailable: string;
  failed: boolean;
  pdf: PdfState;
  content: WorkspaceContent;
  selectedId: string | null;
  showBoxes: boolean;
  zoom: number;
  sheetWidth?: number | null;
  mode: ToolMode;
  onSelect: (blockId: string) => void;
  /** A box was moved or resized (region mode). */
  onBoxChange: (blockId: string, box: Box) => void;
  /** A new region was drawn (region mode) or a spot clicked (text mode). */
  onCreateBox: (pageIndex: number, box: Box) => void;
  /** Registers each page's element so the editor can scroll to it. */
  pageRef: (index: number, el: HTMLElement | null) => void;
}

/** The uploaded file, page by page, with the transcribed blocks outlined on top. */
export function OriginalPane(props: OriginalPaneProps) {
  const spinner = (
    <div className="flex h-full items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-gold" />
    </div>
  );
  const unavailable = <p className="p-6 text-center font-khmer text-sm text-rose-300">{props.unavailable}</p>;
  if (props.failed) return unavailable;
  if (!props.url) return spinner;
  if (props.mimeType === "application/pdf") {
    if (props.pdf.error) return unavailable;
    if (!props.pdf.doc) return spinner;
    return <PdfPages {...props} doc={props.pdf.doc} />;
  }
  return <ImagePage {...props} url={props.url} />;
}

/* ───────── Boxes: select, draw, move, resize ───────── */

type Drag =
  | { kind: "draw"; start: [number, number]; box: Box }
  | { kind: "move"; id: string; start: [number, number]; orig: Box; box: Box }
  | { kind: "resize"; id: string; handle: Handle; orig: Box; box: Box };

type LayerProps = Pick<OriginalPaneProps, "content" | "selectedId" | "showBoxes" | "mode" | "onSelect" | "onBoxChange" | "onCreateBox"> & { pageIndex: number };

function PageLayer({ pageIndex, content, selectedId, showBoxes, mode, onSelect, onBoxChange, onCreateBox }: LayerProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const page = content.pages[pageIndex];
  if (!page) return null;

  const point = (e: ReactPointerEvent<HTMLElement> | ReactMouseEvent<HTMLElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [clamp01((e.clientX - r.left) / (r.width || 1)), clamp01((e.clientY - r.top) / (r.height || 1))];
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (mode !== "region" || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const p = point(e);
    const handle = target.closest<HTMLElement>("[data-handle]")?.dataset.handle as Handle | undefined;
    const id = target.closest<HTMLElement>("[data-box-id]")?.dataset.boxId;
    const block = id ? page.blocks.find((b) => b.id === id) : undefined;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (handle && block?.box) {
      setDrag({ kind: "resize", id: block.id, handle, orig: block.box, box: block.box });
    } else if (block?.box) {
      if (block.id !== selectedId) onSelect(block.id);
      setDrag({ kind: "move", id: block.id, start: p, orig: block.box, box: block.box });
    } else {
      setDrag({ kind: "draw", start: p, box: [p[0], p[1], 0, 0] });
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const [px, py] = point(e);
    if (drag.kind === "draw") {
      setDrag({ ...drag, box: fromCorners(drag.start[0], drag.start[1], px, py) });
    } else if (drag.kind === "move") {
      setDrag({ ...drag, box: moveBox(drag.orig, px - drag.start[0], py - drag.start[1]) });
    } else {
      setDrag({ ...drag, box: resizeBox(drag.orig, drag.handle, px, py) });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const [, , w, h] = drag.box;
    if (drag.kind === "draw") {
      if (w >= MIN_SIZE && h >= MIN_SIZE) onCreateBox(pageIndex, drag.box);
    } else if (w >= MIN_SIZE && h >= MIN_SIZE && drag.box.some((v, i) => Math.abs(v - drag.orig[i]) > 0.0005)) {
      onBoxChange(drag.id, drag.box);
    }
    setDrag(null);
  };

  // Text tool: click an empty spot to start a new text block there.
  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (mode !== "text" || (e.target as HTMLElement).closest("[data-box-id]")) return;
    const [x, y] = point(e);
    const w = 0.4;
    const h = 0.04;
    onCreateBox(pageIndex, [Math.min(x, 1 - w), Math.min(Math.max(0, y - h / 2), 1 - h), w, h]);
  };

  return (
    <div
      className={cn("absolute inset-0", mode === "region" ? "cursor-crosshair touch-none" : mode === "text" ? "cursor-text" : "pointer-events-none")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      onClick={onClick}
    >
      {page.blocks.map((b) => {
        const box = drag && drag.kind !== "draw" && drag.id === b.id ? drag.box : b.box;
        if (!box) return null;
        const selected = b.id === selectedId;
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => mode !== "region" && onSelect(b.id)}
            aria-label={b.html.replace(/<[^>]+>/g, " ").slice(0, 80) || undefined}
            aria-pressed={selected}
            data-box-id={b.id}
            className={cn(
              "pointer-events-auto absolute rounded-[3px] transition-colors",
              mode === "region" && selected ? "cursor-move" : "cursor-pointer",
              selected
                ? "border-2 border-gold bg-gold/20"
                : showBoxes || mode === "region"
                  ? "border border-sky-500/70 bg-sky-400/10 hover:bg-sky-400/25"
                  : "border border-transparent hover:border-sky-500/60 hover:bg-sky-400/10",
            )}
            style={placed(box)}
          >
            {selected && mode === "region" &&
              HANDLE_NAMES.map((hd) => (
                <span key={hd} data-handle={hd} aria-hidden="true" className={cn("absolute h-2.5 w-2.5 rounded-[2px] border border-gold bg-white shadow", HANDLES[hd])} />
              ))}
          </button>
        );
      })}
      {drag?.kind === "draw" && <div className="pointer-events-none absolute rounded-[3px] border-2 border-dashed border-gold bg-gold/10" style={placed(drag.box)} />}
    </div>
  );
}

/* ───────── Pages ───────── */

function ImagePage(props: OriginalPaneProps & { url: string }) {
  const scaledWidth = props.sheetWidth && props.sheetWidth > 0 ? props.sheetWidth : null;
  return (
    <div className={cn("mx-auto flex flex-col items-center px-4 py-5 sm:px-6", scaledWidth ? "w-fit min-w-full" : "w-full max-w-3xl")}>
      <div
        ref={(el) => {
          props.pageRef(0, el);
        }}
        style={scaledWidth ? { width: scaledWidth } : undefined}
        className={cn(
          "relative rounded-md shadow-[0_2px_12px_rgba(20,24,19,0.08),0_12px_32px_rgba(20,24,19,0.10)] ring-1 ring-black/[0.06] dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)] dark:ring-white/10",
          !scaledWidth && "w-full",
        )}
      >
        <img src={props.url} alt="" className="block w-full select-none rounded-md" draggable={false} />
        <PageLayer {...props} pageIndex={0} />
      </div>
    </div>
  );
}

function PdfPages(props: OriginalPaneProps & { doc: PDFDocumentProxy }) {
  const scaledWidth = props.sheetWidth && props.sheetWidth > 0 ? props.sheetWidth : null;
  return (
    <div className={cn("mx-auto flex flex-col items-center gap-5 px-4 py-5 sm:px-6", scaledWidth ? "w-fit min-w-full" : "w-full max-w-3xl")}>
      {Array.from({ length: props.doc.numPages }, (_, i) => (
        <PdfPage key={i} index={i} {...props} />
      ))}
    </div>
  );
}

function PdfPage({ index, doc, ...props }: OriginalPaneProps & { index: number; doc: PDFDocumentProxy }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const renderedWidthRef = useRef(0);
  const [aspect, setAspect] = useState(1.414);
  const [rendered, setRendered] = useState(false);
  const scaledWidth = props.sheetWidth && props.sheetWidth > 0 ? props.sheetWidth : null;

  // Render when the page scrolls near the viewport.
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder || rendered) return;
    let cancel: (() => void) | null = null;
    let stopped = false;
    const io = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting || !canvasRef.current) return;
        io.disconnect();
        const target = Math.min(2200, Math.max(500, Math.round(scaledWidth ?? (holder.clientWidth || 800))));
        const job = await renderPdfPage(doc, index, canvasRef.current, target);
        cancel = job.cancel;
        if (stopped) return job.cancel();
        renderedWidthRef.current = target;
        setAspect(job.aspect);
        await job.done;
        if (!stopped) setRendered(true);
      },
      { rootMargin: "600px" },
    );
    io.observe(holder);
    return () => {
      stopped = true;
      io.disconnect();
      cancel?.();
    };
  }, [doc, index, rendered, scaledWidth]);

  // Re-render sharply when zoomed significantly higher than the last rendered canvas resolution.
  useEffect(() => {
    if (!rendered || !scaledWidth || !canvasRef.current) return;
    const want = Math.min(2200, Math.max(500, Math.round(scaledWidth)));
    const prev = renderedWidthRef.current;
    if (prev > 0 && want <= prev * 1.15 && want >= prev * 0.65) return;
    let stopped = false;
    let cancel: (() => void) | null = null;
    const id = window.setTimeout(async () => {
      if (stopped || !canvasRef.current) return;
      const job = await renderPdfPage(doc, index, canvasRef.current, want);
      cancel = job.cancel;
      if (stopped) return job.cancel();
      await job.done;
      if (!stopped) renderedWidthRef.current = want;
    }, 150);
    return () => {
      stopped = true;
      window.clearTimeout(id);
      cancel?.();
    };
  }, [doc, index, rendered, scaledWidth]);

  return (
    <div
      ref={(el) => {
        holderRef.current = el;
        props.pageRef(index, el);
      }}
      className={cn(
        "relative rounded-md bg-white shadow-[0_2px_12px_rgba(20,24,19,0.08),0_12px_32px_rgba(20,24,19,0.10)] ring-1 ring-black/[0.06] dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)] dark:ring-white/10",
        !scaledWidth && "w-full",
      )}
      style={{ aspectRatio: `1 / ${aspect}`, ...(scaledWidth ? { width: scaledWidth } : null) }}
    >
      <canvas ref={canvasRef} className="block h-full w-full rounded-md" />
      {!rendered && <Loader2 className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 animate-spin text-stone-400" />}
      <PageLayer {...props} pageIndex={index} />
    </div>
  );
}
