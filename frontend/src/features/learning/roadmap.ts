/**
 * A major's roadmap as a tree, and the mind map's layout (like NotebookLM's): the root on the
 * left, each open branch's children stacked to its right, every node centred on its children.
 */
import type { RoadmapNode } from "./learningApi";

export const isLesson = (n: RoadmapNode) => !n.children || n.children.length === 0;

export function label(n: RoadmapNode, locale: string): string {
  return locale === "km" ? n.km : n.en;
}

/** Every lesson (leaf) under `n`, in study order. */
export function lessonsUnder(n: RoadmapNode): RoadmapNode[] {
  if (isLesson(n)) return [n];
  return (n.children ?? []).flatMap(lessonsUnder);
}

/** The nodes from the root to `id` (both included), or [] when it isn't in the tree. */
export function pathTo(root: RoadmapNode, id: string): RoadmapNode[] {
  if (root.id === id) return [root];
  for (const c of root.children ?? []) {
    const p = pathTo(c, id);
    if (p.length) return [root, ...p];
  }
  return [];
}

/** The lesson to study after `id`: the next one in order, or the first one inside an area. */
export function nextLesson(root: RoadmapNode, id: string): RoadmapNode | null {
  const path = pathTo(root, id);
  const node = path[path.length - 1];
  if (!node) return null;
  if (!isLesson(node)) return lessonsUnder(node)[0] ?? null;
  const all = lessonsUnder(root);
  const i = all.findIndex((n) => n.id === id);
  return i >= 0 && i < all.length - 1 ? all[i + 1] : null;
}

/**
 * Where to pick a major up: the topic last opened when it's an unfinished lesson, otherwise the next
 * unfinished lesson after it (or from the start). Null when every lesson is done.
 */
export function continueLesson(root: RoadmapNode, lastId: string | undefined, done: ReadonlySet<string>): RoadmapNode | null {
  const all = lessonsUnder(root);
  const path = lastId ? pathTo(root, lastId) : [];
  const first = path.length ? lessonsUnder(path[path.length - 1])[0] : undefined;
  const start = Math.max(0, first ? all.findIndex((l) => l.id === first.id) : 0);
  const open = (l: RoadmapNode) => !done.has(l.id);
  return all.slice(start).find(open) ?? all.find(open) ?? null;
}

/** Up to `n` unfinished lessons after `id`, in study order. */
export function lessonsAfter(root: RoadmapNode, id: string, done: ReadonlySet<string>, n: number): RoadmapNode[] {
  const all = lessonsUnder(root);
  const i = all.findIndex((l) => l.id === id);
  return all.slice(i + 1).filter((l) => !done.has(l.id)).slice(0, n);
}

export function branchIds(n: RoadmapNode): string[] {
  return isLesson(n) ? [] : [n.id, ...(n.children ?? []).flatMap(branchIds)];
}

/* ───────── Layout ───────── */

export interface Size {
  w: number;
  h: number;
}

export interface Placed {
  node: RoadmapNode;
  depth: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Index of the root's child this node descends from (its colour); -1 for the root. */
  branch: number;
  open: boolean;
  parent: Placed | null;
}

export interface MapLayout {
  nodes: Placed[];
  width: number;
  height: number;
}

export const GAP_X = 64;
export const GAP_Y = 12;

/**
 * Positions for every visible node. `size` gives a node's box (its label decides it); a node's
 * children show only when its id is in `open`.
 */
export function layoutMap(root: RoadmapNode, open: ReadonlySet<string>, size: (n: RoadmapNode, depth: number) => Size): MapLayout {
  const sizes = new Map<string, Size>();
  const sizeOf = (n: RoadmapNode, depth: number) => {
    let s = sizes.get(n.id);
    if (!s) sizes.set(n.id, (s = size(n, depth)));
    return s;
  };
  const shown = (n: RoadmapNode) => (!isLesson(n) && open.has(n.id) ? n.children ?? [] : []);
  const spans = new Map<string, number>();
  const span = (n: RoadmapNode, depth: number): number => {
    const kids = shown(n);
    const own = sizeOf(n, depth).h;
    const total = kids.length ? kids.reduce((sum, c) => sum + span(c, depth + 1), 0) + GAP_Y * (kids.length - 1) : 0;
    const v = Math.max(own, total);
    spans.set(n.id, v);
    return v;
  };
  span(root, 0);

  const nodes: Placed[] = [];
  let width = 0;
  const place = (n: RoadmapNode, depth: number, x: number, top: number, branch: number, parent: Placed | null) => {
    const s = sizeOf(n, depth);
    const full = spans.get(n.id)!;
    const p: Placed = { node: n, depth, x, y: top + (full - s.h) / 2, w: s.w, h: s.h, branch, open: shown(n).length > 0, parent };
    nodes.push(p);
    width = Math.max(width, x + s.w);
    const kids = shown(n);
    const total = kids.reduce((sum, c) => sum + spans.get(c.id)!, 0) + GAP_Y * Math.max(0, kids.length - 1);
    let y = top + (full - total) / 2;
    kids.forEach((c, i) => {
      place(c, depth + 1, x + s.w + GAP_X, y, depth === 0 ? i : branch, p);
      y += spans.get(c.id)! + GAP_Y;
    });
  };
  place(root, 0, 0, 0, -1, null);
  return { nodes, width, height: spans.get(root.id)! };
}

/** A curved connector from a parent's right edge to a child's left edge (SVG path). */
export function linkPath(from: Placed, to: Placed): string {
  const x1 = from.x + from.w;
  const y1 = from.y + from.h / 2;
  const x2 = to.x;
  const y2 = to.y + to.h / 2;
  const mid = (x1 + x2) / 2;
  return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
}

export type View = { x: number; y: number; k: number };
/** Room kept clear at the edges: the page header and the toolbar below it at the top, the hint bottom left. */
export const EDGE = { top: 116, right: 24, bottom: 48, left: 24 };

/** The view moved just enough to show a rectangle of the map (in map units) on a w × h screen; one too big shows its start. */
export function panInto(v: View, r: { x: number; y: number; w: number; h: number }, w: number, h: number): View {
  const shift = (lo: number, hi: number, min: number, max: number) => (hi - lo > max - min || lo < min ? min - lo : hi > max ? max - hi : 0);
  const dx = shift(v.x + r.x * v.k, v.x + (r.x + r.w) * v.k, EDGE.left, w - EDGE.right);
  const dy = shift(v.y + r.y * v.k, v.y + (r.y + r.h) * v.k, EDGE.top, h - EDGE.bottom);
  return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
}
