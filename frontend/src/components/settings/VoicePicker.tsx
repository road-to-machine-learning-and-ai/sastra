import { SettingsSection } from "./SettingsSection";
import { useTranslation } from "../../i18n/useTranslation";
import { CheckCircle2, Play, Square } from "lucide-react";
import { toast } from "react-hot-toast";
import { cn } from "../../lib/utils";
import { KHMER_VOICE_PERSONAS, type VoicePersona } from "./constants";

interface VoicePickerProps {
  selectedVoice: string;
  setSelectedVoice: (voiceId: string) => void;
  previewingVoice: string | null;
  onPreviewVoice: (v: VoicePersona, e: React.MouseEvent) => void;
}

export function VoicePicker({
  selectedVoice,
  setSelectedVoice,
  previewingVoice,
  onPreviewVoice,
}: VoicePickerProps) {
  const { t } = useTranslation();
  return (
    <SettingsSection title={t.settings.prefs.voice} description={t.settings.prefs.voiceDesc}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 max-h-[440px] overflow-y-auto pr-1">
        {KHMER_VOICE_PERSONAS.map((v) => {
          const isSelected = selectedVoice === v.id;
          const isPreviewing = previewingVoice === v.id;
          return (
            <div
              key={v.id}
              onClick={() => {
                setSelectedVoice(v.id);
                localStorage.setItem("sastra_voice", v.id);
                toast.success(`បានកំណត់សំឡេង៖ ${v.name}`);
              }}
              className={cn(
                "group relative rounded-xl border p-3 cursor-pointer transition-all flex flex-col justify-between select-none",
                isSelected
                  ? "border-gold bg-gold/15 shadow-sm shadow-gold/20"
                  : "border-line bg-surface hover:border-gold/40 hover:bg-surface",
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-100 group-hover:text-gold transition-colors truncate">
                    {v.name}
                  </span>
                  {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-gold shrink-0" />}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-gold/10 text-gold font-medium border border-gold/20">
                    {v.role}
                  </span>
                </div>
                <p className="text-[11px] text-stone-400 mt-1.5 leading-relaxed line-clamp-2">
                  {v.desc}
                </p>
              </div>

              {/* Audition Play Button */}
              <div className="mt-2.5 pt-2 border-t border-raised flex items-center justify-between gap-2">
                <span className="text-[10px] text-stone-400 italic truncate max-w-[160px]">
                  "{v.sampleText}"
                </span>
                <button
                  type="button"
                  onClick={(e) => onPreviewVoice(v, e)}
                  className={cn(
                    "flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg border transition-all cursor-pointer shrink-0",
                    isPreviewing
                      ? "bg-gold text-black border-gold shadow-xs"
                      : "bg-raised text-gold/90 border-line-strong hover:bg-gold/20 hover:border-gold/50",
                  )}
                  title="ចុចដើម្បីស្តាប់សំណាកសំឡេង"
                >
                  {isPreviewing ? (
                    <>
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>កំពុងចាក់...</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-2.5 w-2.5 fill-current" />
                      <span>ស្តាប់</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </SettingsSection>
  );
}
