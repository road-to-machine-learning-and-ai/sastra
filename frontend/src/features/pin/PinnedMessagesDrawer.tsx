import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Pin, X, Trash2, Copy, Check, ChevronDown, ChevronUp } from "lucide-react";
import { removePin } from "./pinSlice";
import { cn, formatTime } from "../../lib/utils";
import type { RootState } from "../../store";
import { useTranslation } from "../../i18n/useTranslation";
import { toast } from "react-hot-toast";
import { MarkdownContent } from "../../components/chat/MarkdownContent";

interface PinnedMessagesDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function PinnedMessagesDrawer({
  open,
  onClose,
}: PinnedMessagesDrawerProps) {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const pinned = useSelector((s: RootState) => s.pin.pinned);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "relative z-10 flex h-full w-full max-w-md flex-col border-l border-line bg-panel shadow-2xl animate-slide-in",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5 bg-surface/60">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/40 bg-gold/15 text-amber-700 dark:text-gold">
              <Pin className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-heading text-sm font-semibold text-stone-900 dark:text-stone-100">
                {t.bookmarksModal.title}
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {t.bookmarksModal.subtitle} ({pinned.length})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 dark:text-stone-400 transition-colors hover:bg-raised hover:text-amber-700 dark:hover:text-gold cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 scrollbar-thin space-y-3">
          {pinned.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-stone-500 dark:text-stone-400">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-surface text-amber-700/60 dark:text-gold/60 mb-3">
                <Pin className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
                {t.bookmarksModal.noPins}
              </p>
            </div>
          ) : (
            pinned.map((m) => {
              const isOpen = !!expanded[m.timestamp];
              const isLong = m.content.length > 260 || m.content.split("\n").length > 5;
              const isCopied = copiedId === m.timestamp;
              return (
                <div
                  key={m.timestamp}
                  className="group relative rounded-xl border border-line bg-surface p-3.5 transition-all hover:border-gold/40"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-gold/30 bg-gold/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-gold">
                      {m.role === "user" ? "You" : "SASTRA AI"}
                    </span>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      {formatTime(m.timestamp)}
                    </span>
                  </div>
                  <div
                    className={cn(
                      "text-xs text-stone-800 dark:text-stone-200 leading-relaxed overflow-hidden [&_p]:text-[13px] [&_p]:my-1.5 [&_h1]:text-sm [&_h2]:text-sm [&_h3]:text-[13px] [&_h3]:my-1.5 [&_pre]:my-2 [&_pre]:text-xs [&_ul]:my-1.5 [&_li]:text-[13px]",
                      !isOpen && isLong && "max-h-36 [mask-image:linear-gradient(to_bottom,black_70%,transparent_100%)]",
                    )}
                  >
                    <MarkdownContent content={m.content} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-line/70">
                    <div>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => setExpanded((prev) => ({ ...prev, [m.timestamp]: !isOpen }))}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-amber-700 dark:text-gold/90 hover:bg-raised hover:text-amber-800 dark:hover:text-gold transition-colors cursor-pointer"
                        >
                          {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          {isOpen ? "Show less" : "Show more"}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(m.content);
                          setCopiedId(m.timestamp);
                          window.setTimeout(() => setCopiedId((curr) => (curr === m.timestamp ? null : curr)), 1500);
                          toast.success(t.common.copied);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-panel px-2.5 py-1 text-[11px] font-medium text-stone-700 dark:text-stone-300 transition-colors hover:border-gold/40 hover:bg-raised hover:text-stone-950 dark:hover:text-stone-100 cursor-pointer"
                        title={t.common.copy}
                      >
                        {isCopied ? <Check className="h-3 w-3 text-emerald-500 dark:text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        {t.common.copy}
                      </button>
                      <button
                        type="button"
                        onClick={() => dispatch(removePin(m.timestamp))}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 transition-colors hover:bg-rose-500/20 cursor-pointer"
                        title={t.common.delete}
                      >
                        <Trash2 className="h-3 w-3" />
                        {t.common.delete}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
