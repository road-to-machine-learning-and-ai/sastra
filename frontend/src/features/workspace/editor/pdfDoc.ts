import { useEffect, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

export interface PdfState {
  doc: PDFDocumentProxy | null;
  error: boolean;
}

/**
 * Open a PDF once and share it between the original pane and the page rail.
 * pdf.js is large, so it is loaded only when a PDF is actually opened.
 */
export function usePdfDocument(bytes: ArrayBuffer | null): PdfState {
  const [state, setState] = useState<PdfState>({ doc: null, error: false });

  useEffect(() => {
    if (!bytes) return;
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        task = pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) });
        const doc = await task.promise;
        if (!cancelled) setState({ doc, error: false });
      } catch {
        if (!cancelled) setState({ doc: null, error: true });
      }
    })();
    return () => {
      cancelled = true;
      void task?.destroy();
      setState({ doc: null, error: false });
    };
  }, [bytes]);

  return state;
}

/** Draw one PDF page into a canvas at the given CSS width. Returns the page's height / width. */
export async function renderPdfPage(doc: PDFDocumentProxy, index: number, canvas: HTMLCanvasElement, cssWidth: number): Promise<{ aspect: number; cancel: () => void; done: Promise<void> }> {
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const width = cssWidth * (window.devicePixelRatio || 1);
  const viewport = page.getViewport({ scale: width / base.width });
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const task = page.render({ canvas, viewport });
  return { aspect: base.height / base.width, cancel: () => task.cancel(), done: task.promise.catch(() => {}) };
}
