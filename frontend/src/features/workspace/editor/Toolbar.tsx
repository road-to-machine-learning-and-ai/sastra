import { useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  Languages,
  Minus,
  Plus,
  Redo2,
  Sparkles,
  Underline,
  Undo2,
  Loader2,
  Baseline,
} from "lucide-react";
import { cn } from "../../../lib/utils";
import type { BlockStyle, BlockType, WorkspaceBlock } from "../types";
import { BLOCK_TYPES, FONT_OPTIONS, HIGHLIGHTS, TYPE_DEFAULTS } from "./blocks";
import type { TranslationSchema } from "../../../i18n/translations";

type T = TranslationSchema["files"];
export type InlineCommand = "bold" | "italic" | "underline" | "foreColor" | "hiliteColor";

export interface ToolbarProps {
  t: T;
  block: WorkspaceBlock | null;
  canUndo: boolean;
  canRedo: boolean;
  busy: "rewrite" | "translate" | null;
  onUndo: () => void;
  onRedo: () => void;
  onType: (type: BlockType) => void;
  onStyle: (patch: Partial<BlockStyle>) => void;
  onInline: (cmd: InlineCommand, value?: string) => void;
  onRewrite: () => void;
  onTranslate: (target: "km" | "en" | "fr" | "zh") => void;
}

export const typeLabel = (t: T, type: BlockType) =>
  ({ title: t.typeTitle, heading: t.typeHeading, body: t.typeBody, caption: t.typeCaption, list_item: t.typeList })[type];

/** Buttons keep the text selection: they act on mouse down without taking focus. */
function ToolButton({ label, active, disabled, onClick, children, className }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-lg px-1.5 text-stone-300 transition-colors hover:bg-raised hover:text-stone-100 disabled:pointer-events-none disabled:opacity-35 cursor-pointer",
        active && "bg-gold/15 text-gold",
        className,
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1 h-6 w-px shrink-0 bg-line" aria-hidden="true" />;

export function Toolbar(p: ToolbarProps) {
  const { t, block } = p;
  const style = block ? { ...TYPE_DEFAULTS[block.type], ...block.style } : null;
  const none = !block;
  const [translateOpen, setTranslateOpen] = useState(false);

  return (
    <div className="flex h-12 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line bg-panel px-2 scrollbar-none" role="toolbar" aria-label={t.design}>
      <ToolButton label={t.undo} disabled={!p.canUndo} onClick={p.onUndo}><Undo2 className="h-4 w-4" /></ToolButton>
      <ToolButton label={t.redo} disabled={!p.canRedo} onClick={p.onRedo}><Redo2 className="h-4 w-4" /></ToolButton>
      <Sep />

      <div className="flex shrink-0 items-center gap-0.5" role="radiogroup" aria-label={t.type}>
        {BLOCK_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={block?.type === type}
            disabled={none}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => p.onType(type)}
            className={cn(
              "h-8 shrink-0 rounded-lg px-2.5 text-[13px] font-medium text-stone-300 transition-colors hover:bg-raised disabled:opacity-35 cursor-pointer",
              block?.type === type && "bg-gold/15 text-gold ring-1 ring-inset ring-gold/40",
            )}
          >
            {typeLabel(t, type)}
          </button>
        ))}
      </div>
      <Sep />

      <select
        aria-label={t.font}
        disabled={none}
        value={style?.fontFamily || ""}
        onChange={(e) => p.onStyle({ fontFamily: e.target.value || undefined })}
        className="h-8 w-36 shrink-0 rounded-lg border border-line bg-surface px-2 text-[13px] text-stone-200 disabled:opacity-35"
      >
        <option value="">{FONT_OPTIONS[0].label}</option>
        {FONT_OPTIONS.slice(1).map((f) => (
          <option key={f.label} value={f.css}>{f.label}</option>
        ))}
      </select>
      <div className="ml-1 flex shrink-0 items-center rounded-lg border border-line bg-surface">
        <ToolButton label={t.size} disabled={none} onClick={() => style && p.onStyle({ fontSize: Math.max(8, (style.fontSize ?? 15) - 1) })}><Minus className="h-3.5 w-3.5" /></ToolButton>
        <span className="w-7 text-center text-[13px] tabular-nums text-stone-200">{style?.fontSize ?? "–"}</span>
        <ToolButton label={t.size} disabled={none} onClick={() => style && p.onStyle({ fontSize: Math.min(96, (style.fontSize ?? 15) + 1) })}><Plus className="h-3.5 w-3.5" /></ToolButton>
      </div>
      <Sep />

      <ToolButton label={t.bold} disabled={none} active={(style?.fontWeight ?? 400) >= 600} onClick={() => p.onInline("bold")}><Bold className="h-4 w-4" /></ToolButton>
      <ToolButton label={t.italic} disabled={none} active={!!style?.italic} onClick={() => p.onInline("italic")}><Italic className="h-4 w-4" /></ToolButton>
      <ToolButton label={t.underline} disabled={none} active={!!style?.underline} onClick={() => p.onInline("underline")}><Underline className="h-4 w-4" /></ToolButton>
      <label className={cn("relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-300 hover:bg-raised cursor-pointer", none && "pointer-events-none opacity-35")} title={t.textColor} onMouseDown={(e) => e.preventDefault()}>
        <Baseline className="h-4 w-4" style={{ color: style?.color || undefined }} />
        <input
          type="color"
          aria-label={t.textColor}
          disabled={none}
          value={style?.color || "#262624"}
          onChange={(e) => p.onInline("foreColor", e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <ToolButton label={t.highlight} disabled={none} active={!!style?.highlight} onClick={() => p.onInline("hiliteColor", style?.highlight ? "" : HIGHLIGHTS[0])}>
        <Highlighter className="h-4 w-4" />
      </ToolButton>
      <Sep />

      {([
        ["left", AlignLeft, t.alignLeft],
        ["center", AlignCenter, t.alignCenter],
        ["right", AlignRight, t.alignRight],
        ["justify", AlignJustify, t.alignJustify],
      ] as const).map(([align, Icon, label]) => (
        <ToolButton key={align} label={label} disabled={none} active={(style?.align ?? "left") === align && !none} onClick={() => p.onStyle({ align })}>
          <Icon className="h-4 w-4" />
        </ToolButton>
      ))}

      <span className="min-w-4 flex-1" />

      <div className="relative shrink-0">
        <ToolButton label={t.translate} disabled={none || !!p.busy} onClick={() => setTranslateOpen((o) => !o)} className="px-2.5 text-[13px] font-medium">
          {p.busy === "translate" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
          <span>{p.busy === "translate" ? t.translating : t.translate}</span>
        </ToolButton>
        {translateOpen && (
          <div className="fixed z-50 mt-1 w-44 rounded-xl border border-line-strong bg-surface p-1 shadow-2xl" role="menu" aria-label={t.translateTo}>
            {([["km", "ភាសាខ្មែរ"], ["en", "English"], ["fr", "Français"], ["zh", "中文"]] as const).map(([code, name]) => (
              <button
                key={code}
                type="button"
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setTranslateOpen(false);
                  p.onTranslate(code);
                }}
                className="block w-full rounded-lg px-3 py-2 text-left font-khmer text-[13px] text-stone-200 hover:bg-raised cursor-pointer"
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <ToolButton label={t.rewrite} disabled={none || !!p.busy} onClick={p.onRewrite} className="px-2.5 text-[13px] font-medium text-gold">
        {p.busy === "rewrite" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        <span>{p.busy === "rewrite" ? t.rewriting : t.rewrite}</span>
      </ToolButton>
    </div>
  );
}
