import { memo, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useSelector } from "react-redux";
import { ArrowUpRight, ChevronDown, RefreshCw, Sparkles } from "lucide-react";
import { cn } from "../../lib/utils";
import { useTranslation } from "../../i18n/useTranslation";
import type { RootState } from "../../store";
import type { Message } from "../../types/chat";
import { FOLLOW_UP_ICONS, QUICK_ACTION_ICONS, quickActionPrompt } from "./catalog";
import { SUGGESTION_LANGUAGES, type QuickActionId, type SuggestionLanguage, type SuggestionSendOptions } from "./types";
import { useChatSuggestions, type SuggestionsTarget } from "./useChatSuggestions";

interface ChatSuggestionsProps {
  messages: Message[];
  isStreaming: boolean;
  generationError: string | null;
  generationStopped: boolean;
  /** Sends a message like the composer does. */
  onSend: (text: string, opts?: SuggestionSendOptions) => void;
}

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-offset-1 focus-visible:ring-offset-basalt";
const KHMER_SCRIPT_RE = /[\u1780-\u17ff]/;

/**
 * Quick actions and follow-up questions under the latest finished reply. They appear once the
 * reply is complete, disappear as soon as the next message is sent, and never hold up the chat:
 * if they can't be made, the chat carries on as before.
 */
export default memo(function ChatSuggestions({ messages, isStreaming, generationError, generationStopped, onSend }: ChatSuggestionsProps) {
  const sessionId = useSelector((s: RootState) => s.chat.sessionId);
  const replyLanguage = useSelector((s: RootState) => s.chat.replyLanguage || "auto");
  const ragDocsSelected = useSelector((s: RootState) => s.documents.selected.length > 0);

  const last = messages.at(-1);
  const previous = messages.at(-2);
  const finished =
    !isStreaming && !generationError && !generationStopped && !!sessionId &&
    last?.role === "assistant" && !!last.content.trim() && previous?.role === "user";
  const replyKey = finished && last ? String(last.timestamp) : null;
  const userMessage = previous?.content ?? "";
  const hasDocuments = ragDocsSelected || messages.some((m) => (m.documents?.length ?? 0) > 0);
  const hasImages = messages.some((m) => (m.images?.length ?? 0) > 0);
  // The latest images sent in this conversation, when the page still has them (not just
  // "[Attachment 1]" placeholders): "Extract text" sends them again so they can be read.
  const latestImages = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const images = (messages[i].images ?? []).filter((src) => src.startsWith("data:image/"));
      if (messages[i].role === "user" && images.length > 0) return images;
    }
    return [];
  }, [messages]);

  const target = useMemo<SuggestionsTarget | null>(() => {
    if (!replyKey || !sessionId) return null;
    return {
      sessionId,
      userMessage,
      replyKey,
      replyLanguage,
      context: [...(hasDocuments ? ["documents" as const] : []), ...(hasImages ? ["images" as const] : [])],
    };
  }, [replyKey, sessionId, userMessage, replyLanguage, hasDocuments, hasImages]);

  const { status, data, limitReached, refresh, retry } = useChatSuggestions(target);

  // One message per reply: the suggestions go away as soon as it's sent.
  const [sentFor, setSentFor] = useState<string | null>(null);
  const turnKey = target ? `${target.sessionId}|${target.replyKey}` : null;
  const sent = sentFor !== null && sentFor === turnKey;
  const send = (text: string, opts?: SuggestionSendOptions) => {
    if (sent || !turnKey || !text.trim()) return;
    setSentFor(turnKey);
    onSend(text, opts);
  };

  if (!target || status === "idle" || status === "hidden") return null;
  return (
    <div className="mt-2 space-y-2.5 border-t border-line/70 pt-3" data-testid="chat-suggestions">
      {status !== "error" && (
        <QuickActions
          trailing={
            // Refresh sits at the end of the chips row instead of taking a line of its own.
            status !== "loading" && !limitReached && (data?.follow_up_questions?.length ?? 0) > 0 ? (
              <RefreshButton refreshing={status === "refreshing"} disabled={sent} onClick={refresh} />
            ) : null
          }
          loading={status === "loading"}
          actions={(data?.quick_actions ?? []).filter((a) => a !== "extract_text" || latestImages.length > 0)}
          language={data?.language ?? "en"}
          disabled={sent}
          onAction={(action, targetLanguage) => {
            if (!data) return;
            if (action === "translate" && targetLanguage) {
              send(quickActionPrompt("translate", data.language, { target: targetLanguage }), { replyLanguage: targetLanguage });
            } else if (action === "extract_text") {
              send(quickActionPrompt("extract_text", data.language), { images: latestImages });
            } else {
              send(quickActionPrompt(action, data.language, { topic: data.topic }));
            }
          }}
        />
      )}
      <FollowUps
        status={status}
        data={data}
        limitReached={limitReached}
        disabled={sent}
        onAsk={(question) => send(question)}
        onRetry={retry}
      />
    </div>
  );
});

