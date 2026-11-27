import type { VoicePersona } from "./constants";
import { InterfaceLanguageSection, ReplyLanguageSection } from "./LanguageSection";
import { VoicePicker } from "./VoicePicker";

interface GeneralTabProps {
  selectedVoice: string;
  setSelectedVoice: (voiceId: string) => void;
  previewingVoice: string | null;
  onPreviewVoice: (v: VoicePersona, e: React.MouseEvent) => void;
}

/** How Sastra AI talks to you: interface language, reply language, read-aloud voice. */
export function GeneralTab(props: GeneralTabProps) {
  return (
    <div className="space-y-4 animate-fade-in">
      <ReplyLanguageSection />
      <InterfaceLanguageSection />
      <VoicePicker {...props} />
    </div>
  );
}
