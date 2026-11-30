import { API_BASE, authHeaders } from "../../config/api";

/*
 * Text-to-speech for assistant messages: Khmer-friendly text normalisation plus a single
 * shared audio player, so starting one message stops whichever one was playing.
 */

const KHMER_LETTER_SOUNDS: Record<string, string> = {
  A: "អេ", B: "ប៊ី", C: "ស៊ី", D: "ឌី", E: "អ៊ី",
  F: "អែហ្វ", G: "ជី", H: "អេច", I: "អាយ", J: "ជេ",
  K: "ខេ", L: "អែល", M: "អឹម", N: "អិន", O: "អូ",
  P: "ភី", Q: "គ្យូ", R: "អ័រ", S: "អេស", T: "ធី",
  U: "យូ", V: "វី", W: "ដាប់ប៊លយូ", X: "អិច", Y: "វ៉ាយ",
  Z: "ហ្ស៊ិត",
};

const CUSTOM_SPEECH_ACRONYMS: [RegExp, string][] = [
  [/\bSastra\s+AI\b/gi, "សាស្ត្រា អេអាយ"],
  [/\bPNC\b/g, "ភី អិន ស៊ី"],
  [/\bSKAI\b/g, "អេស ខេ អេ អាយ"],
  [/\bABA\b/g, "អេ ប៊ី អេ"],
  [/\bAI\b/gi, "អេអាយ"],
  [/\bKHQR\b/gi, "ខេអេក្យូអ័រ"],
  [/\bUSD\b/gi, "ដុល្លារ"],
  [/\bKHR\b/gi, "រៀល"],
  [/\bUNESCO\b/gi, "យូណេស្កូ"],
  [/\bNBC\b/gi, "ធនាគារជាតិ"],
  [/\bCADT\b/gi, "ស៊ី អេ ឌី ធី"],
  [/\bRUPP\b/gi, "អ័រ យូ ភី ភី"],
  [/\bITC\b/gi, "អាយ ធី ស៊ី"],
  [/\bEDC\b/gi, "អ៊ី ឌី ស៊ី"],
  [/\bMoEYS\b/gi, "ក្រសួងអប់រំ"],
  [/\bPDF\b/gi, "ភី ឌី អែហ្វ"],
  [/\bHTML\b/gi, "អេច ធី អឹម អែល"],
  [/\bCSS\b/gi, "ស៊ី អេស អេស"],
  [/\bJS\b/gi, "ជេ អេស"],
  [/\bAPI\b/gi, "អេ ភី អាយ"],
  [/\bSDK\b/gi, "អេស ឌី ខេ"],
  [/\bUI\b/gi, "យូ អាយ"],
  [/\bUX\b/gi, "យូ អិច"],
  [/\bIT\b/gi, "អាយ ធី"],
];

function normalizeSpeechKhmer(text: string): string {
  let t = text;
  // 1. Honorific pronouns & titles
  t = t.replace(/\bMr\.?\s+/gi, "លោក ");
  t = t.replace(/\bMrs\.?\s+/gi, "លោកស្រី ");
  t = t.replace(/\bMs\.?\s+/gi, "កញ្ញា ");
  t = t.replace(/\bMiss\s+/gi, "កញ្ញា ");
  t = t.replace(/\bDr\.?\s+/gi, "លោកបណ្ឌិត ");
  t = t.replace(/\bProf\.?\s+/gi, "សាស្ត្រាចារ្យ ");

  t = t.replace(/\bMr\.?\b/gi, "លោក");
  t = t.replace(/\bMrs\.?\b/gi, "លោកស្រី");
  t = t.replace(/\bMs\.?\b/gi, "កញ្ញា");
  t = t.replace(/\bMiss\b/gi, "កញ្ញា");
  t = t.replace(/\bDr\.?\b/gi, "លោកបណ្ឌិត");
  t = t.replace(/\bProf\.?\b/gi, "សាស្ត្រាចារ្យ");

  // 2. Custom organizational & tech initialisms
  for (const [pattern, replacement] of CUSTOM_SPEECH_ACRONYMS) {
    t = t.replace(pattern, replacement);
  }

  // 3. Spell uppercase acronyms (2 to 7 letters) letter-by-letter in Khmer
  t = t.replace(/\b[A-Z]{2,7}\b/g, (match) => {
    return match
      .split("")
      .map((char) => KHMER_LETTER_SOUNDS[char] || char)
      .join(" ");
  });

  return t;
}

