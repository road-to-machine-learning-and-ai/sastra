import { useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Ban,
  ImageUp,
  BringToFront,
  Copy,
  FlipVertical2,
  Grid2x2,
  Heading,
  LayoutTemplate,
  Minus,
  Plus,
  SendToBack,
  Trash2,
} from "lucide-react";
import { cn, formatConversationDate } from "../../../lib/utils";
import type { TranslationSchema } from "../../../i18n/translations";
import type { BlockStyle, BlockType, DocStyleId, Paper, Shape, WorkspaceBlock, WorkspaceFile } from "../types";
import { DocStylePicker } from "../styles/DocStylePicker";
import { BLOCK_TYPES, DEFAULT_TEXT_COLOUR, FONT_OPTIONS, HIGHLIGHT_NAMES, HIGHLIGHTS, TEXT_COLOURS, TYPE_DEFAULTS } from "./blocks";
import { columnCount, hasHeaderRow } from "./table";
import type { Box } from "./boxes";
import type { LayerMove, PageAlign } from "./canvas";

export type TableOp = "rowAbove" | "rowBelow" | "colLeft" | "colRight" | "deleteRow" | "deleteColumn" | "headerRow" | "borders";
import { formatBytes, toIso, typeLabel } from "../format";

type T = TranslationSchema["files"];

interface SidePanelProps {
  t: T;
  locale: string;
  file: WorkspaceFile;
  version: number;
  wordCount: number;
  block: WorkspaceBlock | null;
  shape: Shape | null;
  paper: Paper;
  onType: (type: BlockType) => void;
  onStyle: (patch: Partial<BlockStyle>) => void;
  onAddBlock: () => void;
  onDeleteBlock: () => void;
  onTableOp: (op: TableOp) => void;
  onShape: (patch: Partial<Shape>) => void;
  onDeleteShape: () => void;
  onPaper: (patch: Partial<Paper>) => void;
  onDocStyle?: (styleId: DocStyleId) => void;
  /** Whether the pages are in free layout, and the switch into it. */
  freeLayout?: boolean;
  onFreeLayout?: () => void;
  /** The selected free-layout block or shape: where it sits on the page, and what moves it. */
  arrange?: Arrange | null;
  /** The selected picture: its name, and whether its colour can be changed. */
  picture?: { label: string; recolor: boolean } | null;
  /** Swap the selected picture for another (opens the elements panel). */
  onReplacePicture?: () => void;
}

export interface Arrange {
  box: Box;
  paperWidth: number;
  paperHeight: number;
  onBox: (box: Box) => void;
  onAlign: (how: PageAlign) => void;
  onLayer: (move: LayerMove) => void;
  onDuplicate: () => void;
}

const ACTION = "inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-2.5 py-1.5 font-khmer text-[13px] text-stone-800 dark:text-stone-200 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold disabled:opacity-40 cursor-pointer";

function TableSection({ t, block, onTableOp }: { t: T; block: WorkspaceBlock; onTableOp: (op: TableOp) => void }) {
  const table = block.table;
  if (!table) return null;
  const rows = table.rows.length;
  const cols = columnCount(table);
  const buttons: [TableOp, typeof Plus, string, boolean][] = [
    ["rowAbove", ArrowUpToLine, t.rowAbove, rows >= 100],
    ["rowBelow", ArrowDownToLine, t.rowBelow, rows >= 100],
    ["colLeft", ArrowLeftToLine, t.colLeft, cols >= 20],
    ["colRight", ArrowRightToLine, t.colRight, cols >= 20],
  ];
  return (
    <section className="space-y-2.5">
      <h3 className="font-heading text-xs font-semibold text-stone-700 dark:text-stone-300">
        {t.tableSection} · {rows} × {cols}
      </h3>
      <div className="grid grid-cols-2 gap-1.5">
        {buttons.map(([op, Icon, label, off]) => (
          <button key={op} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp(op)} disabled={off} className={ACTION}>
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("deleteRow")} disabled={rows <= 1} className={cn(ACTION, "border-rose-500/40 text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200")}>
          <Minus className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.deleteRow}</span>
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("deleteColumn")} disabled={cols <= 1} className={cn(ACTION, "border-rose-500/40 text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200")}>
          <Minus className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.deleteColumn}</span>
        </button>
      </div>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("headerRow")} aria-pressed={hasHeaderRow(table)} className={cn(ACTION, hasHeaderRow(table) && "border-gold/60 bg-gold/10 text-amber-800 dark:text-gold")}>
        <Heading className="h-4 w-4" />
        {t.headerRow}
      </button>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("borders")} aria-pressed={!table.borderless} className={cn(ACTION, "ml-2", !table.borderless && "border-gold/60 bg-gold/10 text-amber-800 dark:text-gold")}>
        <Grid2x2 className="h-4 w-4" />
        {t.tableBorders}
      </button>
    </section>
  );
}

