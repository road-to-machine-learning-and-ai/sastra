import { useEffect, useRef, useState, useCallback, type KeyboardEvent, type DragEvent } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import { Send, Square, X, Mic, MicOff, Paperclip, FileText } from "lucide-react";
import { cn } from "../lib/utils";
import ModeDropdown from "../features/modes/ModeDropdown";
import { useTranslation } from "../i18n/useTranslation";
import {
  KhmerInputCorner,
  KhmerBorderPediment,
} from "./KhmerOrnaments";
import {
  addAttachment,
  removeAttachment,
  removeWorkspaceDoc,
  setWorkspaceDocs,
} from "../features/chat/chatSlice";
import DocPicker, { type DocPickerHandle } from "../features/workspace/DocPicker";
import type { WorkspaceFile } from "../features/workspace/types";
import { fmt } from "../lib/route";
import type { RootState } from "../store";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";

const MAX_LENGTH = 4000;
// One line of 16px text plus padding; the box grows up to INPUT_MAX_HEIGHT, then scrolls.
const INPUT_MIN_HEIGHT = 32;
const INPUT_MAX_HEIGHT = 160;
const MAX_IMAGE_MB = 8;

interface ChatInputProps {
  /** `workspaceFileIds`: Files documents to send with this message (picking a document sends at once). */
  onSend: (text: string, opts?: { workspaceFileIds?: string[] }) => void;
  onStop: () => void;
  disabled: boolean;
  isStreaming: boolean;
  onOpenDocuments: () => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export default function ChatInput({
  onSend,
  onStop,
  disabled,
  isStreaming,
}: ChatInputProps) {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const pickerRef = useRef<DocPickerHandle>(null);

  const ref = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const userTypedRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const attachments = useSelector((s: RootState) => s.chat.attachments);
  const workspaceDocs = useSelector((s: RootState) => s.chat.workspaceDocs);
  // "/" at the start opens the picker of the user's Files folders and documents.
  const pickerOpen = value.startsWith("/");

  const pickDocument = (file: WorkspaceFile) => {
    setValue("");
    userTypedRef.current = false;
    dispatch(setWorkspaceDocs([{ id: file.id, name: file.name }]));
    onSend(fmt(t.input.summarizeDoc, { name: file.name }), { workspaceFileIds: [file.id] });
  };

  const handleTranscript = useCallback((transcript: string) => {
    const trimmed = transcript.trim();
    if (!trimmed) return;
    setValue(trimmed);
    ref.current?.focus();
  }, []);

  const handleError = useCallback((error: string) => {
    if (!error) return;
    console.warn("Voice input:", error);
    if (
      error.includes("denied") ||
      error.includes("microphone") ||
      error.includes("not found") ||
      error.includes("not supported")
    ) {
      toast.error(error, { duration: 4000 });
    }
  }, []);

  const speech = useSpeechRecognition({
    onResult: handleTranscript,
    onError: handleError,
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!value) {
      el.style.height = `${INPUT_MIN_HEIGHT}px`;
      el.style.overflowY = "hidden";
      return;
    }
    const raf = requestAnimationFrame(() => {
      el.style.height = `${INPUT_MIN_HEIGHT}px`;
      const targetHeight = Math.min(Math.max(el.scrollHeight, INPUT_MIN_HEIGHT), INPUT_MAX_HEIGHT);
      el.style.height = `${targetHeight}px`;
      // Only show a scrollbar once the box has reached its maximum height.
      el.style.overflowY = el.scrollHeight > INPUT_MAX_HEIGHT ? "auto" : "hidden";
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  useEffect(() => {
    if (speech.listening && speech.interim && !userTypedRef.current) {
      setValue(speech.interim);
    }
  }, [speech.listening, speech.interim]);

  async function handleImages(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name} is not an image`);
        continue;
      }
      if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
        toast.error(`${file.name} exceeds ${MAX_IMAGE_MB}MB limit`);
        continue;
      }
      try {
        const dataUrl = await fileToDataUrl(file);
        dispatch(addAttachment({ id: crypto.randomUUID(), dataUrl, name: file.name }));
      } catch {
        toast.error(`Failed to load ${file.name}`);
      }
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      handleImages(e.target.files);
      e.target.value = "";
    }
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    setDragOver(true);
  }

  function handleDragLeave(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImages(e.dataTransfer.files);
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const items = Array.from(e.clipboardData.items);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      handleImages(imageFiles);
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // The document picker gets the arrow keys, Enter and Escape while it is open.
    if (pickerOpen && !composingRef.current && pickerRef.current?.onKey(e)) return;

    if (e.key === "Enter" && !e.shiftKey && !composingRef.current) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSubmit = () => {
    const trimmed = value.trim();
    if ((!trimmed && attachments.length === 0) || disabled) return;
    onSend(trimmed);
    setValue("");
    userTypedRef.current = false;
    if (ref.current) {
      ref.current.style.height = `${INPUT_MIN_HEIGHT}px`;
    }
  };

  return (
    <div className="relative px-2 sm:px-6 pb-2.5 sm:pb-4 pt-1 max-w-full">
      <div className="relative mx-auto max-w-3xl sm:max-w-3.5xl lg:max-w-4xl">
        {pickerOpen && (
          <DocPicker
            ref={pickerRef}
            query={value.slice(1)}
            onPick={pickDocument}
            onResetQuery={() => setValue("/")}
            onClose={() => setValue("")}
          />
        )}

        {/* Main Input Composer Capsule with Khmer Heritage Styling */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "group relative flex flex-col rounded-2xl border border-line-strong/90 bg-surface/95 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_8px_30px_rgba(0,0,0,0.85)] backdrop-blur-2xl transition-all duration-300",
            "focus-within:border-gold/75 focus-within:shadow-[0_8px_32px_rgba(212,175,55,0.16)] focus-within:ring-1 focus-within:ring-gold/30",
            dragOver && "border-gold ring-2 ring-gold/50 bg-gold/10",
          )}
        >
          {/* Top Architectural Pediment Crest (ហោជាងលម្អកណ្តាល) */}
          <div className="absolute -top-2 sm:-top-2.5 left-1/2 -translate-x-1/2 pointer-events-none z-20 transition-all duration-300 opacity-75 group-focus-within:opacity-100 group-focus-within:drop-shadow-[0_0_6px_rgba(212,175,55,0.4)]">
            <KhmerBorderPediment className="h-2.5 sm:h-3 w-32 sm:w-40 text-gold" />
          </div>

          {/* Inner Golden Hairline Accent Frame */}
          <div className="absolute inset-[2px] sm:inset-[2.5px] rounded-[13px] sm:rounded-[14px] border border-line-strong/40 pointer-events-none group-focus-within:border-[#D4AF37]/25 transition-colors duration-300" />

          {/* Four Inset Traditional Khmer Kbach Corner Motifs (ក្បាច់កាច់ជ្រុងបន្ទាយស្រី) */}
          <div className="absolute top-0.5 left-0.5 pointer-events-none z-20 transition-all duration-300 opacity-55 group-focus-within:opacity-85 group-focus-within:drop-shadow-[0_0_4px_rgba(212,175,55,0.35)]">
            <KhmerInputCorner className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
          </div>
          <div className="absolute top-0.5 right-0.5 pointer-events-none z-20 transition-all duration-300 opacity-55 group-focus-within:opacity-85 group-focus-within:drop-shadow-[0_0_4px_rgba(212,175,55,0.35)] rotate-90">
            <KhmerInputCorner className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
          </div>
          <div className="absolute bottom-0.5 left-0.5 pointer-events-none z-20 transition-all duration-300 opacity-55 group-focus-within:opacity-85 group-focus-within:drop-shadow-[0_0_4px_rgba(212,175,55,0.35)] -rotate-90">
            <KhmerInputCorner className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
          </div>
          <div className="absolute bottom-0.5 right-0.5 pointer-events-none z-20 transition-all duration-300 opacity-55 group-focus-within:opacity-85 group-focus-within:drop-shadow-[0_0_4px_rgba(212,175,55,0.35)] rotate-180">
            <KhmerInputCorner className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
          </div>

          {/* Subtle Horizontal Golden Rim Gleam */}
          <div className="absolute top-0 left-16 right-16 h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37]/30 to-transparent pointer-events-none" />
          <div className="absolute bottom-0 left-16 right-16 h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37]/20 to-transparent pointer-events-none" />

          {/* Files documents this conversation is about */}
          {workspaceDocs.length > 0 && (
            <div className="z-10 mb-2 flex flex-wrap items-center gap-2 px-1 pt-0.5">
              <span className="font-khmer text-[11px] text-stone-500">{t.input.askingAbout}</span>
              {workspaceDocs.map((doc) => (
                <span key={doc.id} className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 py-1 pl-2 pr-1 text-xs text-gold">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{doc.name}</span>
                  <button
                    type="button"
                    onClick={() => dispatch(removeWorkspaceDoc(doc.id))}
                    className="flex h-4 w-4 items-center justify-center rounded text-gold/70 hover:bg-gold/20 hover:text-gold cursor-pointer"
                    title={t.input.removeDoc}
                    aria-label={`${t.input.removeDoc}: ${doc.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Image Attachments Tray */}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2 pt-0.5 z-10 px-1">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative h-10 w-10 sm:h-12 sm:w-12 overflow-hidden rounded-xl border border-gold/40 bg-black/60 shadow-sm"
                >
                  <img
                    src={att.dataUrl}
                    alt={att.name || "Attachment"}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => dispatch(removeAttachment(att.id))}
                    className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-white transition-colors hover:bg-rose-600"
                    title="Remove attachment"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Multilingual Text Input Area */}
          <div className="relative z-10 w-full px-1.5 sm:px-2 flex items-start gap-1.5">
            <textarea
              ref={ref}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                userTypedRef.current = true;
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onCompositionStart={() => (composingRef.current = true)}
              onCompositionEnd={() => (composingRef.current = false)}
              placeholder={t.input.placeholder}
              disabled={disabled}
              rows={1}
              maxLength={MAX_LENGTH}
              aria-label={t.input.placeholder}
              style={{ minHeight: `${INPUT_MIN_HEIGHT}px`, overflowY: "hidden" }}
              className="w-full resize-none bg-transparent font-khmer text-base sm:text-[15px] leading-relaxed text-stone-100 placeholder:text-stone-500 placeholder:font-khmer focus:outline-none scrollbar-thin py-0.5"
            />
            {value && (
              <button
                type="button"
                onClick={() => {
                  setValue("");
                  userTypedRef.current = false;
                  if (ref.current) {
                    ref.current.style.height = `${INPUT_MIN_HEIGHT}px`;
                    ref.current.focus();
                  }
                }}
                className="shrink-0 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-stone-400 hover:text-stone-200 hover:bg-white/10 transition-colors cursor-pointer"
                title={t.input.clearInput}
                aria-label={t.input.clearInput}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Bottom toolbar: mode on the left, attach / voice / send on the right */}
          <div className="relative z-10 mt-1.5 flex items-center justify-between gap-2 px-0.5">
            {/* Mode & Language Dropdown Selectors */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <ModeDropdown />
            </div>

            {/* Right Action Tools */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Character counter (only when longer than 200 chars) */}
              {value.length > 200 && (
                <span className="text-[10px] font-mono text-stone-500 mr-1 select-none">
                  {value.length}/{MAX_LENGTH}
                </span>
              )}

              {/* Image upload hidden file input */}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />

              {/* Attach button */}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-stone-400 hover:text-gold hover:bg-raised transition-colors cursor-pointer"
                title={t.input.attachImages}
                aria-label={t.input.attachImages}
              >
                <Paperclip className="h-4 w-4" />
              </button>

              {/* Voice input button */}
              {speech.supported && (
                <button
                  type="button"
                  onClick={speech.listening ? speech.stop : speech.start}
                  className={cn(
                    "flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl transition-colors cursor-pointer",
                    speech.listening
                      ? "bg-rose-500/20 text-rose-400 animate-pulse"
                      : "text-stone-400 hover:text-gold hover:bg-raised",
                  )}
                  title={speech.listening ? t.input.stopListening : t.input.voiceInput}
                  aria-label={speech.listening ? t.input.stopListening : t.input.voiceInput}
                >
                  {speech.listening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              )}

              {/* Main Golden Circular Send Button */}
              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-amber-600 text-white shadow-md shadow-amber-600/30 hover:bg-amber-500 transition-all cursor-pointer"
                  title={t.input.stopGenerating}
                  aria-label={t.input.stopGenerating}
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!value.trim() && attachments.length === 0}
                  className={cn(
                    "flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-all duration-200 shadow-md cursor-pointer",
                    value.trim() || attachments.length > 0
                      ? "bg-gradient-to-br from-[#F5D77F] via-[#D4AF37] to-[#996515] text-black font-bold shadow-gold/25 hover:scale-105 active:scale-95"
                      : "bg-raised text-stone-500 cursor-not-allowed border border-line-strong",
                  )}
                  title={t.input.sendMessage}
                  aria-label={t.input.sendMessage}
                >
                  <Send className="h-4 w-4 ml-0.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer Hint */}
        <p className="mt-1.5 hidden sm:block text-center font-khmer text-xs text-stone-400 select-none">
          {t.input.shortcuts}
        </p>
      </div>
    </div>
  );
}