function stripMarkdown(text: string): string {
  let cleaned = text
    // remove code blocks
    .replace(/```[\s\S]*?```/g, " ")
    // remove inline code
    .replace(/`([^`]+)`/g, "$1")
    // remove image markdown
    .replace(/!\[(.*?)\]\(.*?\)/g, "$1")
    // remove link markdown
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    // remove headings
    .replace(/#{1,6}\s+/g, "")
    // remove blockquotes
    .replace(/^\s*>\s+/gm, "")
    // remove bold/italic
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    // remove list bullets
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    // Tidy spaces but keep line breaks: the server turns each line (heading, list item,
    // paragraph) into its own sentence so the voice pauses there like a person would.
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

  // Khmer phonetic readings only for Khmer text; English is read by an English voice,
  // which says "Dr." or "PDF" properly on its own.
  if (/[\u1780-\u17FF]/.test(cleaned)) {
    cleaned = normalizeSpeechKhmer(cleaned);
  }

  return cleaned;
}

export interface GlobalAudioState {
  currentId: string | null;
  loadingId: string | null;
}

let globalAudio: HTMLAudioElement | null = null;
let currentBlobUrl: string | null = null;
let audioListeners: Array<(state: GlobalAudioState) => void> = [];
let audioState: GlobalAudioState = { currentId: null, loadingId: null };

function notifyAudioState() {
  audioListeners.forEach((fn) => fn({ ...audioState }));
}

/** Current shared playback state (used as the initial state of each SpeakButton). */
export function getAudioState(): GlobalAudioState {
  return audioState;
}

/** Subscribe to playback state changes. Returns the unsubscribe function. */
export function subscribeAudioState(listener: (state: GlobalAudioState) => void): () => void {
  audioListeners.push(listener);
  return () => {
    audioListeners = audioListeners.filter((l) => l !== listener);
  };
}

function stopGlobalSpeech() {
  if (globalAudio) {
    globalAudio.pause();
    globalAudio.currentTime = 0;
    globalAudio = null;
  }
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  audioState = { currentId: null, loadingId: null };
  notifyAudioState();
}

export async function playGlobalSpeech(id: string, text: string) {
  // If clicking the one currently playing or loading, stop it
  if (audioState.currentId === id || audioState.loadingId === id) {
    stopGlobalSpeech();
    return;
  }

  // Immediately stop any other message that was playing
  stopGlobalSpeech();

  const cleanText = stripMarkdown(text);
  if (!cleanText) return;

  audioState = { currentId: null, loadingId: id };
  notifyAudioState();

  const hasKhmer = /[\u1780-\u17FF]/.test(cleanText);
  const lang = hasKhmer ? "km" : "en";
  const userVoice = localStorage.getItem("sastra_voice") || (hasKhmer ? "km-KH-PisethNeural" : "en-US-AvaNeural");

  try {
    const res = await fetch(`${API_BASE}/api/tts`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ text: cleanText, lang, voice: userVoice }),
    });

    if (res.ok) {
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      currentBlobUrl = blobUrl;

      const audio = new Audio(blobUrl);
      globalAudio = audio;

      audio.onplay = () => {
        audioState = { currentId: id, loadingId: null };
        notifyAudioState();
      };

      audio.onended = () => {
        stopGlobalSpeech();
      };

      audio.onerror = () => {
        stopGlobalSpeech();
      };

      await audio.play();
      return;
    }
  } catch {
    // fallback
  }

  // Fallback to browser SpeechSynthesis
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = hasKhmer ? "km-KH" : "en-US";
    utterance.rate = 0.95;

    utterance.onstart = () => {
      audioState = { currentId: id, loadingId: null };
      notifyAudioState();
    };

    utterance.onend = () => {
      stopGlobalSpeech();
    };

    utterance.onerror = () => {
      stopGlobalSpeech();
    };

    window.speechSynthesis.speak(utterance);
  } else {
    stopGlobalSpeech();
  }
}
