import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Toaster, toast } from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { SidebarControlContext, type SidebarControl } from "./lib/sidebarControl";
import {
  addMessage,
  setSessionId,
  setStreaming,
  setProcessingStage,
  setGenerationError,
  setGenerationStopped,
  clearLastAssistant,
  appendToLastAssistant,
  setAssistantMeta,
  persistChat,
  resetChat,
  clearAttachments,
  setWorkspaceDocs,
  switchUserChat,
  setMessages,
  type ChatState,
  type ReplyLanguage,
} from "./features/chat/chatSlice";
import { conversationDocIds, conversationRefs, refKind, type ContextRefPayload } from "./features/chat/conversationDocs";
import type { MessageRef } from "./types/chat";
import { setMode } from "./features/modes/modesSlice";
import { saveConversation, switchUserConversations } from "./features/conversations/conversationsSlice";
import { switchUserPins } from "./features/pin/pinSlice";
import {
  useClearSessionMutation,
  useCheckHealthQuery,
  useGetMessagesQuery,
} from "./features/chat/chatApi";
import { API_BASE, authHeaders } from "./config/api";
import { navigate, useRoute } from "./lib/route";
import { cn } from "./lib/utils";
import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import ChatContainer from "./components/ChatContainer";
import ChatInput from "./components/ChatInput";
import WelcomeScreen from "./components/WelcomeScreen";
import {
  LazyAgentPanel,
  LazyAuthModal,
  LazyDocumentsPanel,
  LazyPinnedMessagesDrawer,
} from "./components/LazyPanels";
import type { SettingsTab } from "./components/settings/types";
import { setPanelOpen } from "./features/agent/agentSlice";
import { logout, setAuthModalOpen, setAuthMode } from "./features/auth/authSlice";
import KhmerSanctuaryBackdrop from "./components/KhmerSanctuaryBackdrop";
import { getFontById } from "./data/fonts";
import type { RootState } from "./store";

// Only signed-out visitors need the login screen, so it ships as its own chunk.
const LoginPage = lazy(() => import("./features/auth/LoginPage"));
// The Files workspace and its editor (with pdf.js) load only when opened.
const FilesView = lazy(() => import("./features/workspace/FilesView"));
const SettingsPage = lazy(() => import("./components/SettingsPage"));
const EditorView = lazy(() => import("./features/workspace/editor/EditorView"));
const LearningView = lazy(() => import("./features/learning/LearningView"));

