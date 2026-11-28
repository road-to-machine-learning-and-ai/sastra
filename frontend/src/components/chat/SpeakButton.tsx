import { useEffect, useState } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { getAudioState, playGlobalSpeech, subscribeAudioState, type GlobalAudioState } from "./speech";

export function SpeakButton({ messageId, text }: { messageId: string; text: string }) {
  const [state, setState] = useState<GlobalAudioState>(getAudioState());

  useEffect(() => {
    const listener = (newState: GlobalAudioState) => setState(newState);
    return subscribeAudioState(listener);
  }, []);

  const isPlaying = state.currentId === messageId;
  const isLoading = state.loadingId === messageId;

  return (
    <button
      type="button"
      onClick={() => playGlobalSpeech(messageId, text)}
      className={cn(
        "inline-flex h-9 sm:h-7 min-w-9 sm:min-w-0 justify-center items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-all",
        isPlaying
          ? "bg-gold/25 text-amber-800 dark:text-gold border border-gold/50 shadow-xs"
          : isLoading
            ? "bg-gold/10 text-amber-800 dark:text-gold border border-gold/30"
            : "text-stone-600 dark:text-stone-400 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
      )}
      aria-label={isPlaying ? "Stop reading" : "Read aloud"}
      title={
        isPlaying
          ? "Stop reading (បញ្ឈប់ការអាន)"
          : "Read aloud with AI Voice (អានជាសំឡេង)"
      }
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin text-amber-700 dark:text-gold" />
          <span className="hidden sm:inline text-amber-800 dark:text-gold">Audio...</span>
        </>
      ) : isPlaying ? (
        <>
          <Square className="h-3 w-3 fill-amber-700 text-amber-700 dark:fill-gold dark:text-gold" />
          <span className="hidden sm:inline text-amber-800 dark:text-gold font-bold">Stop</span>
          <span className="flex items-center gap-0.5 ml-0.5">
            <span
              className="h-1.5 w-0.5 bg-gold animate-bounce"
              style={{ animationDelay: "0ms" }}
            />
            <span
              className="h-2.5 w-0.5 bg-gold animate-bounce"
              style={{ animationDelay: "150ms" }}
            />
            <span
              className="h-1.5 w-0.5 bg-gold animate-bounce"
              style={{ animationDelay: "300ms" }}
            />
          </span>
        </>
      ) : (
        <>
          <Volume2 className="h-3 w-3 text-amber-700 dark:text-gold" />
          <span className="hidden sm:inline whitespace-nowrap">Read aloud</span>
        </>
      )}
    </button>
  );
}
