import { useTranslation } from "../../i18n/useTranslation";
import { SettingsSection } from "./SettingsSection";
import { useDispatch, useSelector } from "react-redux";
import { Check } from "lucide-react";
import { toast } from "react-hot-toast";
import { setBackgroundId } from "../../features/theme/themeSlice";
import { BACKGROUND_PRESETS } from "../../data/backgrounds";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";

export function WallpaperGallery() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { backgroundId } = useSelector((s: RootState) => s.theme);

  return (
    <SettingsSection title={t.settings.prefs.wallpaper} description={t.settings.prefs.wallpaperDesc}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {BACKGROUND_PRESETS.map((item, idx) => {
          const isSelected = backgroundId === item.id;
          return (
            <div
              key={item.id}
              onClick={() => {
                dispatch(setBackgroundId(item.id));
                toast.success(`Wallpaper set to "${item.nameEn}"`);
              }}
              className={cn(
                "group relative flex flex-col rounded-2xl border overflow-hidden cursor-pointer transition-all duration-200",
                isSelected
                  ? "border-gold bg-raised shadow-lg shadow-gold/25 scale-[1.02] ring-2 ring-gold/50"
                  : "border-line bg-surface hover:border-gold/60 hover:bg-raised hover:scale-[1.01]"
              )}
            >
              {/* Image Thumbnail Aspect Ratio */}
              <div className="relative h-32 w-full overflow-hidden bg-black/60">
                <img
                  src={item.src}
                  alt={item.nameEn}
                  className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
                {/* Dark Gradient Overlay for contrast */}
                <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-black/30" />

                {/* Index Badge */}
                <div className="absolute top-2 left-2 flex h-5 w-5 items-center justify-center rounded-md bg-black/80 text-[10px] font-bold text-gold/90 font-mono border border-gold/30">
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
              <div className="p-3 flex flex-col flex-1 justify-between">
                <div>
                  <p className="font-khmer text-xs font-bold text-gold truncate">
                    {item.nameKm}
                  </p>
                  <p className="font-sans text-xs font-bold text-stone-100 truncate mt-0.5">
                    {item.nameEn}
                  </p>
                  <p className="text-[11px] text-stone-400 line-clamp-1 mt-0.5">
                    {item.description}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-raised flex items-center justify-between text-[10.5px]">
                  <span className={isSelected ? "text-gold font-bold" : "text-stone-500 group-hover:text-stone-300"}>
                    {isSelected ? "Currently Active" : "Click to Apply"}
                  </span>
                  <span className="text-stone-500 text-[10px] font-mono">
                    HD Angkor Art
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </SettingsSection>
  );
}