function PictureSection({ t, shape, picture, onShape, onDeleteShape, onReplace }: {
  t: T;
  shape: Shape;
  picture: { label: string; recolor: boolean } | null;
  onShape: (patch: Partial<Shape>) => void;
  onDeleteShape: () => void;
  onReplace?: () => void;
}) {
  const opacity = Math.round((shape.opacity ?? 1) * 100);
  return (
    <div className="space-y-4">
      <h3 className="font-heading text-sm font-semibold text-stone-800 dark:text-stone-200">
        {t.pictureSection}{picture?.label ? `: ${picture.label}` : ""}
      </h3>
      {picture?.recolor && (
        <Row label={t.pictureColour}>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onShape({ fill: null })} aria-pressed={!shape.fill} title={t.originalColours} aria-label={t.originalColours} className={cn("h-7 rounded-md border px-2 font-khmer text-[11px] text-stone-700 dark:text-stone-300 cursor-pointer", !shape.fill ? "border-gold bg-gold/10" : "border-line")}>
              {t.originalColours}
            </button>
            <input type="color" aria-label={t.pictureColour} value={shape.fill ?? "#b8860b"} onChange={(e) => onShape({ fill: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
          </div>
        </Row>
      )}
      <Row label={t.opacity}>
        <div className="flex items-center gap-2">
          <input type="range" min={5} max={100} step={5} value={opacity} aria-label={t.opacity} onChange={(e) => onShape({ opacity: Number(e.target.value) >= 100 ? undefined : Number(e.target.value) / 100 })} className="w-28 accent-[#D4AF37] cursor-pointer" />
          <span className="w-9 text-right text-xs tabular-nums text-stone-600 dark:text-stone-400">{opacity}%</span>
        </div>
      </Row>
      <Row label={t.behindText}>
        <button type="button" role="switch" aria-checked={!!shape.behind} aria-label={t.behindText} onClick={() => onShape({ behind: shape.behind ? undefined : true })} className={cn("relative h-5 w-9 rounded-full transition-colors cursor-pointer", shape.behind ? "bg-gold" : "bg-stone-300 dark:bg-stone-600")}>
          <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left]", shape.behind ? "left-[18px]" : "left-0.5")} />
        </button>
      </Row>
      <Row label={t.border}>
        <Stepper label={t.border} value={shape.strokeWidth} min={0} max={20} onChange={(n) => onShape({ strokeWidth: n })} />
      </Row>
      {shape.strokeWidth > 0 && (
        <Row label={t.borderColour}>
          <input type="color" aria-label={t.borderColour} value={shape.stroke} onChange={(e) => onShape({ stroke: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
        </Row>
      )}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {onReplace && (
          <button type="button" onClick={onReplace} className={ACTION}>
            <ImageUp className="h-4 w-4" />
            {t.replacePicture}
          </button>
        )}
        <button type="button" onClick={onDeleteShape} className={cn(ACTION, "border-rose-500/40 text-rose-600 dark:text-rose-300")}>
          <Trash2 className="h-4 w-4" />
          {t.deletePicture}
        </button>
      </div>
    </div>
  );
}

function ShapeSection({ t, shape, onShape, onDeleteShape }: { t: T; shape: Shape; onShape: (patch: Partial<Shape>) => void; onDeleteShape: () => void }) {
  return (
    <div className="space-y-4">
      <h3 className="font-heading text-sm font-semibold text-stone-800 dark:text-stone-200">
        {t.shapeSection}: {({ rect: t.shapeRect, ellipse: t.shapeEllipse, line: t.shapeLine, image: t.shapeImage })[shape.kind]}
      </h3>
      <Row label={t.strokeColour}>
        <input type="color" aria-label={t.strokeColour} value={shape.stroke} onChange={(e) => onShape({ stroke: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
      </Row>
      {shape.kind !== "line" && (
        <Row label={t.fillColour}>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onShape({ fill: null })} aria-label={t.noFill} aria-pressed={!shape.fill} className={cn("flex h-7 w-7 items-center justify-center rounded-md border text-stone-400 cursor-pointer", !shape.fill ? "border-gold" : "border-line")}>
              <Ban className="h-3.5 w-3.5" />
            </button>
            <input type="color" aria-label={t.fillColour} value={shape.fill ?? "#ffffff"} onChange={(e) => onShape({ fill: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
          </div>
        </Row>
      )}
      <Row label={t.strokeWidth}>
        <Stepper label={t.strokeWidth} value={shape.strokeWidth} min={0} max={20} onChange={(n) => onShape({ strokeWidth: n })} />
      </Row>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {shape.kind === "line" && (
          <button type="button" onClick={() => onShape({ flip: !shape.flip })} className={ACTION}>
            <FlipVertical2 className="h-4 w-4" />
            {t.flipLine}
          </button>
        )}
        <button type="button" onClick={onDeleteShape} className={cn(ACTION, "border-rose-500/40 text-rose-600 dark:text-rose-300")}>
          <Trash2 className="h-4 w-4" />
          {t.deleteShape}
        </button>
      </div>
    </div>
  );
}

function PageSection({ t, locale, paper, onPaper, onDocStyle }: {
  t: T;
  locale: string;
  paper: Paper;
  onPaper: (patch: Partial<Paper>) => void;
  onDocStyle?: (styleId: DocStyleId) => void;
}) {
  return (
    <section className="space-y-3 border-t border-line pt-4">
      <h3 className="font-heading text-xs font-semibold text-stone-700 dark:text-stone-300">{t.pageSettings}</h3>
      <Row label={t.paper}>
        <span className="text-[13px] text-stone-800 dark:text-stone-200">
          {paper.size} · {paper.orientation === "portrait" ? t.portrait : t.landscape}
        </span>
      </Row>
      <Row label={t.marginMm}>
        <Stepper label={t.marginMm} value={paper.margin} min={5} max={40} onChange={(n) => onPaper({ margin: n })} />
      </Row>
      {onDocStyle && (
        <Stacked label={t.documentStyle}>
          <DocStylePicker value={paper.style} locale={locale} label={t.documentStyle} onChange={onDocStyle} />
        </Stacked>
      )}
    </section>
  );
}

/** A number with a short tag inside the field (X, Y, W, H) and its unit. */
function TagField({ tag, label, value, min, onChange }: { tag: string; label: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <label className="flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2 focus-within:border-gold/60" title={label}>
      <span className="w-3 shrink-0 text-[11px] font-semibold text-stone-500 dark:text-stone-400" aria-hidden="true">{tag}</span>
      <input
        type="number"
        aria-label={label}
        value={value}
        min={min}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== "" && !Number.isNaN(n)) onChange(Math.max(min, n));
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-right text-[13px] tabular-nums text-stone-900 dark:text-stone-100 [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="shrink-0 text-[11px] text-stone-500 dark:text-stone-400" aria-hidden="true">px</span>
    </label>
  );
}

const ICON_BUTTON = "flex h-8 flex-1 items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-raised hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer";

/** Position and size in paper pixels, lining up with the page, layer order and duplicate: like a slide. */
function ArrangeSection({ t, arrange, note }: { t: T; arrange: Arrange; note?: boolean }) {
  const { box, paperWidth: pw, paperHeight: ph } = arrange;
  const px = (n: number, of: number) => Math.round(n * of);
  const set = (i: 0 | 1 | 2 | 3, value: number) => {
    const next = [...box] as Box;
    next[i] = value / (i % 2 === 0 ? pw : ph);
    arrange.onBox(next);
  };
  const aligns: [PageAlign, typeof AlignLeft, string][] = [
    ["left", AlignHorizontalJustifyStart, t.alignPage.left],
    ["center", AlignHorizontalJustifyCenter, t.alignPage.center],
    ["right", AlignHorizontalJustifyEnd, t.alignPage.right],
    ["top", AlignVerticalJustifyStart, t.alignPage.top],
    ["middle", AlignVerticalJustifyCenter, t.alignPage.middle],
    ["bottom", AlignVerticalJustifyEnd, t.alignPage.bottom],
  ];
  return (
    <section className="space-y-3" aria-label={t.arrange}>
      <h3 className={SECTION_TITLE}>{t.arrange}</h3>
      <div className="grid grid-cols-2 gap-2">
        <TagField tag="X" label={t.posX} value={px(box[0], pw)} min={-pw} onChange={(n) => set(0, n)} />
        <TagField tag="Y" label={t.posY} value={px(box[1], ph)} min={-ph} onChange={(n) => set(1, n)} />
        <TagField tag="W" label={t.boxWidth} value={px(box[2], pw)} min={8} onChange={(n) => set(2, n)} />
        <TagField tag="H" label={t.boxHeight} value={px(box[3], ph)} min={0} onChange={(n) => set(3, n)} />
      </div>
      <Stacked label={t.alignToPage}>
        <div className="flex rounded-lg border border-line bg-surface p-0.5">
          {aligns.map(([how, Icon, label], i) => (
            <button key={how} type="button" onClick={() => arrange.onAlign(how)} aria-label={label} title={label} className={cn(ICON_BUTTON, i === 3 && "ml-0.5 border-l border-line pl-0.5")}>
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </Stacked>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => arrange.onLayer("forward")} className={ACTION} title={t.bringForward}>
          <BringToFront className="h-4 w-4" />
          {t.bringForward}
        </button>
        <button type="button" onClick={() => arrange.onLayer("backward")} className={ACTION} title={t.sendBackward}>
          <SendToBack className="h-4 w-4" />
          {t.sendBackward}
        </button>
        <button type="button" onClick={arrange.onDuplicate} className={ACTION} title={`${t.duplicate} (Ctrl+D)`}>
          <Copy className="h-4 w-4" />
          {t.duplicate}
        </button>
      </div>
      {note && <p className="font-khmer text-[12px] leading-relaxed text-stone-500 dark:text-stone-400">{t.freeLayoutWordNote}</p>}
    </section>
  );
}

/** Invites a switch to free layout, where blocks move anywhere on the page. */
function FreeLayoutTip({ t, onFreeLayout }: { t: T; onFreeLayout: () => void }) {
  return (
    <div className="rounded-xl border border-gold/30 bg-gold/[0.07] p-3">
      <p className="font-khmer text-[12.5px] leading-relaxed text-stone-700 dark:text-stone-300">{t.freeLayoutTip}</p>
      <button type="button" onClick={onFreeLayout} className={cn(ACTION, "mt-2.5 border-gold/50 bg-surface")}>
        <LayoutTemplate className="h-4 w-4" />
        {t.freeLayoutOn}
      </button>
    </div>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
    <span className="font-khmer text-[13px] text-stone-600 dark:text-stone-400">{label}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

const FIELD = "h-8 w-full rounded-lg border border-line bg-surface px-2 text-[13px] text-stone-900 dark:text-stone-100 focus:border-gold/60 focus:outline-none";

/** A label above its control, for controls that need the panel's full width. */
const Stacked = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-1.5">
    <span className="block font-khmer text-[13px] text-stone-600 dark:text-stone-400">{label}</span>
    {children}
  </div>
);

const SECTION_TITLE = "font-heading text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400";

/** − value unit + : quicker than typing for small changes, and says what the number means. */
function Stepper({ value, min, max, onChange, label, step = 1, decimals = 0, unit }: {
  value: number; min: number; max: number; onChange: (n: number) => void; label: string; step?: number; decimals?: number; unit?: string;
}) {
  const set = (n: number) => onChange(Number(Math.min(max, Math.max(min, n)).toFixed(decimals)));
  const btn = "flex h-full w-8 shrink-0 items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 disabled:opacity-30 cursor-pointer";
  return (
    <div className="flex h-8 items-center overflow-hidden rounded-lg border border-line bg-surface focus-within:border-gold/60">
      <button type="button" className={btn} disabled={value <= min} onClick={() => set(value - step)} aria-label={`${label} −`}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== "" && !Number.isNaN(n)) set(n);
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-right text-[13px] tabular-nums text-stone-900 dark:text-stone-100 [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="w-7 shrink-0 pl-1 text-left text-[11px] text-stone-500 dark:text-stone-400" aria-hidden="true">{unit}</span>
      <button type="button" className={btn} disabled={value >= max} onClick={() => set(value + step)} aria-label={`${label} +`}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** A round colour choice; the chosen one is ringed in gold. */
function Swatch({ colour, label, selected, onClick }: { colour: string; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={selected}
      className={cn(
        "h-7 w-7 shrink-0 rounded-full border border-black/10 transition-shadow cursor-pointer dark:border-white/20",
        selected && "ring-2 ring-gold ring-offset-2 ring-offset-panel",
      )}
      style={{ backgroundColor: colour }}
    />
  );
}

const RAINBOW = "conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)";

/** Right-hand panel: style the selected block (Design) or see the file's details (Info). */
export function SidePanel(p: SidePanelProps) {
  const { t, block } = p;
  const [tab, setTab] = useState<"design" | "info">("design");
  const style = block ? { ...TYPE_DEFAULTS[block.type], ...block.style } : null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-line p-2" role="tablist">
        {(["design", "info"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "flex-1 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer",
              tab === id ? "bg-gold/15 text-amber-800 dark:text-gold" : "text-stone-600 dark:text-stone-400 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
            )}
          >
            {id === "design" ? t.design : t.info}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-4">
        {tab === "info" ? (
          <dl className="space-y-2.5 text-[13px]">
            {[
              [t.infoName, p.file.name],
              [t.infoType, p.file.mime_type === "application/pdf" ? "PDF" : p.file.mime_type.replace("image/", "").toUpperCase()],
              [t.infoSize, formatBytes(p.file.size_bytes)],
              [t.infoPages, String(p.file.page_count ?? "–")],
              [t.infoWords, String(p.wordCount)],
              [t.infoVersion, `v${p.version}`],
              [t.infoCreated, formatConversationDate(toIso(p.file.created_at), p.locale)],
              [t.infoUpdated, formatConversationDate(toIso(p.file.updated_at), p.locale)],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-2">
                <dt className="font-khmer text-stone-500 dark:text-stone-400">{k}</dt>
                <dd className="break-words text-stone-900 dark:text-stone-100">{v}</dd>
              </div>
            ))}
          </dl>
        ) : p.shape ? (
          <div className="space-y-5">
            {p.arrange && <ArrangeSection t={t} arrange={p.arrange} />}
            <div className={cn(p.arrange && "border-t border-line pt-4")}>
              {p.shape.kind === "image" ? (
                <PictureSection t={t} shape={p.shape} picture={p.picture ?? null} onShape={p.onShape} onDeleteShape={p.onDeleteShape} onReplace={p.onReplacePicture} />
              ) : (
                <ShapeSection t={t} shape={p.shape} onShape={p.onShape} onDeleteShape={p.onDeleteShape} />
              )}
            </div>
          </div>
        ) : !block || !style ? (
          <div className="space-y-4">
            <p className="font-khmer text-[13px] leading-relaxed text-stone-600 dark:text-stone-400">{p.freeLayout ? t.freeHint : t.selectBlock}</p>
            <button type="button" onClick={p.onAddBlock} className="inline-flex items-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-[13px] text-stone-800 dark:text-stone-200 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold cursor-pointer">
              <Plus className="h-4 w-4" />
              {t.addBlock}
            </button>
            {!p.freeLayout && p.onFreeLayout && <FreeLayoutTip t={t} onFreeLayout={p.onFreeLayout} />}
            <PageSection t={t} locale={p.locale} paper={p.paper} onPaper={p.onPaper} onDocStyle={p.onDocStyle} />
          </div>
        ) : (
          <div className="space-y-5">
            {p.arrange && block.frame && (
              <div className="border-b border-line pb-5">
                <ArrangeSection t={t} arrange={p.arrange} note />
              </div>
            )}
            {block.type === "table" ? (
              <TableSection t={t} block={block} onTableOp={p.onTableOp} />
            ) : (
            <section className="space-y-2.5">
              <Row label={t.type}>
                <select aria-label={t.type} value={block.type} onChange={(e) => p.onType(e.target.value as BlockType)} className={FIELD}>
                  {BLOCK_TYPES.map((type) => <option key={type} value={type}>{typeLabel(t, type)}</option>)}
                </select>
              </Row>
            </section>
            )}

            <section className="space-y-3 border-t border-line pt-4">
              <h3 className={SECTION_TITLE}>{t.textSection}</h3>
              <Row label={t.font}>
                <select aria-label={t.font} value={style.fontFamily || ""} onChange={(e) => p.onStyle({ fontFamily: e.target.value || undefined })} className={FIELD}>
                  <option value="">{FONT_OPTIONS[0].label}</option>
                  {FONT_OPTIONS.slice(1).map((f) => <option key={f.label} value={f.css}>{f.label}</option>)}
                </select>
              </Row>
              <Row label={t.weight}>
                <select aria-label={t.weight} value={style.fontWeight ?? 400} onChange={(e) => p.onStyle({ fontWeight: Number(e.target.value) })} className={FIELD}>
                  <option value={400}>{t.regular}</option>
                  <option value={600}>{t.semibold}</option>
                  <option value={700}>{t.boldWeight}</option>
                </select>
              </Row>
              <Row label={t.size}>
                <Stepper label={t.size} value={style.fontSize ?? 15} min={8} max={96} unit="px" onChange={(n) => p.onStyle({ fontSize: n })} />
              </Row>
              <TextColour t={t} colour={style.color} onPick={(color) => p.onStyle({ color })} />
              <Stacked label={t.highlight}>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => p.onStyle({ highlight: null })}
                    aria-label={`${t.highlight}: ${t.none}`}
                    title={t.none}
                    aria-pressed={!style.highlight}
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-stone-500 cursor-pointer dark:text-stone-400",
                      !style.highlight && "ring-2 ring-gold ring-offset-2 ring-offset-panel",
                    )}
                  >
                    <Ban className="h-3.5 w-3.5" />
                  </button>
                  {HIGHLIGHTS.map((c, i) => (
                    <Swatch
                      key={c}
                      colour={c}
                      label={`${t.highlight}: ${t.colourNames[HIGHLIGHT_NAMES[i]]}`}
                      selected={style.highlight === c}
                      onClick={() => p.onStyle({ highlight: c })}
                    />
                  ))}
                </div>
              </Stacked>
            </section>

            <section className="space-y-3 border-t border-line pt-4">
              <h3 className={SECTION_TITLE}>{t.paragraphSection}</h3>
              <Row label={t.align}>
                <div className="flex rounded-lg border border-line bg-surface p-0.5" role="radiogroup" aria-label={t.align}>
                  {([
                    ["left", AlignLeft, t.alignLeft],
                    ["center", AlignCenter, t.alignCenter],
                    ["right", AlignRight, t.alignRight],
                    ["justify", AlignJustify, t.alignJustify],
                  ] as const).map(([align, Icon, label]) => (
                    <button
                      key={align}
                      type="button"
                      role="radio"
                      aria-checked={(style.align ?? "left") === align}
                      aria-label={label}
                      title={label}
                      onClick={() => p.onStyle({ align })}
                      className={cn(
                        "flex h-7 flex-1 items-center justify-center rounded-md transition-colors cursor-pointer",
                        (style.align ?? "left") === align ? "bg-gold/15 text-amber-700 dark:text-gold" : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </Row>
              <Row label={t.lineHeight}>
                <Stepper label={t.lineHeight} value={style.lineHeight ?? 1.65} min={1} max={3} step={0.05} decimals={2} unit="×" onChange={(n) => p.onStyle({ lineHeight: n })} />
              </Row>
              <Row label={t.letterSpacing}>
                <Stepper label={t.letterSpacing} value={style.letterSpacing ?? 0} min={-10} max={50} step={0.5} decimals={1} unit="px" onChange={(n) => p.onStyle({ letterSpacing: n })} />
              </Row>
              <Row label={t.spacingAfter}>
                <Stepper label={t.spacingAfter} value={style.spacingAfter ?? 8} min={0} max={96} step={2} unit="px" onChange={(n) => p.onStyle({ spacingAfter: n })} />
              </Row>
            </section>
            {!block.frame && !p.freeLayout && p.onFreeLayout && <FreeLayoutTip t={t} onFreeLayout={p.onFreeLayout} />}
            {p.onDocStyle && (
              <section className="space-y-2.5 border-t border-line pt-4">
                <h3 className={SECTION_TITLE}>{t.documentStyle}</h3>
                <DocStylePicker value={p.paper.style} locale={p.locale} label={t.documentStyle} onChange={p.onDocStyle} />
              </section>
            )}
          </div>
        )}
      </div>

      {tab === "design" && block && !p.shape && (
        <div className="flex items-center gap-2 border-t border-line bg-panel px-4 py-3">
          <button type="button" onClick={p.onAddBlock} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong px-3 py-2 font-khmer text-[13px] text-stone-800 hover:border-gold/60 hover:text-amber-700 dark:text-stone-200 dark:hover:text-gold cursor-pointer">
            <Plus className="h-4 w-4" />
            {t.addBlock}
          </button>
          <button type="button" onClick={p.onDeleteBlock} title={t.deleteBlock} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-khmer text-[13px] text-rose-600 hover:bg-rose-500/10 dark:text-rose-300 cursor-pointer">
            <Trash2 className="h-4 w-4" />
            {t.deleteBlock}
          </button>
        </div>
      )}
    </div>
  );
}

/** Quick text colours, plus any other colour from the system picker. */
function TextColour({ t, colour, onPick }: { t: T; colour?: string; onPick: (colour: string) => void }) {
  const current = (colour || DEFAULT_TEXT_COLOUR).toUpperCase();
  const preset = TEXT_COLOURS.some(([, hex]) => hex === current);
  return (
    <Stacked label={t.textColor}>
      <div className="flex flex-wrap items-center gap-2">
        {TEXT_COLOURS.map(([name, hex]) => (
          <Swatch key={name} colour={hex} label={`${t.textColor}: ${t.colourNames[name]}`} selected={current === hex} onClick={() => onPick(hex)} />
        ))}
        <label
          title={t.customColour}
          className={cn(
            "relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-full border border-black/10 dark:border-white/20",
            !preset && "ring-2 ring-gold ring-offset-2 ring-offset-panel",
          )}
          style={{ background: preset ? RAINBOW : current }}
        >
          <input
            type="color"
            aria-label={t.customColour}
            value={current.toLowerCase()}
            onChange={(e) => onPick(e.target.value.toUpperCase())}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </Stacked>
  );
}
