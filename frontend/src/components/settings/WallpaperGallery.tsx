import { useTranslation } from "../../i18n/useTranslation";
import { SettingsSection } from "./SettingsSection";
import { useDispatch, useSelector } from "react-redux";
import { Check, ImageOff } from "lucide-react";
import { toast } from "react-hot-toast";
import { setBackgroundId } from "../../features/theme/themeSlice";
import { BACKGROUND_PRESETS, NO_BACKGROUND_ID } from "../../data/backgrounds";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";

export function WallpaperGallery() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { backgroundId, current: currentTheme } = useSelector((s: RootState) => s.theme);
  const noWallpaperSelected = backgroundId === NO_BACKGROUND_ID;

  return (
    <SettingsSection title={t.settings.prefs.wallpaper} description={t.settings.prefs.wallpaperDesc}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {/* No Wallpaper (Solid Background) option */}
        <button
          type="button"
          aria-pressed={noWallpaperSelected}
          onClick={() => {
            dispatch(setBackgroundId(NO_BACKGROUND_ID));
            toast.success("Wallpaper removed (solid background)");
          }}
          className={cn(
            "group relative flex flex-col rounded-2xl border text-left overflow-hidden cursor-pointer transition-all duration-200",
            noWallpaperSelected
              ? "border-gold bg-raised shadow-lg shadow-gold/20 ring-1 ring-gold/60"
              : "border-line bg-surface hover:border-gold/60 hover:bg-raised",
          )}
        >
          <div
            className={cn(
              "relative flex h-28 w-full items-center justify-center border-b border-line",
              currentTheme === "light" ? "bg-white text-stone-400" : "bg-[#0B0D0A] text-stone-500",
            )}
          >
            <div className="flex flex-col items-center gap-1.5">
              <ImageOff className="h-6 w-6 text-amber-700/80 dark:text-gold/80" />
              <span className="text-[11px] font-medium">
                {currentTheme === "light" ? "Solid White" : "Solid Black"}
              </span>
            </div>

            {noWallpaperSelected && (
              <div className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-black shadow-md">
                <Check className="h-3 w-3 stroke-[3]" />
                <span>Active</span>
              </div>
            )}
          </div>

          <div className="p-3 flex flex-col flex-1 justify-between w-full">
            <div>
              <p className="font-khmer text-xs font-bold text-amber-700 dark:text-gold truncate">
                គ្មានផ្ទាំងរូបភាព
              </p>
              <p className="font-sans text-xs font-bold text-stone-900 dark:text-stone-100 truncate mt-0.5">
                No Wallpaper
              </p>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-1 mt-0.5">
                Solid background color only
              </p>
            </div>

            <div className="mt-2.5 pt-2 border-t border-line/60 flex items-center justify-between text-[10.5px]">
              <span className={noWallpaperSelected ? "text-amber-700 dark:text-gold font-semibold" : "text-stone-500 dark:text-stone-400 group-hover:text-stone-900 dark:group-hover:text-stone-200"}>
                {noWallpaperSelected ? "Active background" : "Apply"}
              </span>
            </div>
          </div>
        </button>

        {BACKGROUND_PRESETS.map((item, idx) => {
          const isSelected = backgroundId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                dispatch(setBackgroundId(item.id));
                toast.success(`Wallpaper set to "${item.nameEn}"`);
              }}
              className={cn(
                "group relative flex flex-col rounded-2xl border text-left overflow-hidden cursor-pointer transition-all duration-200",
                isSelected
                  ? "border-gold bg-raised shadow-lg shadow-gold/20 ring-1 ring-gold/60"
                  : "border-line bg-surface hover:border-gold/60 hover:bg-raised"
              )}
            >
              {/* Image Thumbnail Aspect Ratio */}
              <div className="relative h-28 w-full overflow-hidden bg-panel">
                <img
                  src={item.src}
                  alt={item.nameEn}
                  className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
                {/* Dark Gradient Overlay for contrast */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25" />

                {/* Index Badge */}
                <div className="absolute top-2 left-2 flex h-5 w-5 items-center justify-center rounded-md bg-black/75 text-[10px] font-bold text-gold/90 font-mono border border-gold/30">
                  {idx + 1}
                </div>

                {/* Selected Checkmark Badge */}
                {isSelected && (
                  <div className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-black shadow-md">
                    <Check className="h-3 w-3 stroke-[3]" />
                    <span>Active</span>
                  </div>
                )}
              </div>

              {/* Card Info Details */}
              <div className="p-3 flex flex-col flex-1 justify-between w-full">
                <div>
                  <p className="font-khmer text-xs font-bold text-amber-700 dark:text-gold truncate">
                    {item.nameKm}
                  </p>
                  <p className="font-sans text-xs font-bold text-stone-900 dark:text-stone-100 truncate mt-0.5">
                    {item.nameEn}
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-1 mt-0.5">
                    {item.description}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-line/60 flex items-center justify-between text-[10.5px]">
                  <span className={isSelected ? "text-amber-700 dark:text-gold font-semibold" : "text-stone-500 dark:text-stone-400 group-hover:text-stone-900 dark:group-hover:text-stone-200"}>
                    {isSelected ? "Active wallpaper" : "Apply"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </SettingsSection>
  );
}