export default function App() {
  const dispatch = useDispatch();
  const route = useRoute();
  const { sessionId, messages, isStreaming, processingStage, generationError, generationStopped } = useSelector(
    (state: { chat: ChatState }) => state.chat,
  );
  const attachments = useSelector((s: RootState) => s.chat.attachments);
  const useTools = useSelector((s: RootState) => s.chat.useTools);
  const selectedDocs = useSelector((s: RootState) => s.documents.selected);
  const workspaceDocs = useSelector((s: RootState) => s.chat.workspaceDocs);
  const currentMode = useSelector((s: RootState) => s.modes.current);
  const currentProvider = useSelector((s: RootState) => s.provider.current);
  const currentModel = useSelector((s: RootState) => s.provider.currentModel);
  const currentUser = useSelector((s: RootState) => s.auth.user);
  const isAuthenticated = useSelector((s: RootState) => s.auth.isAuthenticated);
  const responseLanguage = useSelector((s: RootState) => s.chat.responseLanguage || "km");
  const replyLanguage = useSelector((s: RootState) => s.chat.replyLanguage || "auto");
  useEffect(() => {
    document.documentElement.lang = responseLanguage;
    const titles: Record<string, string> = {
      km: "សាស្ត្រា AI — ជំនួយការឆ្លាតវៃជាតិខ្មែរ",
      en: "Sastra AI — Your Assistant for Digitizing Khmer",
      fr: "Sastra AI — Votre assistant pour numériser le khmer",
      zh: "Sastra AI — 高棉文数字化助手",
    };
    document.title = titles[responseLanguage] || titles.km;
  }, [responseLanguage]);
  const [clearSession] = useClearSessionMutation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Pages without the Topbar (Documents, the editor) render their own toggle from this.
  const sidebarControl = useMemo<SidebarControl>(
    () => ({
      collapsed: sidebarCollapsed,
      toggle: () => {
        if (window.innerWidth < 768) setSidebarOpen((o) => !o);
        else setSidebarCollapsed((c) => !c);
      },
    }),
    [sidebarCollapsed],
  );
  const [docsOpen, setDocsOpen] = useState(false);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const handleOpenSettings = (tab: SettingsTab = "general") => {
    dispatch(setPanelOpen(false));
    navigate({ name: "settings", tab });
  };

  const abortRef = useRef<AbortController | null>(null);
  const lastRequestRef = useRef<{
    images: string[];
    workspaceFileIds: string[];
    attachedFileIds: string[];
    contextRefs: ContextRefPayload[];
    replyLanguage?: ReplyLanguage;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);

  // Check URL query parameters for direct login/signup modal triggers (e.g. from public website)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const auth = params.get("auth");
      if (auth === "login" || auth === "signin") {
        dispatch(setAuthMode("signin"));
        dispatch(setAuthModalOpen(true));
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if (auth === "signup" || auth === "register") {
        dispatch(setAuthMode("signup"));
        dispatch(setAuthModalOpen(true));
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {}
  }, [dispatch]);

  // Isolate and synchronize chat history, saved conversations, and pins per user
  useEffect(() => {
    const userEmail = currentUser?.email || "guest";
    dispatch(switchUserChat(userEmail));
    dispatch(switchUserConversations(userEmail));
    dispatch(switchUserPins(userEmail));
  }, [currentUser?.email, dispatch]);

  // After login (or switching user), restore the transcript from the server so
  // image attachments — stripped from the localStorage cache — reappear. Fetch
  // once per session; skip while streaming so a live reply isn't clobbered.
  const hydratedSessionRef = useRef<string | null>(null);
  const shouldHydrate = !!sessionId && !isStreaming && isAuthenticated;
  const { data: restored } = useGetMessagesQuery(sessionId ?? "", {
    skip: !shouldHydrate || hydratedSessionRef.current === sessionId,
  });
  useEffect(() => {
    if (restored && restored.session_id === sessionId && hydratedSessionRef.current !== sessionId) {
      hydratedSessionRef.current = sessionId;
      // Only replace when the server actually has turns (don't wipe a newer local cache).
      if (restored.messages.length > 0) {
        dispatch(setMessages(restored.messages));
      }
    }
  }, [restored, sessionId, dispatch]);

  const fontFamilyId = useSelector((s: RootState) => s.theme.fontFamilyId);
  const currentTheme = useSelector((s: RootState) => s.theme.current);

  // Sync white (light) / black (dark) background theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", currentTheme === "dark");
    root.classList.toggle("light", currentTheme === "light");
  }, [currentTheme]);

  // Synchronize dynamic Khmer typography across root and chat responses
  useEffect(() => {
    const fontPreset = getFontById(fontFamilyId);
    if (fontPreset) {
      document.documentElement.style.setProperty("--font-khmer", fontPreset.cssFamily);
    }
  }, [fontFamilyId]);

  useCheckHealthQuery(undefined, {
    pollingInterval: 30_000,
    refetchOnMountOrArgChange: true,
  });

  // Auto-scroll when new messages arrive without layout thrashing
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (messages.length === 0) {
      el.scrollTop = 0; // the welcome screen starts at the top
      nearBottomRef.current = true;
      return;
    }
    const raf = requestAnimationFrame(() => {
      if (nearBottomRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [messages]);

  // Keep the sidebar's "Recent" list current: save the conversation each time a
  // reply finishes (saveConversation updates the entry for this session in place).
  const wasStreamingRef = useRef(false);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming && sessionId && messages.length > 0) {
      dispatch(saveConversation({ messages, sessionId, userEmail: currentUser?.email }));
    }
    wasStreamingRef.current = isStreaming;
  }, [isStreaming, messages, sessionId, currentUser?.email, dispatch]);

  // Track scroll position for "scroll to bottom" button
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          nearBottomRef.current = distanceFromBottom < 160;
          setShowScrollBtn(distanceFromBottom > 300);
          ticking = false;
        });
        ticking = true;
      }
    };
    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => el.removeEventListener("scroll", handleScroll);
  }, []);

  const handleSend = useCallback(
    /**
     * `docs` overrides the attached Files documents (picking one sends at once, before state updates).
     * `retry` answers the last message again (`regenerate`: replacing an answer that was given).
     * `replyLanguage` sets this reply's language (e.g. "translate into English" from a Khmer chat).
     */
    async (text: string, opts?: { docs?: MessageRef[]; retry?: boolean; regenerate?: boolean; replyLanguage?: ReplyLanguage; images?: string[] }) => {
      const trimmed = text.trim();
      // Retrying without a remembered request (e.g. after a reload): take what the last
      // message carried, so the new answer still sees its images and documents.
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      const previous = lastRequestRef.current ?? {
        images: (lastUser?.images ?? []).filter((src) => src.startsWith("data:")),
        workspaceFileIds: conversationDocIds(messages, []),
        attachedFileIds: (lastUser?.documents ?? []).filter((d) => refKind(d) === "doc").map((d) => d.id),
        contextRefs: conversationRefs(messages, lastUser?.documents ?? []),
      };
      const currentAttachments = opts?.retry ? previous.images : opts?.images ?? attachments.map((a) => a.dataUrl);
      // Documents attached now go on this message; ones sent earlier in the chat ride along too,
      // so follow-up questions are still answered from them.
      const newDocs = opts?.retry ? [] : opts?.docs ?? workspaceDocs;
      const workspaceFileIds = opts?.retry ? previous.workspaceFileIds : conversationDocIds(messages, newDocs);
      // Which of them came with this very message: a bare "summarise" then means that document.
      const attachedFileIds = opts?.retry ? previous.attachedFileIds : newDocs.filter((d) => refKind(d) === "doc").map((d) => d.id);
      // News stories and lessons picked with "@" ride along the same way.
      const contextRefs = opts?.retry ? previous.contextRefs : conversationRefs(messages, newDocs);
      const requestReplyLanguage = opts?.retry ? previous.replyLanguage ?? replyLanguage : opts?.replyLanguage ?? replyLanguage;

      if (!trimmed && currentAttachments.length === 0) return;
      if (!opts?.retry) lastRequestRef.current = { images: currentAttachments, workspaceFileIds, attachedFileIds, contextRefs, replyLanguage: opts?.replyLanguage };

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const now = Date.now();
      if (!opts?.retry) dispatch(
        addMessage({
          role: "user",
          content: trimmed,
          timestamp: new Date(now).toISOString(),
          images: currentAttachments.length > 0 ? currentAttachments : undefined,
          documents: newDocs.length > 0 ? newDocs : undefined,
        }),
      );

      // Sent: the input box empties, like it does for images. The documents now show on the
      // message itself and stay in this conversation's context (see conversationDocIds).
      dispatch(clearAttachments());
      if (!opts?.retry) dispatch(setWorkspaceDocs([]));

      if (!opts?.retry) dispatch(
        addMessage({
          role: "assistant",
          content: "",
          timestamp: new Date(now + 1).toISOString(),
        }),
      );
      else dispatch(clearLastAssistant());

      dispatch(setGenerationError(null));
      dispatch(setGenerationStopped(false));
      dispatch(setProcessingStage("thinking"));
      dispatch(setStreaming(true));

      try {
        const res = await fetch(`${API_BASE}/api/chat/stream`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            session_id: sessionId ?? undefined,
            images: currentAttachments,
            image_data: currentAttachments,
            provider: currentProvider,
            model: currentModel || undefined,
            use_tools: useTools,
            selected_document_ids: selectedDocs,
            document_ids: selectedDocs,
            workspace_file_ids: workspaceFileIds,
            attached_file_ids: attachedFileIds,
            context_refs: contextRefs,
            mode: currentMode,
            // "auto" = reply in the language the user wrote in (the backend matches it).
            response_language: requestReplyLanguage,
            regenerate: opts?.regenerate || undefined,
          }),
        });

        if (res.status === 401) {
          // Session expired or revoked: return to the login screen.
          dispatch(setStreaming(false));
          dispatch(logout());
          toast.error("Your session has expired. Please sign in again.");
          return;
        }

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          let errMsg = `HTTP ${res.status}`;
          if (errBody && errBody.detail) {
            if (typeof errBody.detail === "string") {
              errMsg = errBody.detail;
            } else if (Array.isArray(errBody.detail)) {
              errMsg = errBody.detail
                .map((d: any) => `${d.loc ? d.loc.slice(-1)[0] : "field"}: ${d.msg}`)
                .join(", ");
            } else {
              errMsg = JSON.stringify(errBody.detail);
            }
          }
          dispatch(setGenerationError(errMsg));
          dispatch(setStreaming(false));
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) {
          dispatch(setGenerationError("Stream unavailable"));
          dispatch(setStreaming(false));
          return;
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let receivedText = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const dataStr = line.slice(6).trim();
            if (!dataStr) continue;

            try {
              const data = JSON.parse(dataStr);
              if (data.session_id && !sessionId) {
                dispatch(setSessionId(data.session_id));
              }
              if (["preparing", "reading_document", "searching", "analyzing_document", "generating"].includes(data.stage)) {
                dispatch(setProcessingStage(data.stage));
              }
              if (data.error) {
                dispatch(setGenerationError(String(data.error)));
                dispatch(setStreaming(false));
                return;
              }
              const incomingText = data.content ?? data.token ?? data.text;
              if (typeof incomingText === "string" && incomingText.length > 0) {
                receivedText = true;
                dispatch(setProcessingStage(null));
                dispatch(appendToLastAssistant(incomingText));
              }
              if (data.tool_calls || data.citations) {
                dispatch(
                  setAssistantMeta({
                    tool_calls: data.tool_calls,
                    citations: data.citations,
                  }),
                );
              }
              if (data.done) {
                if (!receivedText) dispatch(setGenerationError("No response was returned. Please try again."));
                dispatch(setStreaming(false));
              }
            } catch {
              // Ignore malformed chunks
            }
          }
        }
      } catch (err: unknown) {
        if ((err as { name?: string }).name !== "AbortError") {
          dispatch(setGenerationError("Connection error. Please check backend server."));
        }
      } finally {
        dispatch(setStreaming(false));
        dispatch(persistChat());
      }
    },
    [dispatch, sessionId, attachments, currentProvider, currentModel, useTools, selectedDocs, workspaceDocs, messages, currentMode, replyLanguage],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    dispatch(setGenerationStopped(true));
    dispatch(setStreaming(false));
  }, [dispatch]);

  const handleRetry = useCallback(() => {
    if (isStreaming || (!generationError && !generationStopped) || messages.at(-1)?.role !== "assistant") return;
    const lastUser = [...messages].reverse().find((message) => message.role === "user");
    if (lastUser) void handleSend(lastUser.content, { retry: true });
  }, [isStreaming, generationError, generationStopped, messages, handleSend]);

  // A new answer to the last message, replacing the one given (the server drops the old one too).
  const handleRegenerate = useCallback(() => {
    if (isStreaming || messages.at(-1)?.role !== "assistant") return;
    const lastUser = [...messages].reverse().find((message) => message.role === "user");
    if (lastUser) void handleSend(lastUser.content, { retry: true, regenerate: true });
  }, [isStreaming, messages, handleSend]);

  // Quick actions and follow-up questions are sent like typed messages.
  const handleSuggestion = useCallback(
    (text: string, opts?: { replyLanguage?: ReplyLanguage; images?: string[] }) => {
      if (!isStreaming) void handleSend(text, { replyLanguage: opts?.replyLanguage, images: opts?.images });
    },
    [isStreaming, handleSend],
  );

  const handleNewChat = useCallback(async () => {
    abortRef.current?.abort();
    if (messages.length > 0) {
      dispatch(
        saveConversation({
          messages,
          sessionId,
          userEmail: currentUser?.email,
        }),
      );
      if (sessionId) {
        clearSession(sessionId).catch(() => {});
      }
    }
    dispatch(resetChat(currentUser?.email));
    dispatch(setMode("chat"));
    navigate({ name: "chat" });
    toast.success("New chat started", { duration: 2000 });
  }, [dispatch, sessionId, clearSession, messages, currentUser?.email]);

  const handleNewChatRef = useRef(handleNewChat);
  handleNewChatRef.current = handleNewChat;

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;

  useEffect(() => {
    function handleAsk(e: CustomEvent) {
      const { prompt } = e.detail;
      handleSendRef.current(prompt);
    }
    window.addEventListener("cambo-ask", handleAsk as EventListener);
    return () => window.removeEventListener("cambo-ask", handleAsk as EventListener);
  }, []);

  // Global Keyboard Shortcut: Ctrl+B / Cmd+B to toggle & hide/show sidebar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isB = e.key === "b" || e.key === "B" || e.code === "KeyB";
      if ((e.ctrlKey || e.metaKey) && isB) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window !== "undefined" && window.innerWidth < 768) {
          setSidebarOpen((prev) => !prev);
        } else {
          setSidebarCollapsed((prev) => !prev);
        }
      }
    };

    // Use capture phase (true) to intercept even when inputs/textareas are focused
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  const scrollToBottom = () => {
    nearBottomRef.current = true;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  };

  // Protected Route: If not authenticated, require login first!
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full bg-basalt">
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: {
              background: "rgb(var(--sa-surface))",
              color: "rgb(var(--sa-ink))",
              border: "1px solid rgb(var(--sa-line-strong))",
              borderRadius: "14px",
              fontSize: "13px",
              padding: "12px 16px",
              boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
            },
            success: {
              iconTheme: { primary: "#D4AF37", secondary: "#16120C" },
            },
            error: {
              iconTheme: { primary: "#ef4444", secondary: "#fff" },
            },
          }}
        />
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-gold" aria-label="Loading" />
            </div>
          }
        >
          <LoginPage />
        </Suspense>
      </div>
    );
  }

  return (
    // Pages that cover or hide the Topbar (News, Documents, the editor) render their own
    // SidebarToggle from this, so the navigation is reachable after collapsing the sidebar.
    <SidebarControlContext.Provider value={sidebarControl}>
      <div className="flex h-dvh max-h-dvh w-full max-w-full overflow-hidden bg-basalt text-foreground relative">
        <Toaster
          position="bottom-right"
          gutter={12}
          containerStyle={{ bottom: 24, right: 24 }}
          toastOptions={{
            duration: 3000,
            style: {
              background: "rgb(var(--sa-surface))",
              color: "rgb(var(--sa-ink))",
              border: "1px solid rgb(var(--sa-line-strong))",
              borderRadius: "14px",
              fontSize: "13px",
              padding: "12px 16px",
              boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
            },
            success: {
              iconTheme: { primary: "#D4AF37", secondary: "#16120C" },
            },
            error: {
              iconTheme: { primary: "#ef4444", secondary: "#fff" },
            },
          }}
        />

        {/* Navigation Sidebar */}
        {/* Full-Screen Unified Ancient Khmer Temple Sanctuary Backdrop */}
        <KhmerSanctuaryBackdrop />

        {/* Navigation Sidebar */}
        {/* Navigation Sidebar */}
        <Sidebar
          open={sidebarOpen}
          collapsed={sidebarCollapsed}
          onClose={() => setSidebarOpen(false)}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onNewChat={handleNewChat}
          onOpenDocs={() => setDocsOpen(true)}
          onOpenSettings={() => handleOpenSettings("general")}
        />

        {/* Main Chat Workspace */}
        <main className="flex flex-1 flex-col min-w-0 max-w-full h-full relative z-10 bg-transparent overflow-hidden">
          <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 bg-basalt transition-opacity duration-500", route.name === "chat" && messages.length > 0 ? "opacity-95" : "opacity-0")} />
          {/* Floating Top Header Bar — chat only; Documents, the editor and Settings are full pages with their own headers */}
          {route.name === "chat" && (
            <Topbar
              onToggleMobileSidebar={() => setSidebarOpen((o) => !o)}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              sidebarCollapsed={sidebarCollapsed}
              onOpenDocs={() => setDocsOpen(true)}
              onOpenPins={() => setPinsOpen(true)}
              onOpenSettings={(tab) => handleOpenSettings(tab || "general")}
              onNewChat={handleNewChat}
            />
          )}

          {route.name === "edit" && (
            <div className="relative z-10 min-h-0 flex-1">
              <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>}>
                <EditorView key={route.fileId} fileId={route.fileId} />
              </Suspense>
            </div>
          )}

          {/* My files (the chat stays mounted underneath, so its scroll state survives) */}
          {route.name === "files" && (
            <div className="relative z-10 min-h-0 flex-1 bg-transparent">
              <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>}>
                <FilesView folderId={route.folderId} />
              </Suspense>
            </div>
          )}

          {/* Learning: majors, their roadmap as a mind map, and AI lessons (#/learn, #/learn/<major>) */}
          {route.name === "learn" && (
            <div className="relative z-10 min-h-0 flex-1 bg-basalt">
              <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>}>
                <LearningView major={route.major} topic={route.topic} code={route.code} />
              </Suspense>
            </div>
          )}

          {/* Settings, a full page like Documents (#/settings/<tab>) */}
          {route.name === "settings" && (
            <div className="relative z-10 min-h-0 flex-1 bg-basalt">
              <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>}>
                <SettingsPage tab={route.tab} />
              </Suspense>
            </div>
          )}

          {/* Chat Stream / Message Feed */}
          <div
            ref={scrollRef}
            // Top padding = the floating Topbar's height (3.5rem) + the usual spacing, so the
            // first message starts below the bar but later ones scroll up behind it.
            className={cn("relative z-10 flex-1 overflow-y-auto scrollbar-thin px-3 pb-5 pt-[4.75rem] sm:px-6 sm:pb-8 sm:pt-[5.5rem]", route.name !== "chat" && "hidden")}
          >
            {messages.length === 0 ? (
              <WelcomeScreen onPick={(q) => handleSend(q)} />
            ) : (
              <ChatContainer
                messages={messages}
                isStreaming={isStreaming}
                processingStage={processingStage}
                generationError={generationError}
                generationStopped={generationStopped}
                onRetry={handleRetry}
                onRegenerate={handleRegenerate}
                onSend={handleSuggestion}
                provider={currentProvider}
              />
            )}
          </div>

          {/* Floating Scroll to bottom button */}
          {showScrollBtn && messages.length > 0 && route.name === "chat" && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-32 left-1/2 z-20 -translate-x-1/2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-900 dark:text-[#F5F3EA] shadow-lg transition-colors hover:border-[#DFB646]"
              title="Scroll to bottom"
            >
              ↓ Scroll to bottom
            </button>
          )}

          {/* Bottom Chat Input */}
          <div className={cn("relative z-10", route.name !== "chat" && "hidden")}>
            <ChatInput
              onSend={handleSend}
              onStop={handleStop}
              disabled={isStreaming}
              isStreaming={isStreaming}
              onOpenDocuments={() => setDocsOpen(true)}
            />
          </div>
        </main>

        {/* Modals & Drawers */}
        <LazyDocumentsPanel open={docsOpen} onClose={() => setDocsOpen(false)} />
        <LazyPinnedMessagesDrawer open={pinsOpen} onClose={() => setPinsOpen(false)} />
        <LazyAgentPanel sidebarCollapsed={sidebarCollapsed} />
        <LazyAuthModal />
      </div>
    </SidebarControlContext.Provider>
  );
}
