import { Check } from "lucide-react";
import { cn } from "../../../lib/utils";
import type { DocStyleId } from "../types";
import { DOC_STYLES, type DocStyle } from "./docStyles";

function StyleSwatch({ style, active, locale, compact, onSelect }: {
  style: DocStyle;
  active: boolean;
  locale: string;
  compact?: boolean;
  onSelect: () => void;
}) {
  const lang = locale === "km" ? "km" : "en";
  const label = style.name[lang];
  const hasBorder = style.frame !== "none" && style.frame !== "modern-bar" && style.frame !== "editorial-rule";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      title={`${style.name[lang]} — ${style.desc[lang]}`}
      className={cn(
        "group relative flex shrink-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-all cursor-pointer",
        compact ? "w-auto" : "w-full",
        active
          ? "border-gold bg-gold/15 ring-1 ring-gold/50 shadow-sm"
          : "border-line bg-surface hover:border-gold/50 hover:bg-raised/60",
      )}
    >
      {/* Miniature paper preview badge */}
      <span
        aria-hidden="true"
        className="relative flex h-7 w-5 shrink-0 flex-col items-center justify-center overflow-hidden rounded-[3px] border border-black/15 shadow-xs dark:border-white/20"
        style={{ backgroundColor: style.paperBg }}
      >
        {hasBorder && (
          <span
            className="pointer-events-none absolute inset-[2px] rounded-[2px] border"
            style={{ borderColor: style.borderColor }}
          />
        )}
        {style.frame === "modern-bar" && (
          <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: style.borderColor }} />
        )}
        {style.frame === "editorial-rule" && (
          <span className="absolute inset-x-1 top-1 h-px opacity-60" style={{ backgroundColor: style.borderColor }} />
        )}
        <span className="h-[2px] w-2.5 rounded-full" style={{ backgroundColor: style.accentColor }} />
        <span className="mt-0.5 h-[1.5px] w-3 rounded-full opacity-55" style={{ backgroundColor: style.inkColor }} />
      </span>
      <span className={cn("min-w-0 flex-1 font-khmer text-[12px] leading-snug", active ? "font-semibold text-amber-900 dark:text-gold" : "text-stone-800 dark:text-stone-200", compact && "whitespace-nowrap")}>
        {label}
      </span>
      {active && !compact && <Check className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />}
    </button>
  );
}

/** Visual Khmer document style picker (strip mode for TemplateGallery, grid mode for SidePanel). */
export function DocStylePicker({
  value,
  locale,
  label,
  variant = "grid",
  onChange,
}: {
  value?: DocStyleId;
  locale: string;
  label: string;
  variant?: "strip" | "grid";
  onChange: (id: DocStyleId) => void;
}) {
  const activeId: DocStyleId = value ?? "official-state";
  if (variant === "strip") {
    return (
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-line bg-surface/90 px-3 py-2 scrollbar-thin" role="group" aria-label={label}>
        <span className="shrink-0 font-khmer text-[11px] font-medium text-stone-500 dark:text-stone-400 mr-0.5">{label}:</span>
        {DOC_STYLES.map((st) => (
          <StyleSwatch key={st.id} style={st} active={activeId === st.id} locale={locale} compact onSelect={() => onChange(st.id)} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-1.5" role="group" aria-label={label}>
      {DOC_STYLES.map((st) => (
        <StyleSwatch key={st.id} style={st} active={activeId === st.id} locale={locale} onSelect={() => onChange(st.id)} />
      ))}
    </div>
  );
}
