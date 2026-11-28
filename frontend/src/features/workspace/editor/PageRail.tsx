import { useEffect, useRef, useState } from "react";
import { PanelLeftClose, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "../../../lib/utils";
import { fmt } from "../../../lib/route";
import type { TranslationSchema } from "../../../i18n/translations";
import type { WorkspaceContent, WorkspacePage } from "../types";
import { htmlToText } from "./blocks";
import { renderPdfPage } from "./pdfDoc";

type T = TranslationSchema["files"];

interface PageRailProps {
  t: T;
  content: WorkspaceContent;
  current: number;
  /** The uploaded image (single-page originals). */
  imageUrl: string | null;
  /** The opened PDF (multi-page originals). */
  pdf: PDFDocumentProxy | null;
  canAdd: boolean;
  onGo: (index: number) => void;
  onAdd: () => void;
  onHide: () => void;
}

/** Left rail: a thumbnail per page, to jump around and to add a blank page. */
export function PageRail({ t, content, current, imageUrl, pdf, canAdd, onGo, onAdd, onHide }: PageRailProps) {
  const activeRef = useRef<HTMLButtonElement>(null);
  // (block body: newer browsers return a Promise from scrollIntoView, and an effect may only return a cleanup)
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [current]);

  return (
    <nav className="flex w-32 shrink-0 flex-col border-r border-line bg-panel" aria-label={t.pagesPanel}>
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-line pl-3 pr-1.5">
        <span className="font-khmer text-[13px] font-semibold text-stone-800 dark:text-stone-200">{t.pagesPanel}</span>
        <button type="button" onClick={onHide} className="flex h-7 w-7 items-center justify-center rounded-md text-stone-500 dark:text-stone-400 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer" title={t.hidePages} aria-label={t.hidePages}>
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>
      <ol className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 scrollbar-thin">
        {content.pages.map((page, i) => (
          <li key={page.index}>
            <button
              ref={i === current ? activeRef : undefined}
              type="button"
              onClick={() => onGo(i)}
              aria-current={i === current ? "page" : undefined}
              aria-label={fmt(t.page, { n: i + 1 })}
              className="group block w-full cursor-pointer"
            >
              <span className={cn("block overflow-hidden rounded-md border-2 bg-white transition-colors", i === current ? "border-gold" : "border-line group-hover:border-line-strong")}>
                <Thumb index={i} page={page} imageUrl={imageUrl} pdf={pdf} />
              </span>
              <span className={cn("mt-1 block text-center text-xs tabular-nums", i === current ? "font-semibold text-amber-700 dark:text-gold" : "text-stone-500 dark:text-stone-400")}>{i + 1}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="shrink-0 border-t border-line p-2">
        <button
          type="button"
          onClick={onAdd}
          disabled={!canAdd}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong py-2 font-khmer text-[13px] text-stone-700 dark:text-stone-300 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t.addPage}
        </button>
      </div>
    </nav>
  );
}

function Thumb({ index, page, imageUrl, pdf }: { index: number; page: WorkspacePage; imageUrl: string | null; pdf: PDFDocumentProxy | null }) {
  if (pdf && index < pdf.numPages) return <PdfThumb doc={pdf} index={index} />;
  if (!pdf && index === 0 && imageUrl) return <img src={imageUrl} alt="" className="block w-full" draggable={false} />;
  // A page added by hand (no original): a miniature of its text.
  const text = page.blocks.map((b) => htmlToText(b.html)).join(" ").slice(0, 220);
  return (
    <span className="block aspect-[1/1.414] overflow-hidden bg-[#FBF8F1] p-2 text-left font-khmer text-[5px] leading-snug text-stone-500" aria-hidden="true">
      {text}
    </span>
  );
}

function PdfThumb({ doc, index }: { doc: PDFDocumentProxy; index: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [aspect, setAspect] = useState(1.414);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stopped = false;
    let cancel: (() => void) | null = null;
    const io = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const job = await renderPdfPage(doc, index, canvas, 112);
        cancel = job.cancel;
        if (stopped) return job.cancel();
        setAspect(job.aspect);
      },
      { rootMargin: "300px" },
    );
    io.observe(canvas);
    return () => {
      stopped = true;
      io.disconnect();
      cancel?.();
    };
  }, [doc, index]);

  return <canvas ref={canvasRef} className="block w-full" style={{ aspectRatio: `1 / ${aspect}` }} aria-hidden="true" />;
}
