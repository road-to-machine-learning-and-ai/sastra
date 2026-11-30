import type { TableCell, TableData } from "../types";

/**
 * Tables are stored as a full grid (see types.ts): every row has a cell for every column, and
 * positions covered by another cell's colspan / rowspan are `{ covered: true }`. These helpers
 * keep that invariant while rows and columns are added or removed.
 */

export const MAX_ROWS = 100;
export const MAX_COLS = 20;

const blank = (): TableCell => ({ html: "" });
const covered = (): TableCell => ({ html: "", covered: true });
const cloneGrid = (t: TableData): TableCell[][] => t.rows.map((row) => row.map((cell) => ({ ...cell })));
const span = (n: number | undefined) => Math.max(1, n ?? 1);

export function emptyTable(rows: number, cols: number): TableData {
  return { rows: Array.from({ length: rows }, () => Array.from({ length: cols }, blank)) };
}

export const columnCount = (t: TableData) => t.rows[0]?.length ?? 0;

/** The cell whose span covers (r, c): [row, col] of the anchor. */
export function anchorOf(t: TableData, r: number, c: number): [number, number] {
  const cell = t.rows[r]?.[c];
  if (!cell?.covered) return [r, c];
  for (let rr = r; rr >= 0; rr--) {
    for (let cc = c; cc >= 0; cc--) {
      const a = t.rows[rr][cc];
      if (!a.covered && rr + span(a.rowspan) > r && cc + span(a.colspan) > c) return [rr, cc];
    }
  }
  return [r, c];
}

/** Column widths as fractions that add up to 1. */
export function columnFractions(t: TableData): number[] {
  const n = columnCount(t);
  const w = t.colWidths;
  if (!w || w.length !== n || w.some((x) => !(x > 0) || !Number.isFinite(x))) return Array.from({ length: n }, () => 1 / Math.max(1, n));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}

export function setCellHtml(t: TableData, r: number, c: number, html: string): TableData {
  return { ...t, rows: t.rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? { ...cell, html } : cell)) : row)) };
}

/** Insert an empty row so that it becomes row `at` (0 … rows). Spans crossing the gap grow. */
export function insertRow(t: TableData, at: number): TableData {
  if (t.rows.length >= MAX_ROWS) return t;
  const rows = cloneGrid(t);
  const cols = columnCount(t);
  const grown = new Set<string>();
  const row: TableCell[] = [];
  for (let c = 0; c < cols; c++) {
    if (at > 0 && at < rows.length) {
      const [ar, ac] = anchorOf({ rows }, at, c);
      if (ar < at) {
        row.push(covered());
        if (!grown.has(`${ar}:${ac}`)) {
          grown.add(`${ar}:${ac}`);
          rows[ar][ac].rowspan = span(rows[ar][ac].rowspan) + 1;
        }
        continue;
      }
    }
    row.push(blank());
  }
  rows.splice(at, 0, row);
  return { ...t, rows };
}

/** Insert an empty column so that it becomes column `at` (0 … columns). Spans crossing the gap grow. */
export function insertColumn(t: TableData, at: number): TableData {
  const cols = columnCount(t);
  if (cols >= MAX_COLS) return t;
  const rows = cloneGrid(t);
  const grown = new Set<string>();
  for (let r = 0; r < rows.length; r++) {
    let cell = blank();
    if (at > 0 && at < cols) {
      const [ar, ac] = anchorOf({ rows }, r, at);
      if (ac < at) {
        cell = covered();
        if (!grown.has(`${ar}:${ac}`)) {
          grown.add(`${ar}:${ac}`);
          rows[ar][ac].colspan = span(rows[ar][ac].colspan) + 1;
        }
      }
    }
    rows[r].splice(at, 0, cell);
  }
  const fr = columnFractions(t);
  const colWidths = t.colWidths ? [...fr.slice(0, at), 1 / Math.max(1, cols), ...fr.slice(at)] : undefined;
  return { ...t, rows, colWidths };
}

/** Remove row `r` (a table keeps at least one row). Spans through it shrink; a span starting on it moves down. */
export function deleteRow(t: TableData, r: number): TableData {
  if (t.rows.length <= 1) return t;
  const rows = cloneGrid(t);
  const cols = columnCount(t);
  const shrunk = new Set<string>();
  for (let c = 0; c < cols; c++) {
    const cell = rows[r][c];
    if (!cell.covered) {
      const rs = span(cell.rowspan);
      if (rs > 1) rows[r + 1][c] = { ...cell, rowspan: rs - 1 }; // keep the text in the row below
      continue;
    }
    const [ar, ac] = anchorOf({ rows: t.rows }, r, c);
    if (ar < r && !shrunk.has(`${ar}:${ac}`)) {
      shrunk.add(`${ar}:${ac}`);
      rows[ar][ac].rowspan = span(rows[ar][ac].rowspan) - 1;
    }
  }
  rows.splice(r, 1);
  return { ...t, rows };
}

/** Remove column `c` (a table keeps at least one column). */
export function deleteColumn(t: TableData, c: number): TableData {
  const cols = columnCount(t);
  if (cols <= 1) return t;
  const rows = cloneGrid(t);
  const shrunk = new Set<string>();
  for (let r = 0; r < rows.length; r++) {
    const cell = rows[r][c];
    if (!cell.covered) {
      const cs = span(cell.colspan);
      if (cs > 1) rows[r][c + 1] = { ...cell, colspan: cs - 1 };
      continue;
    }
    const [ar, ac] = anchorOf({ rows: t.rows }, r, c);
    if (ac < c && !shrunk.has(`${ar}:${ac}`)) {
      shrunk.add(`${ar}:${ac}`);
      rows[ar][ac].colspan = span(rows[ar][ac].colspan) - 1;
    }
  }
  for (const row of rows) row.splice(c, 1);
  const colWidths = t.colWidths ? columnFractions(t).filter((_, i) => i !== c) : undefined;
  return { ...t, rows, colWidths };
}

export const hasHeaderRow = (t: TableData) => !!t.rows[0]?.some((cell) => !cell.covered && cell.header);

/** Turn the first row's header style on or off. */
export function toggleHeaderRow(t: TableData): TableData {
  const on = !hasHeaderRow(t);
  return { ...t, rows: t.rows.map((row, r) => (r === 0 ? row.map((cell) => (cell.covered ? cell : { ...cell, header: on || undefined })) : row)) };
}

/** Lines on or off (off: for laying things out side by side, like two signatures). */
export function toggleBorders(t: TableData): TableData {
  const next = { ...t };
  if (t.borderless) delete next.borderless;
  else next.borderless = true;
  return next;
}

/** Every cell's html, row by row (for word counts and search). */
export const cellHtmls = (t: TableData | undefined) => (t ? t.rows.flatMap((row) => row.filter((c) => !c.covered).map((c) => c.html)) : []);
