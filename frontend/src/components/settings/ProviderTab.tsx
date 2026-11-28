import { useTranslation } from "../../i18n/useTranslation";
import { useDispatch, useSelector } from "react-redux";
import { Sparkles, Cpu, Cloud, CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { selectModel } from "../../features/provider/providerSlice";
import type { RootState } from "../../store";
import { cn } from "../../lib/utils";
import { SettingsSection, SELECT_CARD, SELECT_CARD_ON, SELECT_CARD_OFF } from "./SettingsSection";

type ModelInfo = NonNullable<ReturnType<typeof useModels>>[number];

// Helper typing without exporting the slice type everywhere.
function useModels() {
  return useSelector((s: RootState) => s.provider.models);
}

function ModelCard({
  model,
  selected,
  onSelect,
}: {
  model: ModelInfo;
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = model.type === "local" ? Cpu : model.provider === "gemini" ? Sparkles : Cloud;
  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); } }}
      aria-pressed={selected}
      className={cn(SELECT_CARD, selected ? SELECT_CARD_ON : SELECT_CARD_OFF)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all",
              selected
                ? "border-gold bg-gold/20 text-amber-700 dark:text-gold shadow-md"
                : "border-line-strong bg-surface text-stone-500 dark:text-stone-400 group-hover:text-amber-700 dark:group-hover:text-gold",
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-sans text-sm font-bold text-stone-900 dark:text-stone-100">{model.name}</h4>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  model.badge_color || "border-gold/50 bg-gold/15 text-amber-800 dark:text-gold",
                )}
              >
                {model.badge || "Model"}
              </span>
              {model.size_formatted && (
                <span className="rounded border border-line bg-raised px-1.5 py-0.5 font-mono text-[10px] text-stone-600 dark:text-stone-400">
                  {model.size_formatted}
                  {model.param_size ? ` · ${model.param_size}` : ""}
                </span>
              )}
            </div>
            <p className="mt-1 font-sans text-xs leading-relaxed text-stone-600 dark:text-stone-400">{model.description}</p>
          </div>
        </div>

        <div className="shrink-0 pt-1">
          {selected ? (
            <CheckCircle2 className="h-5 w-5 text-amber-700 dark:text-gold" />
          ) : (
            <div className="h-5 w-5 rounded-full border border-stone-400 dark:border-stone-600 group-hover:border-gold/60" />
          )}
        </div>
      </div>
    </div>
  );
}

export function ProviderTab() {
  const dispatch = useDispatch();
  const models = useModels();
  const { selectedModelId } = useSelector((s: RootState) => s.provider);
  const { t } = useTranslation();

  const choose = (id: string, name: string) => {
    dispatch(selectModel(id));
    toast.success(`Switched AI Engine to ${name}`);
  };

  const gemini = models.filter((m) => m.provider === "gemini");
  const local = models.filter((m) => m.type === "local");
  const otherCloud = models.filter((m) => m.type === "cloud" && m.provider !== "gemini");

  return (
    <div className="space-y-4 animate-fade-in">
      {gemini.length > 0 && (
        <SettingsSection title={t.settings.prefs.modelsCloud}>
          <div className="space-y-2.5">
            {gemini.map((m) => (
              <ModelCard key={m.id} model={m} selected={selectedModelId === m.id} onSelect={() => choose(m.id, m.name)} />
            ))}
          </div>
        </SettingsSection>
      )}

      {local.length > 0 && (
        <SettingsSection title={t.settings.prefs.modelsLocal}>
          <div className="space-y-2.5">
            {local.map((m) => (
              <ModelCard key={m.id} model={m} selected={selectedModelId === m.id} onSelect={() => choose(m.id, m.name)} />
            ))}
          </div>
        </SettingsSection>
      )}

      {otherCloud.length > 0 && (
        <SettingsSection title={t.settings.prefs.modelsOtherCloud}>
          <div className="space-y-2.5">
            {otherCloud.map((m) => (
              <ModelCard key={m.id} model={m} selected={selectedModelId === m.id} onSelect={() => choose(m.id, m.name)} />
            ))}
          </div>
        </SettingsSection>
      )}
    </div>
  );
}