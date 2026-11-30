import { useEffect, useRef, useState, useCallback, type KeyboardEvent, type DragEvent } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import { Send, Square, X, Mic, MicOff, Paperclip, FileText, Newspaper, GraduationCap } from "lucide-react";
import { cn } from "../lib/utils";
import ModeDropdown from "../features/modes/ModeDropdown";
import { useTranslation } from "../i18n/useTranslation";
import {
  addAttachment,
  addWorkspaceDoc,
  MAX_MESSAGE_REFS,
  removeAttachment,
  removeWorkspaceDoc,
  sameRef,
  setWorkspaceDocs,
} from "../features/chat/chatSlice";
import DocPicker, { type DocPickerHandle } from "../features/workspace/DocPicker";
import MentionPicker, { type MentionPickerHandle } from "../features/chat/MentionPicker";
import { findMention } from "../features/chat/mention";
import type { MessageRef, RefKind } from "../types/chat";
import type { WorkspaceFile } from "../features/workspace/types";
import { fmt } from "../lib/route";
import type { RootState } from "../store";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";

const MAX_LENGTH = 4000;
// One line of 16px text plus padding; the box grows up to INPUT_MAX_HEIGHT, then scrolls.
const INPUT_MIN_HEIGHT = 32;
const INPUT_MAX_HEIGHT = 160;
const MAX_IMAGE_MB = 8;

const REF_ICONS: Record<RefKind, typeof FileText> = { doc: FileText, news: Newspaper, lesson: GraduationCap };

interface ChatInputProps {
  /** `docs`: Files documents to send with this message (picking a document sends at once). */
  onSend: (text: string, opts?: { docs?: { id: string; name: string }[] }) => void;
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

  // "@" opens the menu of documents, news and lessons to attach (Esc hides it for that "@").
  const mentionRef = useRef<MentionPickerHandle>(null);
  const [caret, setCaret] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const mention = pickerOpen ? null : findMention(value, caret);
  if (!mention && dismissedAt !== null) setDismissedAt(null);
  const mentionOpen = !!mention && mention.start !== dismissedAt;

