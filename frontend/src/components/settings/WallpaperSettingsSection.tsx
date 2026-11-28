import { useDispatch, useSelector } from "react-redux";
import { NO_BACKGROUND_ID } from "../../data/backgrounds";
import { setBackgroundOpacity } from "../../features/theme/themeSlice";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";
import { useTranslation } from "../../i18n/useTranslation";
import { SettingsSection } from "./SettingsSection";

/** How strongly the temple artwork shows behind the chat. */
export function WallpaperSettingsSection() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { backgroundOpacity, backgroundId } = useSelector((s: RootState) => s.theme);
  const noWallpaper = backgroundId === NO_BACKGROUND_ID;
  const levels = [
    { label: t.settings.prefs.subtle, value: 0.45 },
    { label: t.settings.prefs.balanced, value: 0.7 },
    { label: t.settings.prefs.vivid, value: 0.9 },
  ];

  return (
    <SettingsSection title={t.settings.prefs.intensity} description={t.settings.prefs.intensityDesc}>
      <div className="flex flex-wrap items-center gap-3">
        <div
          className={cn(
            "inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1 transition-opacity",
            noWallpaper && "opacity-45",
          )}
          role="radiogroup"
          aria-label={t.settings.prefs.intensity}
        >
          {levels.map((lvl) => {
            const active = Math.abs(backgroundOpacity - lvl.value) < 0.1;
            return (
              <button
                key={lvl.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={noWallpaper}
                onClick={() => dispatch(setBackgroundOpacity(lvl.value))}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed",
                  active
                    ? "bg-gold text-black"
                    : "text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
                )}
              >
                {lvl.label}
              </button>
            );
          })}
        </div>
        {noWallpaper && (
          <span className="text-xs text-stone-500 dark:text-stone-400">
            Select a wallpaper image below to adjust brightness.
          </span>
        )}
      </div>
    </SettingsSection>
  );
}
