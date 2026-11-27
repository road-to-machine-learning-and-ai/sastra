import { useEffect, useRef, useState } from "react";
import { API_BASE, authHeaders } from "../../config/api";
import type { VoicePersona } from "./constants";

/**
 * Voice persona audition: plays a TTS sample for one persona at a time. The modal owns this
 * hook so playback survives tab switches and can be stopped when the modal closes.
 */
export function useVoicePreview() {
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const handlePreviewVoice = async (v: VoicePersona, e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewingVoice === v.id) {
      setPreviewingVoice(null);
      return;
    }

    setPreviewingVoice(v.id);
    try {
      const res = await fetch(`${API_BASE}/api/tts`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ text: v.sampleText, voice: v.id }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        previewAudioRef.current = audio;
        audio.onended = () => {
          setPreviewingVoice(null);
          URL.revokeObjectURL(url);
        };
        audio.onerror = () => {
          setPreviewingVoice(null);
          URL.revokeObjectURL(url);
        };
        await audio.play();
      } else {
        setPreviewingVoice(null);
      }
    } catch {
      setPreviewingVoice(null);
    }
  };

  return { previewingVoice, setPreviewingVoice, previewAudioRef, handlePreviewVoice };
}
