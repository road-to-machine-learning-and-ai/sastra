import { memo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Bookmark, FolderOpen, Newspaper, Settings, PanelLeftClose, Plus, X, Trash2, MessageSquare, Search, Pencil } from "lucide-react";
import { navigate, useRoute } from "../lib/route";
import { KbachLotus } from "./KhmerOrnaments";
import {
  deleteConversation,
  renameConversation,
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
import { setPanelOpen } from "../features/agent/agentSlice";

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
  "group/nav relative w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 md:py-2 text-[13px] font-medium text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-stone-950 dark:hover:text-stone-100 transition-all duration-200 text-left cursor-pointer active:scale-[0.985]";

const COUNT_BADGE = "rounded-full bg-gold/15 px-1.5 text-[11px] font-semibold text-amber-800 dark:text-gold tabular-nums min-w-[1.25rem] text-center";

const RECENT_ITEM =
  "w-full flex flex-col gap-0.5 rounded-xl px-3 py-2 pr-10 text-left transition-all duration-200 active:scale-[0.99]";

export default memo(function Sidebar({
  open,
  collapsed,
  onClose,
  onToggleCollapse,
  onNewChat,
  onOpenPins,
  onOpenSettings,
}: SidebarProps) {
  const { t, locale } = useTranslation();
  const dispatch = useDispatch();
  const route = useRoute();
  const conversations = useSelector((s: RootState) => s.conversations.list);
  const [conversationSearch, setConversationSearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const visibleConversations = conversations.filter((conversation) => conversation.title.toLocaleLowerCase().includes(conversationSearch.toLocaleLowerCase()));

  const commitRename = (conv: SavedConversation) => {
    const trimmed = renameTitle.trim();
    setRenamingId(null);
    if (trimmed && trimmed !== conv.title) {
      dispatch(renameConversation({ id: conv.id, title: trimmed }));
    }
  };
  const activeSessionId = useSelector((s: { chat: ChatState }) => s.chat.sessionId);
  const pinnedCount = useSelector((s: RootState) => s.pin.pinned.length);
  const newsOpen = useSelector((s: RootState) => s.agent.open);
  const { isAuthenticated, isGuest } = useSelector((s: RootState) => s.auth);

  const handleSelectConversation = (conv: SavedConversation) => {
    dispatch(setPanelOpen(false));
    dispatch(resetChat());
    if (conv.sessionId) {
      dispatch(setSessionId(conv.sessionId));
    }
    conv.messages.forEach((m) => dispatch(addMessage(m)));
    navigate({ name: "chat" });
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
          "transition-[width,transform,opacity] duration-300 ease-in-out motion-reduce:transition-none",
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
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-raised via-raised to-panel shadow-md border border-gold/50 p-1 overflow-hidden shrink-0 transition-transform duration-200 hover:scale-105">
                <img src="/images/khmer-assets/khmer-medallion-lotus-4.webp" alt="" className="h-full w-full object-contain" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-heading font-bold text-base text-amber-700 dark:text-gold leading-none truncate">Sastra AI</span>
                <span className="font-khmer text-xs text-amber-700/80 dark:text-gold/75 mt-1 leading-none truncate">{t.common.tagline}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong bg-surface/90 text-amber-700 dark:text-gold/80 hover:text-amber-800 dark:hover:text-gold hover:bg-raised transition-colors shrink-0"
              aria-label={t.nav.collapseSidebar}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* ── Navigation ── */}
          <nav className="mt-3 space-y-1.5 shrink-0">
            <div
              className={cn(
                "group/chat flex items-center rounded-xl transition-colors duration-200 hover:bg-raised",
                route.name === "chat" && !newsOpen && "bg-gold/10 ring-1 ring-inset ring-gold/40 hover:bg-gold/10",
              )}
            >
              <button
                type="button"
                onClick={() => { dispatch(setPanelOpen(false)); navigate({ name: "chat" }); onClose(); }}
                aria-current={route.name === "chat" && !newsOpen ? "page" : undefined}
                className={cn(
                  "relative flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-left cursor-pointer transition-colors md:py-2",
                  route.name === "chat" && !newsOpen ? "text-amber-800 dark:text-gold" : "text-stone-700 dark:text-stone-300 group-hover/chat:text-stone-950 dark:group-hover/chat:text-stone-100",
                )}
              >
                <MessageSquare className={cn("h-4 w-4 shrink-0 transition-colors", route.name === "chat" && !newsOpen ? "text-amber-700 dark:text-gold" : "text-stone-500 dark:text-stone-400 group-hover/chat:text-stone-800 dark:group-hover/chat:text-stone-300")} />
                <span className="truncate">{t.nav.newChat}</span>
              </button>
              <button type="button" onClick={() => { dispatch(setPanelOpen(false)); onNewChat?.(); onClose(); }} title={t.nav.startNewChat} aria-label={t.nav.startNewChat} className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-700 dark:text-gold transition-all hover:text-amber-800 dark:hover:text-gold-light active:scale-95">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                dispatch(setPanelOpen(false));
                navigate({ name: "files" });
                onClose();
              }}
              aria-current={route.name === "files" && !newsOpen ? "page" : undefined}
              className={cn(NAV_ITEM, route.name === "files" && !newsOpen && "bg-gold/10 text-amber-800 dark:text-gold ring-1 ring-inset ring-gold/40 hover:text-amber-800 dark:hover:text-gold")}
            >
              <span className="flex items-center gap-3 min-w-0">
                <FolderOpen className={cn("h-4 w-4 shrink-0 transition-colors", route.name === "files" && !newsOpen ? "text-amber-700 dark:text-gold" : "text-stone-500 dark:text-stone-400 group-hover/nav:text-stone-800 dark:group-hover/nav:text-stone-300")} />
                <span className="truncate">{t.files.navMyFiles}</span>
              </span>
            </button>

            {isAuthenticated && !isGuest && (
              <button
                type="button"
                onClick={() => { dispatch(setPanelOpen(!newsOpen)); onClose(); }}
                aria-pressed={newsOpen}
                className={cn(NAV_ITEM, newsOpen && "bg-gold/10 text-amber-800 dark:text-gold ring-1 ring-inset ring-gold/40 hover:text-amber-800 dark:hover:text-gold")}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Newspaper className={cn("h-4 w-4 shrink-0 transition-colors", newsOpen ? "text-amber-700 dark:text-gold" : "text-stone-500 dark:text-stone-400 group-hover/nav:text-stone-800 dark:group-hover/nav:text-stone-300")} />
                  <span className="truncate">{t.nav.news}</span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onOpenPins();
                onClose();
              }}
              className={NAV_ITEM}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Bookmark className="h-4 w-4 text-stone-500 dark:text-stone-400 shrink-0 transition-colors group-hover/nav:text-stone-800 dark:group-hover/nav:text-stone-300" />
                <span className="truncate">{t.nav.bookmarks}</span>
              </span>
              {pinnedCount > 0 && <span className={COUNT_BADGE}>{pinnedCount}</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenSettings) onOpenSettings();
                onClose();
              }}
              className={NAV_ITEM}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Settings className="h-4 w-4 text-stone-500 dark:text-stone-400 shrink-0 transition-colors group-hover/nav:text-stone-800 dark:group-hover/nav:text-stone-300" />
                <span className="truncate">{t.nav.settings}</span>
              </span>
            </button>
          </nav>

          {/* ── Recent conversations ── */}
          <section className="mt-3 pt-3 border-t border-line flex flex-col flex-1 min-h-0" aria-labelledby="recent-heading">
            <div className="flex items-center justify-between px-3 mb-1.5">
              <h2 id="recent-heading" className="font-heading text-xs font-semibold text-stone-600 dark:text-stone-400 uppercase tracking-wide">
                {t.nav.recent}
              </h2>
              {conversations.length > 0 && (
                <span className="text-[10px] font-medium text-stone-500 tabular-nums">{conversations.length}</span>
              )}
            </div>

            {conversations.length > 0 && <label className="mx-2 mb-2 flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-stone-500 dark:text-[#A3AA9E]">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <input type="search" value={conversationSearch} onChange={(event) => setConversationSearch(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" className="min-w-0 flex-1 bg-transparent text-xs text-stone-900 dark:text-[#F5F3EA] outline-none placeholder:text-stone-500 dark:placeholder:text-[#A3AA9E]" />
            </label>}
            {conversations.length === 0 ? (
              <div className="mx-1 mt-1 flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-6 text-center">
                <MessageSquare className="h-5 w-5 text-stone-500" aria-hidden="true" />
                <p className="font-khmer text-[13px] leading-relaxed text-stone-600 dark:text-stone-400">{t.nav.conversationsHint}</p>
              </div>
            ) : (
              <ul className="flex-1 overflow-y-auto scrollbar-thin space-y-0.5 pr-1 pb-2 min-h-0">
                {visibleConversations.map((conv, index) => {
                  const isActive = route.name === "chat" && !newsOpen && conv.sessionId === activeSessionId;
                  const date = new Date(conv.updatedAt).toLocaleDateString(locale);
                  const previousDate = index > 0 ? new Date(visibleConversations[index - 1].updatedAt).toLocaleDateString(locale) : null;
                  const isRenaming = renamingId === conv.id;
                  return (
                    <li key={conv.id} className="group relative">
                      {date !== previousDate && <p className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-[#A3AA9E]/80">{date}</p>}
                      {isRenaming ? (
                        <div className="px-2 py-1">
                          <input
                            autoFocus
                            value={renameTitle}
                            onChange={(e) => setRenameTitle(e.target.value)}
                            onBlur={() => commitRename(conv)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            maxLength={120}
                            aria-label={`Rename conversation: ${conv.title}`}
                            className="w-full rounded-lg border border-gold/60 bg-basalt px-2.5 py-1.5 font-khmer text-[13px] text-stone-900 dark:text-[#F5F3EA] focus:outline-none"
                          />
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-testid="conversation-entry"
                            onClick={() => handleSelectConversation(conv)}
                            aria-current={isActive ? "true" : undefined}
                            className={cn(
                              RECENT_ITEM, "pr-16",
                              isActive
                                ? "bg-gold/10 text-amber-800 dark:text-gold ring-1 ring-inset ring-gold/40"
                                : "text-stone-700 dark:text-stone-300 hover:bg-raised hover:text-stone-950 dark:hover:text-stone-100",
                            )}
                          >
                            <span className="truncate font-khmer text-[13px] font-medium leading-snug">{conv.title}</span>
                            <span className="text-[11px] text-stone-500">{formatConversationDate(conv.createdAt, locale)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenameTitle(conv.title);
                              setRenamingId(conv.id);
                            }}
                            className="absolute right-9 bottom-2 flex h-7 w-7 items-center justify-center rounded-lg text-stone-500 dark:text-[#A3AA9E] hover:bg-raised hover:text-amber-700 dark:hover:text-[#DFB646] md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity cursor-pointer"
                            aria-label={`Rename conversation: ${conv.title}`}
                            title="Rename conversation"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => dispatch(deleteConversation(conv.id))}
                            className="absolute right-1.5 bottom-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10 active:scale-95 transition-all md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
                            title={t.nav.deleteConversation}
                            aria-label={`${t.nav.deleteConversation}: ${conv.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* ── Proverb ── */}
          <footer className="mt-2 pt-3 pb-1 border-t border-line flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl border border-line-strong bg-surface/90 text-amber-700 dark:text-gold/80 hover:text-amber-800 dark:hover:text-gold hover:border-gold/60 hover:bg-raised active:scale-95 transition-all shrink-0 cursor-pointer"
              title={t.nav.collapseSidebar}
              aria-label={t.nav.collapseSidebar}
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <span aria-hidden="true" className="text-amber-700/70 dark:text-gold/60 shrink-0">
              <KbachLotus className="h-4 w-4" />
            </span>
            <p className="min-w-0 font-khmer text-[11px] leading-snug">
              <span className="block truncate font-semibold text-amber-800 dark:text-[#E5C058]">{t.common.wisdomQuote}</span>
              <span className="block truncate text-stone-500">{t.common.wisdomSub}</span>
            </p>
            </div>
          </footer>
        </div>
      </aside>
    </>
  );
});
