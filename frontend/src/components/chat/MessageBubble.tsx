import { memo, useMemo } from "react";
import { AlertTriangle, BookOpen, FileText, GraduationCap, Newspaper, RotateCcw } from "lucide-react";
import { cn, formatTime, preprocessLaTeX } from "../../lib/utils";
import { navigate } from "../../lib/route";
import type { Message } from "../../types/chat";
import type { AiProvider } from "../../features/provider/providerSlice";
import type { ChatState } from "../../features/chat/chatSlice";
import PinButton from "../../features/pin/PinButton";
import { GeneratedDocCard, parseGeneratedDoc } from "../GeneratedDocCard";
import { MarkdownContent } from "./MarkdownContent";
import { UserImageGallery } from "./UserImageGallery";
import { formatToolName, getToolIcon } from "./toolCalls";
import { CopyButton, FeedbackButtons, RegenerateButton, ShareResponseButton } from "./MessageActions";
import { SpeakButton } from "./SpeakButton";
import { useTranslation } from "../../i18n/useTranslation";

export const MessageBubble = memo(function MessageBubble({
  message,
  isLast,
  isStreaming,
  processingStage,
  generationError,
  generationStopped,
  onRetry,
  onRegenerate,
  messageIndex,
  onOpenImageGallery,
}: {
  message: Message;
  isLast: boolean;
  isStreaming: boolean;
  processingStage: ChatState["processingStage"];
  generationError: string | null;
  generationStopped: boolean;
  onRetry: () => void;
  /** Set on the latest finished reply: answer the same message again. */
  onRegenerate?: () => void;
  messageIndex: number;
  provider?: AiProvider;
  onOpenImageGallery: (images: string[], index: number) => void;
}) {
  const { t } = useTranslation();
  const isUser = message.role === "user";
  const { cleanContent, docMeta } = parseGeneratedDoc(message.content || "");
  const formattedContent = useMemo(
    () => preprocessLaTeX(cleanContent),
    [cleanContent],
  );
  const isEmpty = !cleanContent && !docMeta;
  const stageLabel = ({
    thinking: t.message.thinking,
    preparing: t.message.preparing,
    reading_document: t.message.readingDocument,
    searching: t.message.searching,
    analyzing_document: t.message.analyzingDocument,
    generating: t.message.generating,
  } as const)[processingStage ?? "thinking"];
  const hasError =
    !isUser && cleanContent.includes("quota") && /⚠️|❌/.test(cleanContent);

  return (
    <div
      className={cn(
        "group flex w-full gap-2.5 sm:gap-3",
        isUser ? "justify-end" : "justify-start",
      )}
      style={isUser ? { animationDelay: `${Math.min(messageIndex * 30, 300)}ms` } : undefined}
    >
      {/* Bubble Container: Assistant fills available width of centered container, User hugs right */}
      <div
        className={cn(
          "flex flex-col gap-1.5 min-w-0",
          isUser
            ? "max-w-[88%] sm:max-w-[75%] md:max-w-[68%] items-end"
            : "flex-1 w-full items-start",
        )}
      >
        {/* Header Metadata — user messages only. Replies carry no logo or name (the answer
            speaks for itself); their time sits in the action row below instead. */}
        {isUser && (
          <div className="flex flex-row-reverse items-center gap-2 px-1 font-sans text-[11px] text-[#A3AA9E]">
            <time
              dateTime={message.timestamp}
              className="tabular-nums text-xs text-stone-500 dark:text-stone-400 font-sans"
            >
              {formatTime(message.timestamp)}
            </time>
          </div>
        )}

        {/* Message Body Card */}
        <div
          className={cn(
            "relative text-[15px] leading-[1.75] break-words [overflow-wrap:anywhere]",
            isUser
              ? "chat-copy w-fit rounded-2xl rounded-tr-md bg-[#EEF0EC] dark:bg-[#292F25] border border-line/70 dark:border-transparent px-4 py-2.5 text-left text-stone-900 dark:text-[#F5F3EA]"
              : "w-full py-1 text-stone-900 dark:text-[#F5F3EA]",
            hasError &&
              "border border-destructive/40 bg-destructive/10 text-destructive p-3 rounded-xl",
            !isUser && isEmpty && isStreaming && "!w-fit min-w-48 py-2",
          )}
        >

          {hasError && (
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>{t.message.serviceNotice}</span>
            </div>
          )}

          {/* Documents, news stories and lessons sent with this message (they stay in the chat's context) */}
          {isUser && message.documents && message.documents.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {message.documents.map((doc) => {
                const kind = doc.kind ?? "doc";
                const Icon = kind === "news" ? Newspaper : kind === "lesson" ? GraduationCap : FileText;
                const chip = "inline-flex max-w-[16rem] items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-2 py-1 font-khmer text-xs font-medium text-amber-800 dark:text-gold";
                const inner = (
                  <>
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{doc.name}</span>
                  </>
                );
                // A document opens in the editor and a lesson's major in Learning; a news story just shows.
                if (kind === "news") {
                  return <span key={`news:${doc.id}`} title={doc.name} className={chip}>{inner}</span>;
                }
                return (
                  <button
                    key={`${kind}:${doc.id}`}
                    type="button"
                    onClick={() => navigate(kind === "lesson" ? { name: "learn", major: doc.id.split("/")[0] } : { name: "edit", fileId: doc.id })}
                    title={doc.name}
                    className={`${chip} transition-colors hover:bg-gold/20 cursor-pointer`}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          )}

          {/* User Image Attachments Gallery */}
          {isUser && message.images && message.images.length > 0 && (
            <div className="mb-3">
              <UserImageGallery
                images={message.images}
                onOpen={(idx) => onOpenImageGallery(message.images!, idx)}
              />
            </div>
          )}

          {isUser ? (
            message.content ? (
              <p className="whitespace-pre-wrap leading-[1.75] text-stone-900 dark:text-stone-100 font-normal text-left text-[15px] sm:text-[16px] select-text">
                {message.content}
              </p>
            ) : null
          ) : isEmpty && isStreaming ? (
            <div className="flex min-h-9 items-center gap-3" role="status" aria-live="polite">
              <span className="flex items-center gap-1.5" aria-hidden="true">
                <span className="sastra-thinking-dot" />
                <span className="sastra-thinking-dot [animation-delay:160ms]" />
                <span className="sastra-thinking-dot [animation-delay:320ms]" />
              </span>
              <span className="font-khmer text-[13px] text-stone-600 dark:text-[#A3AA9E]">{stageLabel}</span>
            </div>
          ) : (
            <div className="markdown text-stone-900 dark:text-stone-100 text-[15.5px] sm:text-[16px]">
              {cleanContent && (
                <MarkdownContent content={formattedContent} />
              )}
              {docMeta && <GeneratedDocCard doc={docMeta} />}
              {isLast && isStreaming && (
                <span
                  className="ml-1 inline-block h-2 w-2 rounded-full bg-[#DFB646] motion-safe:animate-pulse"
                  aria-hidden="true"
                />
              )}
            </div>
          )}
        </div>

        {!isUser && isLast && (generationError || generationStopped) && <div className="flex flex-wrap items-center gap-2 px-1 text-xs" role={generationError ? "alert" : "status"}>
          <span className={generationError ? "text-[#EF6464]" : "text-[#A3AA9E]"}>{generationError || t.message.stopped}</span>
          <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-amber-700 dark:text-[#DFB646] hover:bg-raised" title={t.message.retry}><RotateCcw className="h-3.5 w-3.5" />{t.message.retry}</button>
        </div>}

        {/* Assistant Tool Calls */}
        {!isUser &&
        (message.tool_calls?.length || message.citations?.length) ? (
          <div className="mt-1 flex flex-col gap-1.5 w-full">
            {message.tool_calls?.map((tc, i) => {
              const ToolIcon = getToolIcon(tc.name);
              return (
                <div
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl border border-line-strong/80 bg-surface/80 px-3.5 py-2 text-xs shadow-xs"
                >
                  <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-gold/10 text-gold">
                    <ToolIcon className="h-3 w-3" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-stone-800 dark:text-stone-200">
                        {formatToolName(tc.name)}
                      </span>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                        {Object.keys(tc.args || {}).length > 0
                          ? `(${Object.entries(tc.args)
                              .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
                              .join(", ")})`
                          : ""}
                      </span>
                    </div>
                    {tc.result_preview && (
                      <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-400 line-clamp-2 bg-raised dark:bg-black/60 rounded p-1.5 font-mono">
                        {tc.result_preview}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Citations block */}
            {message.citations && message.citations.length > 0 && (
              <details className="group/cit rounded-xl border border-line-strong/80 bg-surface/60 px-3.5 py-2 text-xs shadow-xs">
                <summary className="cursor-pointer font-semibold text-stone-800 dark:text-stone-200 hover:text-amber-700 dark:hover:text-gold transition-colors list-none flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-amber-700 dark:text-gold" />
                    <span>
                      {message.citations.length} Grounded Source
                      {message.citations.length > 1 ? "s" : ""}
                    </span>
                  </span>
                  <span className="text-[10px] text-stone-500 dark:text-stone-400">
                    View details
                  </span>
                </summary>
                <div className="mt-2 space-y-2 pt-2 border-t border-line-strong/50">
                  {message.citations.map((c, i) => (
                    <div
                      key={c.chunk_id ?? i}
                      className="rounded-lg bg-raised/70 dark:bg-black/60 p-2 text-[11px] border border-line-strong/50"
                    >
                      <span className="font-bold text-amber-700 dark:text-gold block mb-0.5">
                        {c.source}
                      </span>
                      <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                        {c.snippet}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ) : null}

        {/* Live streaming dots */}
        {/* Message Action Toolbar */}
        {!isEmpty && !(isLast && isStreaming) && (
          <div
            className={cn(
              "flex items-center gap-1 text-stone-500 dark:text-stone-400 transition-opacity duration-200 opacity-80 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 px-1",
              isUser ? "flex-row-reverse" : "flex-row",
            )}
          >
            <CopyButton text={message.content} />
            {!isUser && (
              <>
                <FeedbackButtons messageId={message.timestamp || message.content.slice(0, 32)} />
                <SpeakButton messageId={message.timestamp || message.content.slice(0, 32)} text={message.content} />
                {onRegenerate && <RegenerateButton onClick={onRegenerate} label={t.message.regenerate} />}
                <PinButton message={message} />
                <ShareResponseButton text={cleanContent} />
                <time dateTime={message.timestamp} className="ml-1.5 tabular-nums text-xs font-sans">
                  {formatTime(message.timestamp)}
                </time>
              </>
            )}
          </div>
        )}
      </div>

    </div>
  );
});
