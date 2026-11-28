import { useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Ban,
  FlipVertical2,
  Heading,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import { cn, formatConversationDate } from "../../../lib/utils";
import { fmt } from "../../../lib/route";
import type { TranslationSchema } from "../../../i18n/translations";
import type { BlockStyle, BlockType, Paper, Script, Shape, WorkspaceBlock, WorkspaceFile } from "../types";
import { BLOCK_TYPES, FONT_OPTIONS, HIGHLIGHTS, TYPE_DEFAULTS } from "./blocks";
import { columnCount, hasHeaderRow } from "./table";

export type TableOp = "rowAbove" | "rowBelow" | "colLeft" | "colRight" | "deleteRow" | "deleteColumn" | "headerRow";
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
  onScript: (script: Script) => void;
  onAddBlock: () => void;
  onDeleteBlock: () => void;
  onTableOp: (op: TableOp) => void;
  onShape: (patch: Partial<Shape>) => void;
  onDeleteShape: () => void;
  onPaper: (patch: Partial<Paper>) => void;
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
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("deleteRow")} disabled={rows <= 1} className={cn(ACTION, "border-rose-500/40 text-rose-300 hover:text-rose-200")}>
          <Minus className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.deleteRow}</span>
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("deleteColumn")} disabled={cols <= 1} className={cn(ACTION, "border-rose-500/40 text-rose-300 hover:text-rose-200")}>
          <Minus className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.deleteColumn}</span>
        </button>
      </div>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onTableOp("headerRow")} aria-pressed={hasHeaderRow(table)} className={cn(ACTION, hasHeaderRow(table) && "border-gold/60 text-gold")}>
        <Heading className="h-4 w-4" />
        {t.headerRow}
      </button>
    </section>
  );
}

