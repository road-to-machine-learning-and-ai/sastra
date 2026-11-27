import { memo, useMemo } from "react";
import { useSelector } from "react-redux";
import { AlertTriangle, BookOpen, Sparkles } from "lucide-react";
import { cn, formatTime, preprocessLaTeX } from "../../lib/utils";
import type { Message } from "../../types/chat";
import type { AiProvider } from "../../features/provider/providerSlice";
import type { RootState } from "../../store";
import PinButton from "../../features/pin/PinButton";
import { parseGeneratedDoc, GeneratedDocCard } from "../GeneratedDocCard";
import { ExportDocButton } from "../../features/documents/ExportDocButton";
import { KhmerProfileAvatar } from "../KhmerProfileAvatar";
import { MarkdownContent } from "./MarkdownContent";
import { UserImageGallery } from "./UserImageGallery";
import { formatToolName, getToolIcon } from "./toolCalls";
import { CopyButton, FeedbackButtons } from "./MessageActions";
import { SpeakButton } from "./SpeakButton";
import { useTranslation } from "../../i18n/useTranslation";

export const MessageBubble = memo(function MessageBubble({
  message,
  isLast,
  isStreaming,
  messageIndex,
  onOpenImageGallery,
}: {
  message: Message;
  isLast: boolean;
  isStreaming: boolean;
  messageIndex: number;
  provider?: AiProvider;
  onOpenImageGallery: (images: string[], index: number) => void;
}) {
  const currentUser = useSelector((s: RootState) => s.auth.user);
  const { t } = useTranslation();
  const isUser = message.role === "user";
  const { cleanContent, docMeta } = parseGeneratedDoc(message.content || "");
  const formattedContent = useMemo(
    () => preprocessLaTeX(cleanContent),
    [cleanContent],
  );
  const isEmpty = !cleanContent && !docMeta;
  const isLoading = isLast && !isUser && isStreaming && !isEmpty;
  const hasError =
    !isUser && cleanContent.includes("quota") && /⚠️|❌/.test(cleanContent);

  return (
    <div
      className={cn(
        "group flex w-full gap-3 sm:gap-4",
        isUser ? "justify-end animate-slide-in" : "justify-start",
      )}
      style={isUser ? { animationDelay: `${Math.min(messageIndex * 30, 300)}ms` } : undefined}
    >
      {/* Assistant Avatar on Left with Authentic Khmer Medallion Art */}
      {!isUser && (
        <KhmerProfileAvatar
          isAi={true}
          size="sm"
          glow={true}
          className="mt-0.5"
        />
      )}

      {/* Bubble Container: Assistant fills available width of centered container, User hugs right */}
      <div
        className={cn(
          "flex flex-col gap-1.5 min-w-0",
          isUser
            ? "max-w-[85%] sm:max-w-[75%] md:max-w-[68%] items-end"
            : "flex-1 w-full items-start",
        )}
      >
        {/* Header Metadata */}
        <div
          className={cn(
            "flex items-center gap-2 text-xs text-stone-400 px-1 font-sans",
            isUser ? "flex-row-reverse" : "flex-row",
          )}
        >
          {!isUser && (
            <>
              <span className="font-heading font-semibold text-[13px] text-stone-200">Sastra AI</span>
              <span aria-hidden className="opacity-40">·</span>
            </>
          )}
          <time
            dateTime={message.timestamp}
            className="tabular-nums text-xs text-stone-400 font-sans"
          >
            {formatTime(message.timestamp)}
          </time>
        </div>

        {/* Message Body Card */}
        <div
          className={cn(
            "relative text-[14.5px] sm:text-[15.5px] leading-[1.8] break-words [overflow-wrap:anywhere]",
            isUser
              ? "w-fit rounded-2xl sm:rounded-3xl rounded-tr-sm sm:rounded-tr-md border border-amber-500/30 dark:border-gold/35 bg-gradient-to-br from-line/90 via-raised/85 to-surface/90 backdrop-blur-xl px-4 py-3 sm:px-5 sm:py-3.5 font-khmer text-left shadow-lg shadow-black/40 text-stone-100 transition-all"
              : "w-full rounded-2xl rounded-tl-md border border-line/70 bg-surface/85 backdrop-blur-md px-4 py-3 sm:px-6 sm:py-4 shadow-lg shadow-black/20 text-stone-100",
            hasError &&
              "border border-destructive/40 bg-destructive/10 text-destructive p-3 rounded-xl",
          )}
        >

          {hasError && (
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>{t.message.serviceNotice}</span>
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
              <p className="whitespace-pre-wrap leading-[1.8] text-stone-100 font-normal text-left text-[14.5px] sm:text-[15.5px] font-khmer select-text">
                {message.content}
              </p>
            ) : null
          ) : isEmpty && isStreaming ? (
            <div className="space-y-3.5 py-2 animate-fade-in">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-amber-600 dark:text-gold">
                <Sparkles
                  className="h-4 w-4 animate-spin text-amber-600 dark:text-gold"
                  style={{ animationDuration: "3s" }}
                />
                <span className="font-khmer font-medium text-stone-200 text-[13px]">
                  {t.message.thinking}
                </span>
              </div>
              <div className="space-y-2 pt-1">
                <div className="h-3 w-11/12 rounded-full bg-gradient-to-r from-amber-500/20 via-amber-500/40 to-amber-500/10 dark:from-gold/20 dark:via-gold/40 dark:to-gold/10 animate-pulse" />
                <div
                  className="h-3 w-4/5 rounded-full bg-gradient-to-r from-amber-500/20 via-amber-500/40 to-amber-500/10 dark:from-gold/20 dark:via-gold/40 dark:to-gold/10 animate-pulse"
                  style={{ animationDelay: "0.2s" }}
                />
                <div
                  className="h-3 w-3/5 rounded-full bg-gradient-to-r from-amber-500/20 via-amber-500/40 to-amber-500/10 dark:from-gold/20 dark:via-gold/40 dark:to-gold/10 animate-pulse"
                  style={{ animationDelay: "0.4s" }}
                />
              </div>
            </div>
          ) : (
            <div className="markdown text-stone-900 dark:text-stone-100 leading-[1.85] font-khmer text-[15.5px] sm:text-[16.5px]">
              {docMeta && <GeneratedDocCard doc={docMeta} />}
              {cleanContent && (
                <MarkdownContent content={formattedContent} />
              )}
              {isLast && isStreaming && (
                <span
                  className="inline-block h-3.5 w-1.5 ml-1 translate-y-0.5 rounded-full bg-gold animate-blink"
                  aria-hidden="true"
                />
              )}
            </div>
          )}
        </div>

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
                      <span className="font-bold text-stone-200">
                        {formatToolName(tc.name)}
                      </span>
                      <span className="text-[10px] text-stone-400 font-mono">
                        {Object.keys(tc.args || {}).length > 0
                          ? `(${Object.entries(tc.args)
                              .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
                              .join(", ")})`
                          : ""}
                      </span>
                    </div>
                    {tc.result_preview && (
                      <p className="mt-1 text-[11px] text-stone-400 line-clamp-2 bg-black/60 rounded p-1.5 font-mono">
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
                <summary className="cursor-pointer font-semibold text-stone-200 hover:text-gold transition-colors list-none flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-gold" />
                    <span>
                      {message.citations.length} Grounded Source
                      {message.citations.length > 1 ? "s" : ""}
                    </span>
                  </span>
                  <span className="text-[10px] text-stone-400">
                    View details
                  </span>
                </summary>
                <div className="mt-2 space-y-2 pt-2 border-t border-line-strong/50">
                  {message.citations.map((c, i) => (
                    <div
                      key={c.chunk_id ?? i}
                      className="rounded-lg bg-black/60 p-2 text-[11px] border border-line-strong/50"
                    >
                      <span className="font-bold text-gold block mb-0.5">
                        {c.source}
                      </span>
                      <p className="text-stone-300 leading-relaxed">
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
        {isLoading && (
          <div className="flex items-center gap-1 px-2 py-1" aria-hidden="true">
            <span className="h-1.5 w-1.5 rounded-full bg-gold animate-streaming-dot" />
            <span className="h-1.5 w-1.5 rounded-full bg-gold animate-streaming-dot" />
            <span className="h-1.5 w-1.5 rounded-full bg-gold animate-streaming-dot" />
          </div>
        )}

        {/* Message Action Toolbar */}
        {!isEmpty && (
          <div
            className={cn(
              "flex items-center gap-1 text-stone-400 transition-opacity duration-200 opacity-80 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 px-1",
              isUser ? "flex-row-reverse" : "flex-row",
            )}
          >
            <CopyButton text={message.content} />
            {!isUser && (
              <>
                <SpeakButton messageId={message.timestamp || message.content.slice(0, 32)} text={message.content} />
                <ExportDocButton content={cleanContent} />
                <PinButton message={message} />
                <FeedbackButtons />
              </>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <KhmerProfileAvatar
          name={currentUser?.name || "You"}
          avatar={currentUser?.avatar}
          size="sm"
          role={currentUser?.role as "admin" | "user"}
          showCrown={currentUser?.role === "admin"}
          glow={true}
          className="mt-0.5"
        />
      )}
    </div>
  );
});
