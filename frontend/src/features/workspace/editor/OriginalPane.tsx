import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../../lib/utils";
import type { WorkspaceContent } from "../types";

interface OriginalPaneProps {
  mimeType: string;
  url: string | null;
  bytes: ArrayBuffer | null;
  content: WorkspaceContent;
  selectedId: string | null;
  showBoxes: boolean;
  zoom: number;
  onSelect: (blockId: string) => void;
  /** Registers each page's element so the editor can scroll to it. */
  pageRef: (index: number, el: HTMLElement | null) => void;
}

/** The uploaded file, page by page, with the transcribed blocks outlined on top. */
export function OriginalPane(props: OriginalPaneProps) {
  const { mimeType, url, bytes } = props;
  if (!url) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-gold" />
      </div>
    );
  }
  return mimeType === "application/pdf" && bytes ? <PdfPages {...props} bytes={bytes} /> : <ImagePage {...props} url={url} />;
}

function Boxes({ content, pageIndex, selectedId, showBoxes, onSelect }: Pick<OriginalPaneProps, "content" | "selectedId" | "showBoxes" | "onSelect"> & { pageIndex: number }) {
  const page = content.pages[pageIndex];
  if (!page) return null;
  return (
    <>
      {page.blocks.map((b) => {
        if (!b.box) return null;
        const [x, y, w, h] = b.box;
        const selected = b.id === selectedId;
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => onSelect(b.id)}
            aria-label={b.html.replace(/<[^>]+>/g, " ").slice(0, 80)}
            data-box-id={b.id}
            className={cn(
              "absolute rounded-[3px] transition-colors cursor-pointer",
              selected
                ? "border-2 border-gold bg-gold/20"
                : showBoxes
                  ? "border border-sky-500/70 bg-sky-400/10 hover:bg-sky-400/25"
                  : "border border-transparent hover:border-sky-500/60 hover:bg-sky-400/10",
            )}
            style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
          />
        );
      })}
    </>
  );
}

function ImagePage(props: OriginalPaneProps & { url: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-5" style={{ zoom: props.zoom }}>
      <div ref={(el) => props.pageRef(0, el)} className="relative overflow-hidden rounded-md shadow-xl shadow-black/40">
        <img src={props.url} alt="" className="block w-full select-none" draggable={false} />
        <Boxes {...props} pageIndex={0} />
      </div>
    </div>
  );
}

function PdfPages(props: OriginalPaneProps & { bytes: ArrayBuffer }) {
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState(false);
  const docRef = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // pdf.js is large: load it only when a PDF is actually opened.
        const pdfjs = await import("pdfjs-dist");
        const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const doc = await pdfjs.getDocument({ data: new Uint8Array(props.bytes.slice(0)) }).promise;
        if (cancelled) return void doc.destroy();
        docRef.current = doc;
        setPageCount(doc.numPages);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
      void docRef.current?.destroy();
      docRef.current = null;
    };
  }, [props.bytes]);

  if (error) return <p className="p-6 text-center text-sm text-rose-300">PDF preview unavailable.</p>;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-5" style={{ zoom: props.zoom }}>
      {Array.from({ length: pageCount }, (_, i) => (
        <PdfPage key={i} index={i} doc={docRef} {...props} />
      ))}
    </div>
  );
}

function PdfPage({ index, doc, ...props }: OriginalPaneProps & { index: number; doc: React.MutableRefObject<import("pdfjs-dist").PDFDocumentProxy | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(1.414);
  const [rendered, setRendered] = useState(false);

  // Render when the page scrolls near the viewport.
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder || rendered) return;
    let task: { cancel: () => void } | null = null;
    const io = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting || !doc.current || !canvasRef.current) return;
        io.disconnect();
        const page = await doc.current.getPage(index + 1);
        const base = page.getViewport({ scale: 1 });
        setAspect(base.height / base.width);
        const width = Math.min(holder.clientWidth || 800, 1000) * (window.devicePixelRatio || 1);
        const viewport = page.getViewport({ scale: width / base.width });
        const canvas = canvasRef.current;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const render = page.render({ canvas, viewport });
        task = render;
        await render.promise.catch(() => {});
        setRendered(true);
      },
      { rootMargin: "600px" },
    );
    io.observe(holder);
    return () => {
      io.disconnect();
      task?.cancel();
    };
  }, [doc, index, rendered]);

  return (
    <div
      ref={(el) => {
        holderRef.current = el;
        props.pageRef(index, el);
      }}
      className="relative overflow-hidden rounded-md bg-white shadow-xl shadow-black/40"
      style={{ aspectRatio: `1 / ${aspect}` }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {!rendered && <Loader2 className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 animate-spin text-stone-400" />}
      <Boxes {...props} pageIndex={index} />
    </div>
  );
}
