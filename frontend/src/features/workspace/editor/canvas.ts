/**
 * Free layout (editing a page like a slide in Canva or PowerPoint): blocks get a frame on the
 * paper, [x, y, width, height] as fractions of it, like shapes. This is the geometry: turning a
 * page's flowing blocks into frames where they already are, snapping to guides while dragging,
 * aligning to the page, layering, and back to reading order.
 */
import type { WorkspaceBlock, WorkspacePage } from "../types";
import { moveBox, type Box, type Handle } from "./boxes";

/** A page is laid out freely once any of its blocks has a frame. */
export const isFreePage = (page: WorkspacePage) => page.blocks.some((b) => !!b.frame);

const round = (n: number) => Math.round(n * 100000) / 100000;

export interface Rect { left: number; top: number; width: number; height: number }

/**
 * Frames for blocks drawn at `rects` on a sheet drawn at `sheet`: the same places, as fractions
 * of the paper (`paperRatio` = paper height / width; the sheet may be taller when text overflows).
 */
export function framesFromRects(sheet: Rect, paperRatio: number, rects: Map<string, Rect>): Map<string, Box> {
  const paperHeight = sheet.width * paperRatio;
  const frames = new Map<string, Box>();
  if (!sheet.width || !paperHeight) return frames;
  rects.forEach((r, id) => {
    if (!r.width) return;
    frames.set(id, [
      round((r.left - sheet.left) / sheet.width),
      round((r.top - sheet.top) / paperHeight),
      round(r.width / sheet.width),
      round(r.height / paperHeight),
    ]);
  });
  return frames;
}

/** Lines an edge or a centre can snap to. */
export interface Guides { x: number[]; y: number[] }
export const NO_GUIDES: Guides = { x: [], y: [] };

/** The page's edges, margins and centre, and the edges and centres of the other items on it. */
export function snapTargets(others: Box[], marginX: number, marginY: number): Guides {
  const x = [0, marginX, 0.5, 1 - marginX, 1];
  const y = [0, marginY, 0.5, 1 - marginY, 1];
  for (const [bx, by, bw, bh] of others) {
    x.push(bx, bx + bw / 2, bx + bw);
    y.push(by, by + bh / 2, by + bh);
  }
  return { x, y };
}

function nearest(values: number[], targets: number[], threshold: number): { delta: number; line: number } | null {
  let best: { delta: number; line: number } | null = null;
  for (const v of values) {
    for (const t of targets) {
      const delta = t - v;
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, line: t };
    }
  }
  return best;
}

/** A moved box, shifted so its left, centre or right (top, middle or bottom) meets the closest guide. */
export function snapMove(box: Box, targets: Guides, tx: number, ty: number): { box: Box; guides: Guides } {
  const [x, y, w, h] = box;
  const sx = nearest([x, x + w / 2, x + w], targets.x, tx);
  const sy = nearest([y, y + h / 2, y + h], targets.y, ty);
  return { box: [x + (sx?.delta ?? 0), y + (sy?.delta ?? 0), w, h], guides: { x: sx ? [sx.line] : [], y: sy ? [sy.line] : [] } };
}

/** A resized box whose dragged edges meet the closest guides. */
export function snapResize(box: Box, handle: Handle, targets: Guides, tx: number, ty: number): { box: Box; guides: Guides } {
  let [x0, y0, x1, y1] = [box[0], box[1], box[0] + box[2], box[1] + box[3]];
  const guides: Guides = { x: [], y: [] };
  const snap = (value: number, on: number[], t: number, into: number[]) => {
    const s = nearest([value], on, t);
    if (!s) return value;
    into.push(s.line);
    return value + s.delta;
  };
  if (handle.includes("w")) x0 = snap(x0, targets.x, tx, guides.x);
  if (handle.includes("e")) x1 = snap(x1, targets.x, tx, guides.x);
  if (handle.includes("n")) y0 = snap(y0, targets.y, ty, guides.y);
  if (handle.includes("s")) y1 = snap(y1, targets.y, ty, guides.y);
  return { box: [x0, y0, Math.max(0.02, x1 - x0), Math.max(0, y1 - y0)], guides };
}

/** `box` moved by (dx, dy) of the paper, kept on the page. */
export const nudgeBox = (box: Box, dx: number, dy: number): Box => moveBox(box, dx, dy).map(round) as Box;

export type PageAlign = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** `box` lined up with the page's margins (left, right, top, bottom) or centre. */
export function alignBox([x, y, w, h]: Box, how: PageAlign, marginX: number, marginY: number): Box {
  const placed: Record<PageAlign, Box> = {
    left: [marginX, y, w, h],
    center: [(1 - w) / 2, y, w, h],
    right: [1 - marginX - w, y, w, h],
    top: [x, marginY, w, h],
    middle: [x, (1 - h) / 2, w, h],
    bottom: [x, 1 - marginY - h, w, h],
  };
  return placed[how].map(round) as Box;
}

export type LayerMove = "forward" | "backward";

/** Items in drawing order (the last is on top) with one moved a layer up or down. */
export function moveLayer<T extends { id: string }>(items: T[], id: string, move: LayerMove): T[] {
  const i = items.findIndex((item) => item.id === id);
  const j = move === "forward" ? i + 1 : i - 1;
  if (i < 0 || j < 0 || j >= items.length) return items;
  const next = [...items];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Back to a document: the blocks in reading order (top to bottom, left to right), flowing again. */
export function toFlow(blocks: WorkspaceBlock[]): WorkspaceBlock[] {
  const flowing = blocks.filter((b) => !b.frame);
  const framed = blocks
    .filter((b) => b.frame)
    .sort((a, b) => Math.round(a.frame![1] * 50) - Math.round(b.frame![1] * 50) || a.frame![0] - b.frame![0]);
  return [...flowing, ...framed].map((b) => {
    const copy = { ...b };
    delete copy.frame;
    return copy;
  });
}

/** Where to drop a new frame of size (w, h) so it's visible: the page centre, stepped for each one there. */
export function newFrame(page: WorkspacePage, w: number, h: number): Box {
  const taken = page.blocks.filter((b) => b.frame).length;
  const step = (taken % 6) * 0.02;
  return [round((1 - w) / 2 + step), round(0.4 + step), w, h];
}
