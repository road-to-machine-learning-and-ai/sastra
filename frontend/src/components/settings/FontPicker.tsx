import { useTranslation } from "../../i18n/useTranslation";
import { SettingsSection } from "./SettingsSection";
import { useDispatch, useSelector } from "react-redux";
import { CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { setFontFamily } from "../../features/theme/themeSlice";
import { KHMER_FONT_PRESETS } from "../../data/fonts";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";

export function FontPicker() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { fontFamilyId } = useSelector((s: RootState) => s.theme);

  return (
    <SettingsSection title={t.settings.fontLabel}>
      {/* Font Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {KHMER_FONT_PRESETS.map((item) => {
          const isSelected = fontFamilyId === item.id;
          return (
            <div
              key={item.id}
              onClick={() => {
                dispatch(setFontFamily(item.id));
                toast.success(`Khmer font set to "${item.nameEn}" (${item.nameKhmer})`);
              }}
              className={cn(
                "group relative flex flex-col justify-between rounded-xl border p-3.5 cursor-pointer transition-all duration-200",
                isSelected
                  ? "border-gold bg-raised shadow-md shadow-gold/20 ring-1 ring-gold/60"
                  : "border-line bg-surface hover:border-gold/50 hover:bg-surface"
              )}
            >
              <div>
                {/* Font Header */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-bold text-amber-800 dark:text-gold truncate"
                    style={{ fontFamily: item.cssFamily }}
                  >
                    {item.nameKhmer}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-raised border border-gold/30 text-amber-700 dark:text-amber-300 shrink-0 font-medium">
                    {item.categoryKhmer}
                  </span>
                </div>

                {/* English Subtitle & Role */}
                <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                  <span className="font-mono">{item.nameEn}</span>
                  <span className="text-stone-500 dark:text-stone-400 text-[10.5px] italic">{item.bestFor}</span>
                </div>

                {/* Live Render Preview in the Exact Font */}
                <div className="mt-2.5 p-2.5 rounded-lg bg-panel border border-line">
                  <p
                    className="text-stone-900 dark:text-stone-100 text-sm sm:text-[14.5px] leading-relaxed font-normal"
                    style={{ fontFamily: item.cssFamily }}
                  >
                    «{item.sampleKhmer}»
                  </p>
                </div>
              </div>

              {/* Status Footer */}
              <div className="mt-2.5 pt-2 border-t border-line/60 flex items-center justify-between text-[11px]">
                <span
                  className={cn(
                    "font-semibold flex items-center gap-1.5",
                    isSelected ? "text-amber-800 dark:text-gold font-bold" : "text-stone-500 group-hover:text-stone-700 dark:group-hover:text-stone-300"
                  )}
                >
                  {isSelected ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 dark:text-gold" />
                      <span>កំពុងប្រើប្រាស់ (Currently Active)</span>
                    </>
                  ) : (
                    <span>ចុចដើម្បីជ្រើសរើស (Click to Apply)</span>
                  )}
                </span>
                <span className="text-stone-500 dark:text-stone-400 text-[10px] font-mono">
                  OFL Khmer Font
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </SettingsSection>
  );
}