/* ─────────────────────────── Quick actions ─────────────────────────── */

function QuickActions({
  loading,
  actions,
  language,
  disabled,
  onAction,
  trailing,
}: {
  loading: boolean;
  actions: QuickActionId[];
  language: SuggestionLanguage;
  disabled: boolean;
  onAction: (action: QuickActionId, target?: SuggestionLanguage) => void;
  trailing?: ReactNode;
}) {
  const { t } = useTranslation();
  const ts = t.suggestions;
  if (!loading && actions.length === 0 && !trailing) return null;
  return (
    <section aria-label={ts.quickActionsTitle}>
      <div className="flex flex-wrap items-center gap-1.5">
        {loading
          ? [84, 96, 104, 88, 80].map((width, i) => (
              <span key={i} aria-hidden="true" className="h-9 rounded-full border border-line/60 bg-raised/70 motion-safe:animate-pulse sm:h-7" style={{ width }} />
            ))
          : actions.map((action) =>
              action === "translate" ? (
                <TranslateChip key={action} language={language} disabled={disabled} onPick={(target) => onAction("translate", target)} />
              ) : (
                <Chip key={action} action={action} disabled={disabled} onClick={() => onAction(action)} />
              ),
            )}
        {trailing && <span className="ml-auto">{trailing}</span>}
      </div>
    </section>
  );
}

const CHIP =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong/80 bg-surface/90 px-2.5 text-xs font-medium text-foreground shadow-sm " +
  "transition-all duration-150 hover:-translate-y-px hover:border-gold/55 hover:bg-gold/10 active:translate-y-0 " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 sm:min-h-7 " +
  FOCUS;

function Chip({
  action,
  disabled,
  onClick,
  trailing,
  className,
  ...rest
}: {
  action: QuickActionId;
  disabled: boolean;
  onClick: () => void;
  trailing?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const { t } = useTranslation();
  const Icon = QUICK_ACTION_ICONS[action];
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cn(CHIP, className)} {...rest}>
      <Icon className="h-3 w-3 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
      <span>{t.suggestions.actions[action]}</span>
      {trailing}
    </button>
  );
}

