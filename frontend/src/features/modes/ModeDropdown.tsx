import { useState, useRef, useEffect, useId, memo, type KeyboardEvent } from "react";
import { useDispatch, useSelector } from "react-redux";
import { MessageSquare, Languages, ChevronDown, Check } from "lucide-react";
import { setMode, type AiMode } from "./modesSlice";
import { cn } from "../../lib/utils";
import type { RootState } from "../../store";
import { KbachCorner } from "../../components/KhmerOrnaments";
import { useTranslation } from "../../i18n/useTranslation";

interface ModeItem {
  id: AiMode;
  icon: React.ComponentType<{ className?: string }>;
}

const MODES: ModeItem[] = [
  {
    id: "chat",
    icon: MessageSquare,
  },
  {
    id: "translate",
    icon: Languages,
  },
];

export default memo(function ModeDropdown() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const currentMode = useSelector((s: RootState) => s.modes.current);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const activeItem = MODES.find((m) => m.id === currentMode) || MODES[0];
  const ActiveIcon = activeItem.icon;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  // Opening puts the keyboard on the chosen mode.
  useEffect(() => {
    if (!open) return;
    const selected = Math.max(0, MODES.findIndex((m) => m.id === currentMode));
    itemRefs.current[selected]?.focus();
  }, [open, currentMode]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const choose = (id: AiMode) => {
    dispatch(setMode(id));
    close(true);
  };

  /** ↑ ↓ Home End move between modes, Escape closes, Tab leaves. */
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => !!el);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => {
      e.preventDefault();
      items[(i + items.length) % items.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") close(false);
  };

  return (
    <div ref={dropdownRef} className="relative inline-block text-left select-none">
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] sm:text-xs font-medium transition-all duration-200 cursor-pointer shadow-xs",
          open
            ? "border-gold bg-gold/20 text-amber-800 dark:text-gold ring-1 ring-gold/40"
            : "border-line-strong bg-raised/90 text-stone-800 dark:text-stone-200 hover:border-gold/60 hover:text-amber-700 dark:hover:text-gold hover:bg-raised",
        )}
        title={t.modeMenu.hint}
        aria-label={`${t.modeMenu.title}: ${t.modes[activeItem.id].name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
      >
        <ActiveIcon className="h-3 w-3 text-amber-700 dark:text-gold" />
        <span className="font-heading font-semibold text-[11px] sm:text-xs">{t.modes[activeItem.id].name}</span>
        <ChevronDown
          className={cn("h-2.5 w-2.5 text-stone-500 dark:text-stone-400 transition-transform duration-200", open && "rotate-180 text-amber-700 dark:text-gold")}
        />
      </button>

      {/* Dropdown Popup Menu */}
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t.modeMenu.title}
          onKeyDown={onMenuKey}
          className="absolute bottom-full left-0 mb-2.5 w-80 max-w-[calc(100vw-2rem)] sm:w-[22rem] rounded-2xl border border-line-strong bg-surface p-2 shadow-2xl shadow-black/20 dark:shadow-black/90 z-50 animate-scale-in"
        >
          {/* Subtle Corner Ornaments */}
          <div aria-hidden="true" className="absolute top-1 left-1 text-gold/40 pointer-events-none">
            <KbachCorner className="h-3.5 w-3.5" />
          </div>
          <div aria-hidden="true" className="absolute top-1 right-1 rotate-90 text-gold/40 pointer-events-none">
            <KbachCorner className="h-3.5 w-3.5" />
          </div>

          {/* Header */}
          <div aria-hidden="true" className="px-3 py-1.5 border-b border-line mb-1.5">
            <span className="font-khmer text-[11px] font-semibold text-amber-700 dark:text-gold tracking-normal">
              {t.modeMenu.title}
            </span>
          </div>

          {/* Options List */}
          <div className="space-y-1">
            {MODES.map((mode, i) => {
              const Icon = mode.icon;
              const isSelected = mode.id === currentMode;
              const localizedMode = t.modes[mode.id];
              return (
                <button
                  key={mode.id}
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => choose(mode.id)}
                  className={cn(
                    "w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                    isSelected
                      ? "border border-gold/50 bg-gradient-to-r from-gold/15 to-transparent text-amber-800 dark:text-gold"
                      : "border border-transparent text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        isSelected
                          ? "border-gold/60 bg-gold/20 text-amber-700 dark:text-gold"
                          : "border-line-strong bg-panel text-stone-500 dark:text-stone-400",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-heading font-semibold text-xs">
                          {localizedMode.name}
                        </span>
                      </div>
                      <p className="font-khmer text-[11.5px] text-stone-600 dark:text-stone-400 leading-snug mt-0.5">
                        {localizedMode.desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isSelected && <Check className="h-3.5 w-3.5 text-amber-700 dark:text-gold stroke-[2.5]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
