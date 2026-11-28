import { memo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Bookmark, FileText, FolderOpen, Settings, PanelLeftClose, Plus, X, Trash2, MessageSquare } from "lucide-react";
import { navigate, useRoute } from "../lib/route";
import { KbachLotus } from "./KhmerOrnaments";
import {
  deleteConversation,
  type SavedConversation,
} from "../features/conversations/conversationsSlice";
import {
  resetChat,
  setSessionId,
  addMessage,
  type ChatState,
} from "../features/chat/chatSlice";
import { cn, formatConversationDate } from "../lib/utils";
import type { RootState } from "../store";
import { useTranslation } from "../i18n/useTranslation";

interface SidebarProps {
  open: boolean;
  collapsed: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  onNewChat?: () => void;
  onOpenDocs: () => void;
  onOpenPins: () => void;
  onOpenSettings?: () => void;
}

const NAV_ITEM =
  "w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 md:py-2 text-[13px] font-medium text-stone-300 hover:bg-raised hover:text-stone-100 transition-colors text-left cursor-pointer";

const COUNT_BADGE = "rounded-full bg-gold/15 px-1.5 text-[11px] font-semibold text-gold tabular-nums";

export default memo(function Sidebar({
  open,
  collapsed,
  onClose,
  onToggleCollapse,
  onNewChat,
  onOpenDocs,
  onOpenPins,
  onOpenSettings,
}: SidebarProps) {
  const { t, locale } = useTranslation();
  const dispatch = useDispatch();
  const route = useRoute();
  const conversations = useSelector((s: RootState) => s.conversations.list);
  const activeSessionId = useSelector((s: { chat: ChatState }) => s.chat.sessionId);
  const pinnedCount = useSelector((s: RootState) => s.pin.pinned.length);
  const selectedDocsCount = useSelector((s: RootState) => s.documents.selected.length);

  const handleSelectConversation = (conv: SavedConversation) => {
    dispatch(resetChat());
    if (conv.sessionId) {
      dispatch(setSessionId(conv.sessionId));
    }
    conv.messages.forEach((m) => dispatch(addMessage(m)));
    navigate({ name: "chat" });
    onClose();
  };

  const handleNewChatClick = () => {
    if (onNewChat) {
      onNewChat();
    } else {
      dispatch(resetChat());
    }
    onClose();
  };

  return (
    <>
      {/* Mobile overlay backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden animate-fade-in"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed md:relative inset-y-0 left-0 z-50 shrink-0 flex h-full flex-col bg-panel/95 backdrop-blur-xl shadow-2xl md:shadow-none select-none overflow-hidden",
          "transition-[width,transform,opacity] duration-300 ease-in-out",
          // Desktop collapse animation:
          collapsed
            ? "md:w-0 md:opacity-0 md:pointer-events-none md:border-r-0"
            : "md:w-72 md:opacity-100 md:pointer-events-auto md:border-r md:border-line",
          // Mobile drawer slide animation:
          "w-72 max-w-[85vw]",
          open
            ? "translate-x-0 opacity-100 pointer-events-auto border-r border-line"
            : "-translate-x-full md:translate-x-0 opacity-0 md:opacity-100 pointer-events-none md:pointer-events-auto border-r-0 md:border-r md:border-line",
        )}
        aria-label="Sidebar"
      >
        <div className="flex h-full w-72 min-w-[18rem] max-w-[85vw] flex-col p-3.5 shrink-0 overflow-hidden">
          {/* ── Brand ── */}
          <div className="flex items-center justify-between shrink-0 pb-3 border-b border-line">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-raised via-raised to-panel shadow-md border border-gold/50 p-1 overflow-hidden shrink-0">
                <img src="/images/khmer-assets/khmer-medallion-lotus-4.webp" alt="" className="h-full w-full object-contain" />
              </div>
              <div className="flex flex-col">
                <span className="font-heading font-bold text-base text-gold leading-none">Sastra AI</span>
                <span className="font-khmer text-xs text-gold/75 mt-1 leading-none">{t.common.tagline}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface/90 text-gold/80 hover:text-gold transition-colors"
              aria-label={t.nav.collapseSidebar}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* ── Collapse + New chat ── */}
          <div className="mt-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl border border-line-strong bg-surface/90 text-gold/80 hover:text-gold hover:border-gold/60 hover:bg-raised transition-colors shrink-0"
              title={t.nav.collapseSidebar}
              aria-label={t.nav.collapseSidebar}
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleNewChatClick}
              className="flex flex-1 items-center justify-center gap-2 h-10 md:h-9 rounded-xl border border-gold/50 bg-gold/10 px-3 text-[13px] font-semibold text-gold hover:border-gold/80 hover:bg-gold/20 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>{t.nav.newChat}</span>
            </button>
          </div>

          {/* ── Navigation ── */}
          <nav className="mt-3 space-y-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigate({ name: "files" });
                onClose();
              }}
              aria-current={route.name === "files" ? "page" : undefined}
              className={cn(NAV_ITEM, route.name === "files" && "bg-gold/10 text-gold ring-1 ring-inset ring-gold/40")}
            >
              <span className="flex items-center gap-3">
                <FolderOpen className={cn("h-4 w-4 shrink-0", route.name === "files" ? "text-gold" : "text-stone-400")} />
                <span>{t.files.navMyFiles}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenPins();
                onClose();
              }}
              className={NAV_ITEM}
            >
              <span className="flex items-center gap-3">
                <Bookmark className="h-4 w-4 text-stone-400 shrink-0" />
                <span>{t.nav.bookmarks}</span>
              </span>
              {pinnedCount > 0 && <span className={COUNT_BADGE}>{pinnedCount}</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenDocs();
                onClose();
              }}
              className={NAV_ITEM}
            >
              <span className="flex items-center gap-3">
                <FileText className="h-4 w-4 text-stone-400 shrink-0" />
                <span>{t.nav.documents}</span>
              </span>
              {selectedDocsCount > 0 && <span className={COUNT_BADGE}>{selectedDocsCount}</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenSettings) onOpenSettings();
                onClose();
              }}
              className={NAV_ITEM}
            >
              <span className="flex items-center gap-3">
                <Settings className="h-4 w-4 text-stone-400 shrink-0" />
                <span>{t.nav.settings}</span>
              </span>
            </button>
          </nav>

          {/* ── Recent conversations ── */}
          <section className="mt-3 pt-3 border-t border-line flex flex-col flex-1 min-h-0" aria-labelledby="recent-heading">
            <h2 id="recent-heading" className="px-3 mb-1.5 font-heading text-xs font-semibold text-stone-400">
              {t.nav.recent}
            </h2>

            {conversations.length === 0 ? (
              <div className="mx-1 mt-1 flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-6 text-center">
                <MessageSquare className="h-5 w-5 text-stone-500" aria-hidden="true" />
                <p className="font-khmer text-[13px] leading-relaxed text-stone-400">{t.nav.conversationsHint}</p>
              </div>
            ) : (
              <ul className="flex-1 overflow-y-auto scrollbar-thin space-y-0.5 pr-0.5 min-h-0">
                {conversations.map((conv) => {
                  const isActive = conv.sessionId === activeSessionId;
                  return (
                    <li key={conv.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => handleSelectConversation(conv)}
                        aria-current={isActive ? "true" : undefined}
                        className={cn(
                          "w-full flex flex-col gap-0.5 rounded-xl px-3 py-2 pr-10 text-left transition-colors",
                          isActive
                            ? "bg-gold/10 text-gold ring-1 ring-inset ring-gold/40"
                            : "text-stone-300 hover:bg-raised hover:text-stone-100",
                        )}
                      >
                        <span className="truncate font-khmer text-[13px] font-medium leading-snug">{conv.title}</span>
                        <span className="text-xs text-stone-500">{formatConversationDate(conv.createdAt, locale)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => dispatch(deleteConversation(conv.id))}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:text-rose-400 hover:bg-rose-500/10 transition-opacity md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
                        title={t.nav.deleteConversation}
                        aria-label={`${t.nav.deleteConversation}: ${conv.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* ── Proverb ── */}
          <footer className="mt-3 pt-3 border-t border-line flex items-center justify-center gap-2 shrink-0 text-center">
            <span aria-hidden="true" className="text-gold/60 shrink-0">
              <KbachLotus className="h-4 w-4" />
            </span>
            <p className="font-khmer text-xs leading-snug">
              <span className="font-semibold text-[#E5C058]">{t.common.wisdomQuote}</span>
              <span className="block text-stone-500">{t.common.wisdomSub}</span>
            </p>
          </footer>
        </div>
      </aside>
    </>
  );
});
