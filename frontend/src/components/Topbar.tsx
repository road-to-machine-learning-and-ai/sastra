import { ADMIN_URL, PUBLIC_SITE_URL } from "../config/links";
import { memo, useState, useRef, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  PanelLeft,
  FileText,
  User,
  ChevronDown,
  LogOut,
  Settings,
  UserCheck,
  Shield,
  ExternalLink,
  Palette,
  Pencil,
  Sun,
  Moon,
} from "lucide-react";
import { cn } from "../lib/utils";
import { setAuthModalOpen, setAuthMode, logout } from "../features/auth/authSlice";
import { toggleTheme } from "../features/theme/themeSlice";
import { KhmerProfileAvatar } from "./KhmerProfileAvatar";
import LanguageDropdown from "./LanguageDropdown";
import { useTranslation } from "../i18n/useTranslation";
import type { SettingsTab } from "./SettingsModal";
import type { RootState } from "../store";
import { renameConversation } from "../features/conversations/conversationsSlice";

interface TopbarProps {
  onToggleMobileSidebar: () => void;
  onToggleCollapse: () => void;
  sidebarCollapsed: boolean;
  onOpenDocs: () => void;
  onOpenPins: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onNewChat?: () => void;
}

export default memo(function Topbar({
  onToggleMobileSidebar,
  onToggleCollapse,
  sidebarCollapsed,
  onOpenDocs,
  onOpenSettings,
}: TopbarProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const selectedDocsCount = useSelector((s: RootState) => s.documents.selected.length);
  const sessionId = useSelector((s: RootState) => s.chat.sessionId);
  const firstUserMsg = useSelector((s: RootState) => s.chat.messages.find((m) => m.role === "user")?.content);
  const conversation = useSelector((s: RootState) => s.conversations.list.find((entry) => entry.sessionId && entry.sessionId === s.chat.sessionId));
  const { user, isAuthenticated, isGuest } = useSelector((s: RootState) => s.auth);
  const currentTheme = useSelector((s: RootState) => s.theme.current);
  const activeTitle = conversation?.title || (firstUserMsg ? firstUserMsg.slice(0, 60) : "");

  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between bg-transparent px-3 sm:px-6 transition-all w-full max-w-full overflow-visible select-none">
      {/* Left: Sidebar Toggle + Brand Identity */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (typeof window !== "undefined" && window.innerWidth < 768) {
              onToggleMobileSidebar();
            } else {
              onToggleCollapse();
            }
          }}
          className={cn(
            "h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-xl border border-line-strong bg-surface text-gold/80 hover:text-gold hover:border-gold/60 hover:bg-raised transition-colors shrink-0 shadow-xs cursor-pointer",
            sidebarCollapsed ? "flex" : "flex md:hidden",
          )}
          title={sidebarCollapsed ? `${t.nav.expandSidebar} (Ctrl+B)` : t.nav.expandSidebar}
          aria-label={t.nav.expandSidebar}
        >
          <PanelLeft className="h-4 w-4 text-gold" />
        </button>

        {/* Brand Crest & Title - On mobile always, and on desktop when sidebar is collapsed */}
        <div
          className={cn(
            "items-center gap-2.5 shrink-0 transition-all duration-300 ease-in-out",
            sidebarCollapsed ? "flex" : "flex md:hidden",
          )}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-raised via-raised to-panel text-gold shadow-md border border-gold/50 p-1 overflow-hidden">
            <img
              src="/images/khmer-assets/khmer-medallion-lotus-4.webp"
              alt=""
              className="h-full w-full object-contain filter drop-shadow"
            />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 leading-none">
              <span className="font-heading font-bold text-sm sm:text-base text-amber-700 dark:text-gold tracking-normal">
                Sastra AI
              </span>
            </div>
            <span className="hidden sm:block font-khmer text-xs text-amber-700/80 dark:text-gold/75 mt-0.5 leading-none">
              {t.common.tagline}
            </span>
          </div>
        </div>

        {/* Khmer Royal Art Ornament - On desktop when sidebar is open */}
        <div
          className={cn(
            "items-center gap-2 pl-2 select-none transition-all duration-300 ease-in-out",
            !sidebarCollapsed
              ? "hidden md:flex opacity-90 translate-x-0 hover:opacity-100 hover:scale-105"
              : "hidden opacity-0 translate-x-2 pointer-events-none",
          )}
        >
          <img
            src="/images/khmer-assets/khmer-crest-lotus-2.webp"
            alt=""
            className="h-8 w-auto object-contain drop-shadow-[0_2px_10px_rgba(212,175,55,0.4)]"
          />
        </div>
      </div>

      {(sessionId && conversation || activeTitle) && (
        <div className="mx-3 hidden min-w-0 max-w-[38%] items-center gap-1.5 md:flex">
          {renaming && conversation ? (
            <input
              autoFocus
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onBlur={() => {
                const next = titleInput.trim();
                setRenaming(false);
                if (next && next !== conversation.title) {
                  dispatch(renameConversation({ id: conversation.id, title: next }));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setRenaming(false);
              }}
              maxLength={120}
              aria-label="Rename conversation"
              className="w-64 rounded-lg border border-gold/60 bg-surface px-2.5 py-1 text-sm text-stone-900 dark:text-[#F5F3EA] focus:outline-none"
            />
          ) : (
            <>
              <span className="truncate text-sm font-medium text-stone-900 dark:text-[#F5F3EA]" title={activeTitle}>
                {activeTitle}
              </span>
              {conversation && (
                <button
                  type="button"
                  onClick={() => {
                    setTitleInput(conversation.title);
                    setRenaming(true);
                  }}
                  aria-label="Rename conversation"
                  title="Rename conversation"
                  className="shrink-0 rounded p-1 text-stone-500 dark:text-[#A3AA9E] hover:bg-raised hover:text-amber-700 dark:hover:text-gold transition-colors cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Right: Actions (Theme, Language, Docs, User Auth) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* White / Black Background Quick Toggle */}
        <button
          type="button"
          onClick={() => dispatch(toggleTheme())}
          aria-label={currentTheme === "dark" ? "Switch to white background" : "Switch to black background"}
          title={currentTheme === "dark" ? "Switch to white background" : "Switch to black background"}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-line-strong bg-surface/90 text-stone-700 dark:text-stone-300 transition-colors hover:border-gold/60 hover:bg-raised hover:text-amber-700 dark:hover:text-gold shadow-xs cursor-pointer"
        >
          {currentTheme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        {/* Interface language */}
        <LanguageDropdown size="sm" placement="bottom" />

        {/* Selected Docs Pill Indicator */}
        {selectedDocsCount > 0 && (
          <button
            type="button"
            onClick={onOpenDocs}
            className="flex items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-gold transition-all hover:bg-gold/25 cursor-pointer shadow-xs"
            title={`${selectedDocsCount} ${t.topbar.docsReferenced}`}
          >
            <FileText className="h-3.5 w-3.5 text-amber-700 dark:text-gold" />
            <span className="font-bold">{selectedDocsCount}</span>
            <span className="hidden sm:inline text-[10.5px]">{t.topbar.docs}</span>
          </button>
        )}

        {/* User Authentication Pill / Menu */}
        {isAuthenticated && user ? (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center gap-2 rounded-xl border border-line-strong bg-surface p-1 sm:pl-1 sm:pr-3 sm:py-1 text-xs text-stone-800 dark:text-stone-200 cursor-pointer hover:border-gold/60 hover:bg-raised transition-all shadow-xs group"
              title={t.topbar.account}
              aria-label={t.topbar.account}
              aria-expanded={menuOpen}
            >
              <KhmerProfileAvatar
                name={user.name}
                avatar={user.avatar}
                size="sm"
                role={user.role as "admin" | "user"}
                showCrown={user.role === "admin"}
                glow={true}
              />
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 hidden sm:inline max-w-[90px] truncate group-hover:text-amber-700 dark:group-hover:text-gold transition-colors">
                {user.name.split(" ")[0]}
              </span>
              <ChevronDown className="h-3 w-3 text-stone-500 dark:text-stone-400 hidden sm:inline group-hover:text-amber-700 dark:group-hover:text-gold transition-colors" />
            </button>

            {/* 100% Solid Non-Transparent Profile Dropdown Menu */}
            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 w-76 rounded-2xl border-2 border-line-strong bg-surface p-3.5 shadow-2xl shadow-black/25 dark:shadow-black animate-fade-in z-50">
                {/* User Info Header with Large Khmer Art Avatar */}
                <div className="flex items-center gap-3.5 pb-3 border-b border-line bg-surface">
                  <KhmerProfileAvatar
                    name={user.name}
                    avatar={user.avatar}
                    size="lg"
                    role={user.role as "admin" | "user"}
                    showCrown={user.role === "admin"}
                    showStatus={true}
                    isOnline={true}
                    glow={true}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm text-stone-900 dark:text-stone-100 truncate flex items-center gap-1.5">
                      <span>{user.name}</span>
                      {user.role === "admin" && <span title="Administrator">👑</span>}
                    </p>
                    <p className="text-[10.5px] text-stone-500 dark:text-stone-400 truncate font-mono mt-0.5">
                      {user.email}
                    </p>
                    <span className="inline-block mt-1.5 rounded-full bg-gold/15 px-2.5 py-0.5 text-[9.5px] font-bold text-amber-800 dark:text-gold border border-gold/40">
                      {isGuest ? t.common.guest : user.role === "admin" ? t.common.admin : t.common.member}
                    </span>
                  </div>
                </div>

                {/* Menu Items */}
                <div className="mt-2 space-y-1 bg-surface">
                  {/* Option 1: Profile — or, for guests, create a real account */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (isGuest) {
                        dispatch(setAuthMode("signup"));
                        dispatch(setAuthModalOpen(true));
                      } else if (onOpenSettings) {
                        onOpenSettings("account");
                      }
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-stone-800 dark:text-stone-200 hover:bg-raised hover:text-amber-700 dark:hover:text-gold transition-all text-left cursor-pointer"
                  >
                    <UserCheck className="h-4 w-4 text-amber-700 dark:text-gold" />
                    <span>{isGuest ? t.topbar.createAccount : t.topbar.profile}</span>
                  </button>

                  {/* Option 2: Settings & Engine */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onOpenSettings) onOpenSettings("provider");
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-stone-800 dark:text-stone-200 hover:bg-raised hover:text-amber-700 dark:hover:text-gold transition-all text-left cursor-pointer"
                  >
                    <Settings className="h-4 w-4 text-amber-700 dark:text-gold" />
                    <span>{t.topbar.settingsAndModels}</span>
                  </button>

                  {/* Option 3: Wallpaper & Theme */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onOpenSettings) onOpenSettings("appearance");
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-stone-800 dark:text-stone-200 hover:bg-raised hover:text-amber-700 dark:hover:text-gold transition-all text-left cursor-pointer"
                  >
                    <Palette className="h-4 w-4 text-amber-700 dark:text-gold" />
                    <span>{t.settings.tabs.appearance}</span>
                  </button>

                  {/* Option: Admin Console (ONLY visible to user.role === "admin") */}
                  {user.role === "admin" && (
                    <a
                      href={ADMIN_URL}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setMenuOpen(false)}
                      className="w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 hover:text-amber-800 dark:hover:text-amber-300 border border-amber-500/30 transition-all text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Shield className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                        <span>{t.topbar.adminConsole}</span>
                      </div>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}

                  {/* Option 4: Sign Out */}
                  <div className="pt-1 border-t border-line">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        dispatch(logout());
                        window.location.href = PUBLIC_SITE_URL;
                      }}
                      className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 transition-all text-left cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{t.topbar.signOut}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => dispatch(setAuthModalOpen(true))}
            className="flex items-center gap-1.5 h-8 rounded-full border border-gold/50 bg-gradient-to-r from-gold/20 via-gold/10 to-transparent px-3 text-xs font-semibold text-gold shadow-xs hover:border-gold hover:bg-gold/25 transition-all cursor-pointer"
            title="Sign In / Register"
          >
            <User className="h-3.5 w-3.5" />
            <span>{t.topbar.signIn}</span>
          </button>
        )}
      </div>
    </header>
  );
});