/** "Translate" asks which language first: the conversation's own language isn't offered. */
function TranslateChip({ language, disabled, onPick }: { language: SuggestionLanguage; disabled: boolean; onPick: (target: SuggestionLanguage) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <Chip
        action="translate"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={open ? "border-gold/60 bg-gold/10" : undefined}
        trailing={
          <ChevronDown
            className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-150", open && "rotate-180 text-amber-700 dark:text-gold")}
            aria-hidden="true"
          />
        }
      />
      {open && (
        <div
          id={menuId}
          role="group"
          aria-label={t.suggestions.translateTo}
          className="absolute bottom-full left-0 z-20 mb-1.5 w-max min-w-44 rounded-xl border border-line-strong bg-surface/95 p-1.5 shadow-xl backdrop-blur-md"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium tracking-wide text-muted-foreground">{t.suggestions.translateTo}</p>
          {SUGGESTION_LANGUAGES.filter((code) => code !== language).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setOpen(false);
                onPick(code);
              }}
              className={cn(
                "flex w-full min-h-11 cursor-pointer items-center rounded-lg px-2.5 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-gold/10 hover:text-amber-800 dark:hover:text-gold sm:min-h-8",
                FOCUS,
              )}
            >
              {t.suggestions.languageNames[code]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── Follow-up questions ─────────────────────────── */

function FollowUps({
  status,
  data,
  limitReached,
  disabled,
  onAsk,
  onRetry,
}: {
  status: "loading" | "ready" | "refreshing" | "error";
  data: ReturnType<typeof useChatSuggestions>["data"];
  limitReached: boolean;
  disabled: boolean;
  onAsk: (question: string) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const ts = t.suggestions;
  const questions = data?.follow_up_questions ?? [];
  const failed = status === "error" || (status !== "loading" && questions.length === 0);
  const refreshing = status === "refreshing";
  const khmer = data?.language === "km";

  return (
    <section aria-label={ts.followUpsTitle} aria-busy={status === "loading" || refreshing}>
      {status === "loading" ? (
        <div className="space-y-1.5" aria-label={ts.loading}>
          {[0, 1, 2].map((i) => (
            <div key={i} aria-hidden="true" className="flex items-center gap-2.5 rounded-lg border border-line/70 bg-surface/75 px-2.5 py-1.5">
              <span className="h-8 w-8 shrink-0 rounded-md bg-raised motion-safe:animate-pulse" />
              <span className="h-3 flex-1 rounded bg-raised motion-safe:animate-pulse" style={{ maxWidth: `${74 - i * 12}%` }} />
              <span className="h-6 w-6 shrink-0 rounded-md bg-raised/70 motion-safe:animate-pulse" />
            </div>
          ))}
        </div>
      ) : failed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/80 bg-surface/75 px-3.5 py-2.5 text-sm text-muted-foreground">
          <span>{ts.failed}</span>
          <button
            type="button"
            onClick={onRetry}
            className={cn(
              "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-gold/35 bg-gold/10 px-3 text-xs font-medium text-amber-800 transition-colors hover:bg-gold/20 dark:text-gold sm:min-h-7",
              FOCUS,
            )}
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            {ts.tryAgain}
          </button>
        </div>
      ) : (
        <ul className={cn("space-y-1.5 transition-opacity duration-200", refreshing && "opacity-55")}>
          {questions.map((q) => {
            const isKhmerQuestion = khmer || KHMER_SCRIPT_RE.test(q.question);
            return (
              <li key={q.id + q.question}>
                <button
                  type="button"
                  onClick={() => onAsk(q.question)}
                  disabled={disabled || refreshing}
                  aria-label={ts.askQuestion.replace("{question}", q.question)}
                  className={cn(
                    "group flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line/80 bg-surface/85 px-2.5 py-1.5 text-left",
                    "transition-all duration-150 hover:border-gold/50 hover:bg-raised/90 hover:shadow-sm active:scale-[0.998] disabled:cursor-not-allowed disabled:opacity-60",
                    FOCUS,
                  )}
                >
                  <Thumbnail url={q.image_url} icon={q.icon} />
                  <span
                    className={cn(
                      "min-w-0 flex-1 text-[13.5px] text-foreground/95 transition-colors group-hover:text-foreground",
                      isKhmerQuestion ? "font-khmer leading-[1.6]" : "leading-snug",
                    )}
                  >
                    {q.question}
                  </span>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-gold/15 group-hover:text-amber-700 dark:group-hover:text-gold">
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {limitReached && !failed && status !== "loading" && (
        <p className="mt-1.5 pl-0.5 text-xs text-muted-foreground/85">{ts.limitReached}</p>
      )}
    </section>
  );
}

/** The question's photo (Wikimedia Commons) or, without one, its icon: always the same size. */
function Thumbnail({ url, icon }: { url: string | null; icon: string }) {
  const [failed, setFailed] = useState(false);
  const box = "h-8 w-8 shrink-0 rounded-md";
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn(box, "bg-raised object-cover ring-1 ring-black/5 dark:ring-white/10")}
      />
    );
  }
  const Icon = FOLLOW_UP_ICONS[icon] ?? Sparkles;
  return (
    <span className={cn(box, "flex items-center justify-center border border-gold/20 bg-gold/[0.08] text-amber-700 transition-colors duration-150 group-hover:border-gold/40 group-hover:bg-gold/15 dark:text-gold")}>
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

/** New questions (and quick actions) for the same reply: a small round icon button. */
function RefreshButton({ refreshing, disabled, onClick }: { refreshing: boolean; disabled: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  const label = refreshing ? t.suggestions.refreshing : t.suggestions.refresh;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={refreshing || disabled}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 sm:h-7 sm:w-7",
        "hover:bg-gold/10 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:text-gold",
        FOCUS,
      )}
    >
      <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "motion-safe:animate-spin")} aria-hidden="true" />
    </button>
  );
}
