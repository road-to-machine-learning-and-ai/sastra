/** Geometry for boxes normalised to 0..1 of a page: regions on the original, shapes on the new paper. */

export type Box = [number, number, number, number];
export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

/** Where each resize handle sits on a box, and its cursor. */
export const HANDLES: Record<Handle, string> = {
  nw: "-left-1.5 -top-1.5 cursor-nwse-resize",
  n: "left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize",
  ne: "-right-1.5 -top-1.5 cursor-nesw-resize",
  e: "-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize",
  se: "-bottom-1.5 -right-1.5 cursor-nwse-resize",
  s: "-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize",
  sw: "-bottom-1.5 -left-1.5 cursor-nesw-resize",
  w: "-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize",
};
export const HANDLE_NAMES = Object.keys(HANDLES) as Handle[];

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Corners in any order -> [x, y, w, h] inside the page. */
export function fromCorners(ax: number, ay: number, bx: number, by: number): Box {
  const x0 = clamp01(Math.min(ax, bx));
  const y0 = clamp01(Math.min(ay, by));
  return [x0, y0, clamp01(Math.max(ax, bx)) - x0, clamp01(Math.max(ay, by)) - y0];
}

/** `box` moved by (dx, dy), kept on the page. */
export function moveBox([x, y, w, h]: Box, dx: number, dy: number): Box {
  return [Math.min(1 - w, Math.max(0, x + dx)), Math.min(1 - h, Math.max(0, y + dy)), w, h];
}

/** `box` with the edges named by `handle` dragged to (px, py). */
export function resizeBox([x, y, w, h]: Box, handle: Handle, px: number, py: number): Box {
  let [x0, y0, x1, y1] = [x, y, x + w, y + h];
  if (handle.includes("w")) x0 = px;
  if (handle.includes("e")) x1 = px;
  if (handle.includes("n")) y0 = py;
  if (handle.includes("s")) y1 = py;
  return fromCorners(x0, y0, x1, y1);
}

/** Absolute-position style for a box, in % of its page. */
export const placed = ([x, y, w, h]: Box) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });

/** A pointer position as a fraction of an element's box. */
export function pointIn(el: Element, clientX: number, clientY: number): [number, number] {
  const r = el.getBoundingClientRect();
  return [clamp01((clientX - r.left) / (r.width || 1)), clamp01((clientY - r.top) / (r.height || 1))];
}

/** Corner handles: the ones that resize a picture without changing its proportions. */
export const CORNER_HANDLES: Handle[] = ["nw", "ne", "se", "sw"];

/**
 * `box` (a corner drag of `orig`) grown or shrunk to `orig`'s proportions, the opposite corner
 * staying put, and kept on the page. Proportions in page fractions are the same as on paper,
 * since both boxes are fractions of the same page.
 */
export function lockAspect(orig: Box, box: Box, handle: Handle): Box {
  const [ox, oy, ow, oh] = orig;
  if (ow <= 0 || oh <= 0) return box;
  const west = handle.includes("w");
  const north = handle.includes("n");
  const ax = west ? ox + ow : ox; // the corner that doesn't move
  const ay = north ? oy + oh : oy;
  const room = Math.min((west ? ax : 1 - ax) / ow, (north ? ay : 1 - ay) / oh);
  const s = Math.max(0.02 / Math.min(ow, oh), Math.min(Math.max(box[2] / ow, box[3] / oh), room));
  const w = ow * s;
  const h = oh * s;
  return [west ? ax - w : ax, north ? ay - h : ay, w, h];
}
