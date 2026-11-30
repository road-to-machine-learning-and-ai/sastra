import { useEffect, useState } from "react";

export type ZoomMode = "fit-width" | "fit-page" | "custom";

export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 3;
export const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3] as const;
export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;

export function clampZoom(z: number, min = ZOOM_MIN, max = ZOOM_MAX): number {
  return Math.min(max, Math.max(min, Math.round(z * 100) / 100));
}

/** Step cleanly up or down through standard document zoom levels from any effective zoom. */
export function stepZoom(current: number, direction: 1 | -1, min = ZOOM_MIN, max = ZOOM_MAX): number {
  const threshold = 0.03;
  if (direction > 0) {
    const next = ZOOM_STEPS.find((s) => s > current + threshold && s <= max);
    return clampZoom(next ?? current + 0.15, min, max);
  }
  const prev = [...ZOOM_STEPS].reverse().find((s) => s < current - threshold && s >= min);
  return clampZoom(prev ?? current - 0.15, min, max);
}

/** Compute scale factor so a paper sheet fits either the viewport width or the full page height. */
export function computeFitZoom(
  containerWidth: number,
  containerHeight: number,
  paperWidth: number,
  paperHeight: number,
  mode: "fit-width" | "fit-page",
  padding: { x?: number; y?: number } = {},
): number {
  if (containerWidth <= 0 || paperWidth <= 0 || paperHeight <= 0) return 1;
  const px = padding.x ?? 48;
  const py = padding.y ?? 48;
  const availW = Math.max(140, containerWidth - px);
  const availH = Math.max(140, (containerHeight > 0 ? containerHeight : containerWidth * 1.4) - py);
  const byWidth = availW / paperWidth;
  if (mode === "fit-width") return clampZoom(byWidth);
  const byHeight = availH / paperHeight;
  return clampZoom(Math.min(byWidth, byHeight));
}

/** Observe a DOM element's inner dimensions (safe with conditional mounts and test environments). */
export function useElementSize(el: HTMLElement | null): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!el) {
      setSize({ width: 0, height: 0 });
      return;
    }
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return size;
}

/** Intercept Ctrl/Meta+Wheel (and browser trackpad pinch) on a canvas element to zoom smoothly. */
export function usePinchZoom(el: HTMLElement | null, onZoomScale: (factor: number) => void, active = true) {
  useEffect(() => {
    if (!el || !active) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const delta = Math.max(-80, Math.min(80, e.deltaY));
      const factor = Math.exp(-delta * 0.0035);
      onZoomScale(factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [el, onZoomScale, active]);
}
