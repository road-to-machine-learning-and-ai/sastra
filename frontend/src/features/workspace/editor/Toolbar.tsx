import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  BoxSelect,
  ChevronDown,
  Circle,
  Highlighter,
  ImagePlus,
  Italic,
  Languages,
  LayoutGrid,
  LayoutTemplate,
  List,
  Loader2,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  Shapes,
  Slash,
  Sparkles,
  Square,
  Table,
  Type,
  Underline,
  Undo2,
} from "lucide-react";
import { cn } from "../../../lib/utils";
import type { BlockStyle, BlockType, WorkspaceBlock } from "../types";
import { BLOCK_TYPES, FONT_OPTIONS, HIGHLIGHTS, TYPE_DEFAULTS } from "./blocks";
import { typeLabel } from "../format";
import type { TranslationSchema } from "../../../i18n/translations";
import type { ToolMode } from "./OriginalPane";

type T = TranslationSchema["files"];
export type InlineCommand = "bold" | "italic" | "underline" | "foreColor" | "hiliteColor";
export type InsertKind = "text" | "table" | "rect" | "ellipse" | "line" | "picture";

export interface ToolbarProps {
  t: T;
  block: WorkspaceBlock | null;
  mode: ToolMode;
  canUndo: boolean;
  canRedo: boolean;
  busy: "rewrite" | "translate" | null;
  onMode: (mode: ToolMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onType: (type: BlockType) => void;
  onStyle: (patch: Partial<BlockStyle>) => void;
  onInline: (cmd: InlineCommand, value?: string) => void;
  onRewrite: () => void;
  onTranslate: (target: "km" | "en" | "fr" | "zh") => void;
  onInsert: (kind: InsertKind) => void;
  /** Free layout: blocks are placed anywhere on the page, like a slide. */
  freeLayout?: boolean;
  onFreeLayout?: () => void;
  /** Region and Text work on the original scan: hidden for a document written here. */
  scanTools?: boolean;
  /** Opens the templates (ready-made documents). */
  onTemplates?: () => void;
  /** Opens the elements panel (ornaments, frames, icons, the owner's logos). */
  onElements?: () => void;
  elementsOpen?: boolean;
}

/** Buttons keep the text selection: they act on mouse down without taking focus. */
function ToolButton({ label, active, disabled, onClick, children, className, tour }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; className?: string; tour?: string }) {
  return (
    <button
      type="button"
      data-tour={tour}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-stone-700 dark:text-stone-200 transition-colors hover:bg-raised hover:text-stone-950 dark:hover:text-stone-50 disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
        active && "bg-gold/15 text-amber-800 dark:text-gold hover:bg-gold/20 hover:text-amber-800 dark:hover:text-gold",
        className,
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1.5 h-6 w-px shrink-0 bg-line" aria-hidden="true" />;
const SELECT = "h-8 shrink-0 rounded-lg border border-line bg-surface px-2 text-[13px] text-stone-800 dark:text-stone-200 hover:border-line-strong focus:border-gold/60 focus:outline-none disabled:opacity-45 cursor-pointer";

export function Toolbar(p: ToolbarProps) {
  const { t, block } = p;
  const style = block ? { ...TYPE_DEFAULTS[block.type], ...block.style } : null;
  const none = !block;
  const isTable = block?.type === "table";
  const [translateOpen, setTranslateOpen] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const insertRef = useRef<HTMLDivElement>(null);
  const translateRef = useRef<HTMLDivElement>(null);

  // Menus close on a click elsewhere or Escape.
  useEffect(() => {
    if (!insertOpen && !translateOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!insertRef.current?.contains(target)) setInsertOpen(false);
      if (!translateRef.current?.contains(target)) setTranslateOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setInsertOpen(false);
      setTranslateOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [insertOpen, translateOpen]);
  const inserts: [InsertKind, typeof Type, string][] = [
    ["text", Type, t.insertText],
    ["table", Table, t.insertTable],
    ["rect", Square, t.insertRect],
    ["ellipse", Circle, t.insertEllipse],
    ["line", Slash, t.insertLine],
    ["picture", ImagePlus, t.insertPicture],
  ];

  const modes: [ToolMode, typeof Type, string, string][] = [
    ["select", MousePointer2, t.toolSelect, "V"],
    ["region", BoxSelect, t.toolRegion, "R"],
    ["text", Type, t.toolText, "T"],
  ];
  const scanTools = p.scanTools !== false;

  return (
    <div className="flex h-12 shrink-0 items-center overflow-x-auto border-b border-line bg-panel px-2 scrollbar-none" role="toolbar" aria-label={t.design}>
      {/* Tools (Region and Text need a scan) */}
      {scanTools && <>
      <div data-tour="tools" className="flex shrink-0 items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5" role="radiogroup" aria-label={`${t.toolSelect} / ${t.toolRegion} / ${t.toolText}`}>
        {modes.map(([id, Icon, label, key]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={p.mode === id}
            title={`${label} (${key})`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => p.onMode(id)}
            className={cn(
              "flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 font-khmer text-[13px] transition-colors cursor-pointer",
              p.mode === id ? "bg-gold text-black" : "text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-stone-950 dark:hover:text-stone-100",
            )}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden xl:inline">{label}</span>
          </button>
        ))}
      </div>
      <Sep />
      </>}

      <div ref={insertRef} data-tour="insert" className="relative shrink-0">
        <ToolButton label={t.insert} active={insertOpen} onClick={() => setInsertOpen((o) => !o)} className="px-2 text-[13px] font-medium">
          <Plus className="h-4 w-4" />
          <span className="hidden font-khmer lg:inline">{t.insert}</span>
          <ChevronDown className="h-3 w-3" />
        </ToolButton>
        {insertOpen && (
          <div className="fixed z-50 mt-1 w-48 rounded-xl border border-line-strong bg-surface p-1 shadow-2xl" role="menu" aria-label={t.insert}>
            {inserts.map(([kind, Icon, label]) => (
              <button
                key={kind}
                type="button"
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setInsertOpen(false);
                  p.onInsert(kind);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-khmer text-[13px] text-stone-800 dark:text-stone-200 hover:bg-raised cursor-pointer"
              >
                <Icon className="h-4 w-4 text-stone-500 dark:text-stone-400" />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {p.onTemplates && (
        <ToolButton tour="templates" label={t.templates} onClick={p.onTemplates} className="ml-1 px-2 text-[13px] font-medium">
          <LayoutGrid className="h-4 w-4" />
          <span className="hidden font-khmer lg:inline">{t.templates}</span>
        </ToolButton>
      )}
      {p.onElements && (
        <ToolButton tour="elements" label={t.elements} active={!!p.elementsOpen} onClick={p.onElements} className="ml-1 px-2 text-[13px] font-medium">
          <Shapes className="h-4 w-4" />
          <span className="hidden font-khmer lg:inline">{t.elements}</span>
        </ToolButton>
      )}
      {p.onFreeLayout && (
        <ToolButton
          tour="free-layout"
          label={p.freeLayout ? t.freeLayoutOff : t.freeLayoutOn}
          active={!!p.freeLayout}
          onClick={p.onFreeLayout}
          className={cn("ml-1 px-2 text-[13px] font-medium", p.freeLayout && "bg-gold/15 text-amber-800 ring-1 ring-inset ring-gold/40 hover:bg-gold/25 dark:text-gold")}
        >
          <LayoutTemplate className="h-4 w-4" />
          <span className="hidden font-khmer lg:inline">{t.freeLayout}</span>
        </ToolButton>
      )}
      <Sep />

      <ToolButton tour="undo" label={t.undo} disabled={!p.canUndo} onClick={p.onUndo}><Undo2 className="h-4 w-4" /></ToolButton>
      <ToolButton tour="undo" label={t.redo} disabled={!p.canRedo} onClick={p.onRedo}><Redo2 className="h-4 w-4" /></ToolButton>
      <Sep />

      <select data-tour="format" aria-label={t.type} disabled={none || isTable} value={isTable ? "body" : (block?.type ?? "body")} onChange={(e) => p.onType(e.target.value as BlockType)} className={cn(SELECT, "w-28 font-khmer")}>
        {BLOCK_TYPES.map((type) => <option key={type} value={type}>{typeLabel(t, type)}</option>)}
      </select>
      <select
        aria-label={t.font}
        disabled={none}
        value={style?.fontFamily || ""}
        onChange={(e) => p.onStyle({ fontFamily: e.target.value || undefined })}
        className={cn(SELECT, "ml-1.5 w-36")}
      >
        <option value="">{FONT_OPTIONS[0].label}</option>
        {FONT_OPTIONS.slice(1).map((f) => (
          <option key={f.label} value={f.css}>{f.label}</option>
        ))}
      </select>
      <div className={cn("ml-1.5 flex h-8 shrink-0 items-center rounded-lg border border-line bg-surface", none && "opacity-35")}>
        <ToolButton label={`${t.size} −`} disabled={none} onClick={() => style && p.onStyle({ fontSize: Math.max(8, (style.fontSize ?? 15) - 1) })} className="h-7 min-w-7"><Minus className="h-3.5 w-3.5" /></ToolButton>
        <span className="w-7 text-center text-[13px] tabular-nums text-stone-800 dark:text-stone-200" aria-live="polite">{style?.fontSize ?? "–"}</span>
        <ToolButton label={`${t.size} +`} disabled={none} onClick={() => style && p.onStyle({ fontSize: Math.min(96, (style.fontSize ?? 15) + 1) })} className="h-7 min-w-7"><Plus className="h-3.5 w-3.5" /></ToolButton>
      </div>
      <Sep />

      <ToolButton label={t.bold} disabled={none} active={(style?.fontWeight ?? 400) >= 600} onClick={() => p.onInline("bold")}><Bold className="h-4 w-4" /></ToolButton>
      <ToolButton label={t.italic} disabled={none} active={!!style?.italic} onClick={() => p.onInline("italic")}><Italic className="h-4 w-4" /></ToolButton>
      <ToolButton label={t.underline} disabled={none} active={!!style?.underline} onClick={() => p.onInline("underline")}><Underline className="h-4 w-4" /></ToolButton>
      <label className={cn("relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-700 dark:text-stone-300 hover:bg-raised cursor-pointer", none && "pointer-events-none opacity-35")} title={t.textColor} onMouseDown={(e) => e.preventDefault()}>
        <Baseline className="h-4 w-4" />
        <span className="absolute bottom-1 left-2 right-2 h-0.5 rounded-full" style={{ backgroundColor: style?.color || "#262624" }} aria-hidden="true" />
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
        <ToolButton key={align} label={label} disabled={none} active={!none && (style?.align ?? "left") === align} onClick={() => p.onStyle({ align })}>
          <Icon className="h-4 w-4" />
        </ToolButton>
      ))}
      <ToolButton tour="format" label={t.bulletList} disabled={none || isTable} active={block?.type === "list_item"} onClick={() => block && p.onType(block.type === "list_item" ? "body" : "list_item")}>
        <List className="h-4 w-4" />
      </ToolButton>

      <span className="min-w-4 flex-1" />

      <div ref={translateRef} data-tour="ai" className="relative shrink-0">
        <ToolButton label={isTable ? t.tableNoAi : t.translate} disabled={none || isTable || !!p.busy} onClick={() => setTranslateOpen((o) => !o)} className="px-2.5 text-[13px] font-medium">
          {p.busy === "translate" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
          <span className="hidden lg:inline">{p.busy === "translate" ? t.translating : t.translate}</span>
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
                className="block w-full rounded-lg px-3 py-2 text-left font-khmer text-[13px] text-stone-800 dark:text-stone-200 hover:bg-raised cursor-pointer"
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <ToolButton tour="ai" label={isTable ? t.tableNoAi : t.rewrite} disabled={none || isTable || !!p.busy} onClick={p.onRewrite} className="px-2.5 text-[13px] font-medium text-amber-700 dark:text-gold">
        {p.busy === "rewrite" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        <span className="hidden lg:inline">{p.busy === "rewrite" ? t.rewriting : t.rewrite}</span>
      </ToolButton>
    </div>
  );
}