  const placeCaret = (at: number) => {
    setCaret(at);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(at, at);
    });
  };

  /** Attach what was picked, and take the "@…" out of the text. */
  const pickRef = (item: MessageRef) => {
    if (!mention) return;
    if (workspaceDocs.length >= MAX_MESSAGE_REFS && !workspaceDocs.some((d) => sameRef(d, item))) {
      toast.error(fmt(t.input.mentionLimit, { n: MAX_MESSAGE_REFS }));
      return;
    }
    dispatch(addWorkspaceDoc(item));
    setValue(value.slice(0, mention.start) + value.slice(caret));
    placeCaret(mention.start);
  };

  /** Opening or leaving a list in the menu starts its search afresh: keep just the "@". */
  const resetMentionQuery = () => {
    if (!mention) return;
    setValue(value.slice(0, mention.start + 1) + value.slice(caret));
    placeCaret(mention.start + 1);
  };

  const pickDocument = (file: WorkspaceFile) => {
    setValue("");
    userTypedRef.current = false;
    onSend(fmt(t.input.summarizeDoc, { name: file.name }), { docs: [{ id: file.id, name: file.name }] });
  };

  useEffect(() => {
    const onAttachDoc = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; name?: string }>).detail;
      if (!detail?.id || !detail?.name) return;
      dispatch(setWorkspaceDocs([{ id: detail.id, name: detail.name }]));
      ref.current?.focus();
    };
    window.addEventListener("cambo-attach-doc", onAttachDoc);
    return () => window.removeEventListener("cambo-attach-doc", onAttachDoc);
  }, [dispatch]);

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
    // The document picker (or the "@" menu) gets the arrow keys, Enter and Escape while it is open.
    if (pickerOpen && !composingRef.current && pickerRef.current?.onKey(e)) return;
    if (mentionOpen && !composingRef.current && mentionRef.current?.onKey(e)) return;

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
    <div className="relative z-20 max-w-full px-3 pb-2.5 pt-1.5 sm:px-6 sm:pb-3">
      <div className="relative mx-auto max-w-[860px]">
        {pickerOpen && (
          <DocPicker
            ref={pickerRef}
            query={value.slice(1)}
            onPick={pickDocument}
            onResetQuery={() => setValue("/")}
            onClose={() => setValue("")}
          />
        )}
        {mentionOpen && mention && (
          <MentionPicker
            key={mention.start}
            ref={mentionRef}
            query={mention.query}
            onPick={pickRef}
            onResetQuery={resetMentionQuery}
            onClose={() => setDismissedAt(mention.start)}
          />
        )}

        {/* Main Input Composer Capsule with Khmer Heritage Styling */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "group relative flex flex-col rounded-[20px] border border-line-strong bg-surface px-2.5 py-2 sm:px-3 shadow-[0_4px_16px_rgba(0,0,0,0.07)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.2)] transition-colors",
            "focus-within:border-[#DFB646]/80 focus-within:ring-1 focus-within:ring-[#DFB646]/30",
            dragOver && "border-gold ring-2 ring-gold/50 bg-gold/10",
          )}
        >
          {/* Documents, news stories and lessons the next message is about */}
          {workspaceDocs.length > 0 && (
            <div className="z-10 mb-2 flex flex-wrap items-center gap-2 px-1 pt-0.5">
              <span className="font-khmer text-[11px] text-stone-500">{t.input.askingAbout}</span>
              {workspaceDocs.map((doc) => {
                const kind = doc.kind ?? "doc";
                const Icon = REF_ICONS[kind];
                const kindName = kind === "news" ? t.input.mentionKindNews : kind === "lesson" ? t.input.mentionKindLesson : t.input.mentionKindDoc;
                return (
                <span key={`${kind}:${doc.id}`} title={`${kindName}: ${doc.name}`} className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 py-1 pl-2 pr-1 text-xs text-gold">
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-label={kindName} />
                  <span className="truncate font-khmer">{doc.name}</span>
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
                );
              })}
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
                setCaret(e.target.selectionStart ?? e.target.value.length);
                userTypedRef.current = true;
              }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onCompositionStart={() => (composingRef.current = true)}
              onCompositionEnd={() => (composingRef.current = false)}
              placeholder={t.input.placeholder}
              disabled={disabled}
              rows={1}
              maxLength={MAX_LENGTH}
              aria-label={t.input.placeholder}
              aria-describedby="chat-input-shortcuts"
              title={t.input.shortcuts}
              style={{ minHeight: `${INPUT_MIN_HEIGHT}px`, overflowY: "hidden" }}
              className="chat-copy w-full resize-none bg-transparent text-base leading-relaxed text-stone-900 dark:text-[#F5F3EA] placeholder:text-stone-500 dark:placeholder:text-[#A3AA9E] focus:outline-none scrollbar-thin py-0.5"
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
                className="shrink-0 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title={t.input.clearInput}
                aria-label={t.input.clearInput}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Bottom toolbar: mode on the left, attach / voice / send on the right */}
          <div className="relative z-10 mt-0.5 flex items-center justify-between gap-2 px-0.5">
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
                className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-stone-600 dark:text-stone-400 hover:text-amber-700 dark:hover:text-gold hover:bg-raised transition-colors cursor-pointer"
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
                    "flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl transition-colors cursor-pointer",
                    speech.listening
                      ? "bg-rose-500/20 text-rose-500 dark:text-rose-400 animate-pulse"
                      : "text-stone-600 dark:text-stone-400 hover:text-amber-700 dark:hover:text-gold hover:bg-raised",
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
                  className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-[#DFB646] text-[#111510] hover:brightness-110 transition-colors cursor-pointer"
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
                    "flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                    value.trim() || attachments.length > 0
                      ? "bg-[#DFB646] text-[#111510] font-bold hover:brightness-110 active:scale-95"
                      : "bg-raised text-stone-400 dark:text-stone-500 cursor-not-allowed border border-line-strong",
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

        {/* Keyboard hint: a tooltip on the box (title) and read out by screen readers, instead of a line of its own */}
        <span id="chat-input-shortcuts" className="sr-only">{t.input.shortcuts}</span>
      </div>
    </div>
  );
}
