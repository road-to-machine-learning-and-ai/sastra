import { useTranslation } from "../../i18n/useTranslation";
import { useDispatch, useSelector } from "react-redux";
import { Sparkles, Cpu, Cloud, CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { selectModel } from "../../features/provider/providerSlice";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";

export function ProviderTab() {
  const dispatch = useDispatch();
  const { selectedModelId, models } = useSelector((s: RootState) => s.provider);
  const { t } = useTranslation();

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Models List */}
      <div className="space-y-4 pt-1">
        {/* 1. Google Gemini Cloud */}
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 px-1 text-[13px] font-semibold text-stone-300">
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            {t.settings.prefs.modelsCloud}
          </h3>
          <div className="space-y-2">
            {models.filter(m => m.provider === "gemini").map((prov) => {
              const isSelected = selectedModelId === prov.id;
              return (
                <div
                  key={prov.id}
                  onClick={() => {
                    dispatch(selectModel(prov.id));
                    toast.success(`Switched AI Engine to ${prov.name}`);
                  }}
                  className={cn(
                    "group relative flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 cursor-pointer shadow-lg",
                    isSelected
                      ? "border-gold bg-raised shadow-gold/5 ring-1 ring-gold/50"
                      : "border-line bg-surface hover:border-gold/40 hover:bg-raised",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all",
                          isSelected
                            ? "border-gold bg-gold/20 text-gold shadow-md"
                            : "border-line-strong bg-surface text-stone-400 group-hover:text-gold",
                        )}
                      >
                        <Sparkles className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-stone-100 font-sans">
                            {prov.name}
                          </h4>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                              prov.badge_color || "border-gold/50 bg-gold/15 text-gold",
                            )}
                          >
                            {prov.badge || "Flagship"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-stone-400 font-sans leading-relaxed">
                          {prov.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 pt-1">
                      {isSelected ? (
                        <CheckCircle2 className="h-5 w-5 text-gold" />
                      ) : (
                        <div className="h-5 w-5 rounded-full border border-stone-600 group-hover:border-gold/60" />
                      )}
                    </div>
                  </div>

                  {/* Feature Tags */}
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. 100% Offline Local Ollama Models */}
        {models.filter(m => m.type === "local").length > 0 && (
          <div className="space-y-2 pt-2">
            <h3 className="flex items-center gap-1.5 px-1 text-[13px] font-semibold text-stone-300">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              {t.settings.prefs.modelsLocal}
            </h3>

            <div className="grid grid-cols-1 gap-2.5">
              {models.filter(m => m.type === "local").map((prov) => {
                const isSelected = selectedModelId === prov.id;
                return (
                  <div
                    key={prov.id}
                    onClick={() => {
                      dispatch(selectModel(prov.id));
                      toast.success(`Switched AI Engine to ${prov.name}`);
                    }}
                    className={cn(
                      "group relative flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 cursor-pointer shadow-lg",
                      isSelected
                        ? "border-emerald-500 bg-emerald-950/25 shadow-emerald-500/5 ring-1 ring-emerald-500/50"
                        : "border-line bg-surface hover:border-emerald-500/40 hover:bg-raised",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all",
                            isSelected
                              ? "border-emerald-500 bg-emerald-500/20 text-emerald-400 shadow-md"
                              : "border-line-strong bg-surface text-stone-400 group-hover:text-emerald-400",
                          )}
                        >
                          <Cpu className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-sm text-stone-100 font-sans">
                              {prov.name}
                            </h4>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                prov.badge_color || "border-emerald-500/50 bg-emerald-500/15 text-emerald-400",
                              )}
                            >
                              {prov.badge || "Local"}
                            </span>
                            <span className="text-[10px] font-mono text-emerald-400/90 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-500/30">
                              💾 {prov.size_formatted} ({prov.param_size})
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-stone-400 font-sans leading-relaxed">
                            {prov.description}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pt-1">
                        {isSelected ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <div className="h-5 w-5 rounded-full border border-stone-600 group-hover:border-emerald-500/60" />
                        )}
                      </div>
                    </div>

                    {/* Feature Tags */}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Ollama Cloud Models */}
        {models.filter(m => m.type === "cloud" && m.provider !== "gemini").length > 0 && (
          <div className="space-y-2 pt-2">
            <h3 className="flex items-center gap-1.5 px-1 text-[13px] font-semibold text-stone-300">
              <Cloud className="h-3.5 w-3.5 text-sky-400" />
              {t.settings.prefs.modelsOtherCloud}
            </h3>

            <div className="grid grid-cols-1 gap-2.5">
              {models.filter(m => m.type === "cloud" && m.provider !== "gemini").map((prov) => {
                const isSelected = selectedModelId === prov.id;
                return (
                  <div
                    key={prov.id}
                    onClick={() => {
                      dispatch(selectModel(prov.id));
                      toast.success(`Switched AI Engine to ${prov.name}`);
                    }}
                    className={cn(
                      "group relative flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 cursor-pointer shadow-lg",
                      isSelected
                        ? "border-sky-500 bg-sky-950/25 shadow-sky-500/5 ring-1 ring-sky-500/50"
                        : "border-line bg-surface hover:border-sky-500/40 hover:bg-raised",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all",
                            isSelected
                              ? "border-sky-500 bg-sky-500/20 text-sky-400 shadow-md"
                              : "border-line-strong bg-surface text-stone-400 group-hover:text-sky-400",
                          )}
                        >
                          <Cloud className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-sm text-stone-100 font-sans">
                              {prov.name}
                            </h4>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                prov.badge_color || "border-sky-500/50 bg-sky-500/15 text-sky-400",
                              )}
                            >
                              {prov.badge || "Cloud"}
                            </span>
                            <span className="text-[10px] font-mono text-sky-400/90 bg-sky-950/40 px-1.5 py-0.5 rounded border border-sky-500/30">
                              ⚡ {prov.param_size}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-stone-400 font-sans leading-relaxed">
                            {prov.description}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pt-1">
                        {isSelected ? (
                          <CheckCircle2 className="h-5 w-5 text-sky-400" />
                        ) : (
                          <div className="h-5 w-5 rounded-full border border-stone-600 group-hover:border-sky-500/60" />
                        )}
                      </div>
                    </div>

                    {/* Feature Tags */}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
