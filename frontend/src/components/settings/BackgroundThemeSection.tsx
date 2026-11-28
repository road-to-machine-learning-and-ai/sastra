import { useDispatch, useSelector } from "react-redux";
import { Check, Moon, Sun } from "lucide-react";
import { toast } from "react-hot-toast";
import { setTheme, type Theme } from "../../features/theme/themeSlice";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";
import { SettingsSection } from "./SettingsSection";

const OPTIONS: { id: Theme; label: string; desc: string; icon: typeof Sun }[] = [
  { id: "light", label: "White", desc: "Clean bright background", icon: Sun },
  { id: "dark", label: "Black", desc: "Deep dark background", icon: Moon },
];

/** Choose between white (light) and black (dark) background. */
export function BackgroundThemeSection() {
  const dispatch = useDispatch();
  const current = useSelector((s: RootState) => s.theme.current);

  return (
    <SettingsSection title="Background" description="Choose a white or black background across the app.">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Background">
        {OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = current === opt.id;
          const isWhite = opt.id === "light";
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                dispatch(setTheme(opt.id));
                toast.success(`Switched to ${opt.label.toLowerCase()} background`);
              }}
              className={cn(
                "group relative flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-all cursor-pointer",
                active
                  ? "border-gold bg-gold/10 ring-1 ring-inset ring-gold/50"
                  : "border-line bg-surface hover:border-gold/50 hover:bg-raised",
              )}
            >
              {/* Miniature color preview */}
              <div
                aria-hidden="true"
                className={cn(
                  "flex h-12 w-16 shrink-0 flex-col justify-between rounded-xl border p-2 shadow-inner",
                  isWhite
                    ? "border-stone-300 bg-white text-stone-800"
                    : "border-[#323A2E] bg-[#0B0D0A] text-[#DFB646]",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn("h-1.5 w-6 rounded-full", isWhite ? "bg-stone-800/80" : "bg-[#F5F3EA]/80")} />
                  <Icon className="h-3 w-3" />
                </div>
                <div className="space-y-1">
                  <span className={cn("block h-1 w-9 rounded-full", isWhite ? "bg-stone-300" : "bg-[#323A2E]")} />
                  <span className={cn("block h-1 w-6 rounded-full", isWhite ? "bg-amber-600/70" : "bg-[#DFB646]/70")} />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">{opt.label}</p>
                <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-400">{opt.desc}</p>
              </div>

              {active && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold text-black">
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </SettingsSection>
  );
}