function ShapeSection({ t, shape, onShape, onDeleteShape }: { t: T; shape: Shape; onShape: (patch: Partial<Shape>) => void; onDeleteShape: () => void }) {
  return (
    <div className="space-y-4">
      <h3 className="font-heading text-sm font-semibold text-stone-800 dark:text-stone-200">
        {t.shapeSection}: {({ rect: t.shapeRect, ellipse: t.shapeEllipse, line: t.shapeLine })[shape.kind]}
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

function PageSection({ t, paper, onPaper }: { t: T; paper: Paper; onPaper: (patch: Partial<Paper>) => void }) {
  return (
    <section className="space-y-2.5 border-t border-line pt-4">
      <h3 className="font-heading text-xs font-semibold text-stone-700 dark:text-stone-300">{t.pageSettings}</h3>
      <Row label={t.paper}>
        <span className="text-[13px] text-stone-800 dark:text-stone-200">
          {paper.size} · {paper.orientation === "portrait" ? t.portrait : t.landscape}
        </span>
      </Row>
      <Row label={t.marginMm}>
        <Stepper label={t.marginMm} value={paper.margin} min={5} max={40} onChange={(n) => onPaper({ margin: n })} />
      </Row>
    </section>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
    <span className="font-khmer text-[13px] text-stone-600 dark:text-stone-400">{label}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

const FIELD = "h-8 w-full rounded-lg border border-line bg-surface px-2 text-[13px] text-stone-900 dark:text-stone-100 focus:border-gold/60 focus:outline-none";

function NumberField({ value, step, min, max, onChange, label }: { value: number; step: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <input
      type="number"
      aria-label={label}
      value={value}
      step={step}
      min={min}
      max={max}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
      }}
      className={cn(FIELD, "tabular-nums")}
    />
  );
}

/** − value + : quicker than typing for small changes. */
function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const btn = "flex h-full w-8 items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 disabled:opacity-30 cursor-pointer";
  return (
    <div className="flex h-8 items-center overflow-hidden rounded-lg border border-line bg-surface">
      <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} aria-label={`${label} −`}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-center text-[13px] tabular-nums text-stone-900 dark:text-stone-100 [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} aria-label={`${label} +`}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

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
          <ShapeSection t={t} shape={p.shape} onShape={p.onShape} onDeleteShape={p.onDeleteShape} />
        ) : !block || !style ? (
          <div className="space-y-4">
            <p className="font-khmer text-[13px] leading-relaxed text-stone-600 dark:text-stone-400">{t.selectBlock}</p>
            <button type="button" onClick={p.onAddBlock} className="inline-flex items-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-[13px] text-stone-800 dark:text-stone-200 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold cursor-pointer">
              <Plus className="h-4 w-4" />
              {t.addBlock}
            </button>
            <PageSection t={t} paper={p.paper} onPaper={p.onPaper} />
          </div>
        ) : (
          <div className="space-y-5">
            {block.type === "table" ? (
              <TableSection t={t} block={block} onTableOp={p.onTableOp} />
            ) : (
            <section className="space-y-2.5">
              <Row label={t.type}>
                <select aria-label={t.type} value={block.type} onChange={(e) => p.onType(e.target.value as BlockType)} className={FIELD}>
                  {BLOCK_TYPES.map((type) => <option key={type} value={type}>{typeLabel(t, type)}</option>)}
                </select>
              </Row>
              <Row label={t.script}>
                <div className="flex rounded-lg border border-line bg-surface p-0.5" role="radiogroup" aria-label={t.script}>
                  {([["khmer", t.scriptKhmer], ["latin", t.scriptLatin], ["mixed", t.scriptMixed]] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={block.script === id}
                      onClick={() => p.onScript(id)}
                      className={cn("flex-1 rounded-md px-1.5 py-1 font-khmer text-xs transition-colors cursor-pointer", block.script === id ? "bg-raised text-amber-700 dark:text-gold" : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </Row>
            </section>
            )}

            <section className="space-y-2.5 border-t border-line pt-4">
              <h3 className="font-heading text-xs font-semibold text-stone-700 dark:text-stone-300">{t.font}</h3>
              <select aria-label={t.font} value={style.fontFamily || ""} onChange={(e) => p.onStyle({ fontFamily: e.target.value || undefined })} className={FIELD}>
                <option value="">{FONT_OPTIONS[0].label}</option>
                {FONT_OPTIONS.slice(1).map((f) => <option key={f.label} value={f.css}>{f.label}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select aria-label={t.weight} value={style.fontWeight ?? 400} onChange={(e) => p.onStyle({ fontWeight: Number(e.target.value) })} className={FIELD}>
                  <option value={400}>{t.regular}</option>
                  <option value={600}>{t.semibold}</option>
                  <option value={700}>{t.boldWeight}</option>
                </select>
                <Stepper label={t.size} value={style.fontSize ?? 15} min={8} max={96} onChange={(n) => p.onStyle({ fontSize: n })} />
              </div>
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
                      className={cn("flex h-7 flex-1 items-center justify-center rounded-md transition-colors cursor-pointer", (style.align ?? "left") === align ? "bg-raised text-amber-700 dark:text-gold" : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100")}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </Row>
              <Row label={t.lineHeight}>
                <NumberField label={t.lineHeight} value={style.lineHeight ?? 1.65} step={0.05} min={1} max={3} onChange={(n) => p.onStyle({ lineHeight: Number(n.toFixed(2)) })} />
              </Row>
              <Row label={t.letterSpacing}>
                <NumberField label={t.letterSpacing} value={style.letterSpacing ?? 0} step={1} min={-10} max={50} onChange={(n) => p.onStyle({ letterSpacing: n })} />
              </Row>
              <Row label={t.spacingAfter}>
                <NumberField label={t.spacingAfter} value={style.spacingAfter ?? 8} step={1} min={0} max={96} onChange={(n) => p.onStyle({ spacingAfter: n })} />
              </Row>
            </section>

            <section className="space-y-2.5 border-t border-line pt-4">
              <h3 className="font-heading text-xs font-semibold text-stone-700 dark:text-stone-300">{t.colour}</h3>
              <Row label={t.textColor}>
                <div className="flex items-center gap-2">
                  <input type="color" aria-label={t.textColor} value={style.color || "#262624"} onChange={(e) => p.onStyle({ color: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-line bg-surface" />
                  <span className="font-mono text-xs uppercase text-stone-700 dark:text-stone-300">{(style.color || "#262624").replace("#", "")}</span>
                </div>
              </Row>
              <Row label={t.highlight}>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => p.onStyle({ highlight: null })} aria-label={t.none} aria-pressed={!style.highlight} className={cn("flex h-7 w-7 items-center justify-center rounded-md border text-stone-400 cursor-pointer", !style.highlight ? "border-gold" : "border-line")}>
                    <Ban className="h-3.5 w-3.5" />
                  </button>
                  {HIGHLIGHTS.map((c) => (
                    <button key={c} type="button" onClick={() => p.onStyle({ highlight: c })} aria-label={`${t.highlight} ${c}`} aria-pressed={style.highlight === c} className={cn("h-7 w-7 rounded-md border-2 cursor-pointer", style.highlight === c ? "border-gold" : "border-transparent")} style={{ backgroundColor: c }} />
                  ))}
                </div>
              </Row>
            </section>

            <section className="flex flex-wrap gap-2 border-t border-line pt-4">
              <button type="button" onClick={p.onAddBlock} className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-[13px] text-stone-800 dark:text-stone-200 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold cursor-pointer">
                <Plus className="h-4 w-4" />
                {t.addBlock}
              </button>
              <button type="button" onClick={p.onDeleteBlock} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 text-[13px] text-rose-600 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer">
                <Trash2 className="h-4 w-4" />
                {t.deleteBlock}
              </button>
            </section>
            <p className="text-xs text-stone-500">{fmt(t.wordsCount, { n: p.wordCount })}</p>
          </div>
        )}
      </div>
    </div>
  );
}
