import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Message, Attachment, ToolCall, Citation, MessageRef } from "../../types/chat";

function getCurrentUserEmail(): string {
  try {
    const raw = localStorage.getItem("sastra_auth_user");
    if (raw) {
      const u = JSON.parse(raw);
      if (u && u.email) return u.email.trim().toLowerCase();
    }
  } catch {
    /* noop */
  }
  return "guest";
}

function getHistoryKey(userEmail?: string): string {
  const email = userEmail || getCurrentUserEmail();
  return `sastra_chat_history_${email}`;
}

function getSessionKey(userEmail?: string): string {
  const email = userEmail || getCurrentUserEmail();
  return `sastra_chat_session_${email}`;
}

const TOOLS_KEY = "cambo-use-tools";

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function sanitizeForStorage(messages: Message[]): Message[] {
  return messages.slice(-50).map((m) => ({
    ...m,
    images: m.images ? m.images.map((_, i) => `[Attachment ${i + 1}]`) : undefined,
  }));
}

function save(key: string, value: unknown) {
  try {
    const toSave = Array.isArray(value) ? sanitizeForStorage(value as Message[]) : value;
    localStorage.setItem(key, JSON.stringify(toSave));
  } catch {
    /* noop */
  }
}

/** Interface language (labels, menus). Historically named "response" language. */
export type ResponseLanguage = "km" | "en" | "fr" | "zh";
/** Language of the AI's replies: "auto" answers in the language the user writes in. */
export type ReplyLanguage = "auto" | ResponseLanguage;

const RESPONSE_LANG_KEY = "sastra_response_language";
const REPLY_LANG_KEY = "sastra_reply_language";

/**
 * What the next message is about: a Files document (its full text goes to the AI), or a news story
 * or lesson picked with "@" (the AI reads the story or the lesson).
 */
export type WorkspaceDocRef = MessageRef;

/** Most items one message can carry. */
export const MAX_MESSAGE_REFS = 5;

export const sameRef = (a: MessageRef, b: MessageRef) => a.id === b.id && (a.kind ?? "doc") === (b.kind ?? "doc");

export interface ChatState {
  sessionId: string | null;
  messages: Message[];
  isStreaming: boolean;
  processingStage: "thinking" | "preparing" | "reading_document" | "searching" | "analyzing_document" | "generating" | null;
  generationError: string | null;
  generationStopped: boolean;
  useTools: boolean;
  attachments: Attachment[];
  workspaceDocs: WorkspaceDocRef[];
  responseLanguage: ResponseLanguage;
  replyLanguage: ReplyLanguage;
}

const initialState: ChatState = {
  sessionId: load<string | null>(getSessionKey(), null),
  messages: load<Message[]>(getHistoryKey(), []),
  isStreaming: false,
  processingStage: null,
  generationError: null,
  generationStopped: false,
  useTools: load<boolean>(TOOLS_KEY, true),
  attachments: [],
  workspaceDocs: [],
  responseLanguage: load<ResponseLanguage>(RESPONSE_LANG_KEY, "km"),
  replyLanguage: load<ReplyLanguage>(REPLY_LANG_KEY, "auto"),
};

const chatSlice = createSlice({
  name: "chat",
  initialState,
  reducers: {
    switchUserChat(state, action: PayloadAction<string | undefined>) {
      const email = action.payload || getCurrentUserEmail();
      state.sessionId = load<string | null>(getSessionKey(email), null);
      state.messages = load<Message[]>(getHistoryKey(email), []);
      state.isStreaming = false;
      state.processingStage = null;
      state.generationError = null;
      state.generationStopped = false;
      state.attachments = [];
      state.workspaceDocs = [];
    },
    addMessage(state, action: PayloadAction<Message>) {
      state.messages.push(action.payload);
      save(getHistoryKey(), state.messages);
    },
    setMessages(state, action: PayloadAction<Message[]>) {
      state.messages = action.payload;
      save(getHistoryKey(), state.messages);
    },
    setSessionId(state, action: PayloadAction<string>) {
      state.sessionId = action.payload;
      save(getSessionKey(), action.payload);
    },
    setStreaming(state, action: PayloadAction<boolean>) {
      state.isStreaming = action.payload;
      if (!action.payload) state.processingStage = null;
    },
    setProcessingStage(state, action: PayloadAction<ChatState["processingStage"]>) {
      state.processingStage = action.payload;
    },
    setGenerationError(state, action: PayloadAction<string | null>) {
      state.generationError = action.payload;
    },
    setGenerationStopped(state, action: PayloadAction<boolean>) {
      state.generationStopped = action.payload;
    },
    clearLastAssistant(state) {
      const last = state.messages[state.messages.length - 1];
      if (last?.role === "assistant") {
        last.content = "";
        last.tool_calls = undefined;
        last.citations = undefined;
      }
    },
    setUseTools(state, action: PayloadAction<boolean>) {
      state.useTools = action.payload;
      save(TOOLS_KEY, action.payload);
    },
    addAttachment(state, action: PayloadAction<Attachment>) {
      state.attachments.push(action.payload);
    },
    removeAttachment(state, action: PayloadAction<string>) {
      state.attachments = state.attachments.filter((a) => a.id !== action.payload);
    },
    clearAttachments(state) {
      state.attachments = [];
    },
    setWorkspaceDocs(state, action: PayloadAction<WorkspaceDocRef[]>) {
      state.workspaceDocs = action.payload.slice(0, MAX_MESSAGE_REFS);
    },
    /** One item picked with "@" (once each, up to MAX_MESSAGE_REFS). */
    addWorkspaceDoc(state, action: PayloadAction<WorkspaceDocRef>) {
      if (state.workspaceDocs.length >= MAX_MESSAGE_REFS || state.workspaceDocs.some((d) => sameRef(d, action.payload))) return;
      state.workspaceDocs.push(action.payload);
    },
    removeWorkspaceDoc(state, action: PayloadAction<string>) {
      state.workspaceDocs = state.workspaceDocs.filter((d) => d.id !== action.payload);
    },
    appendToLastAssistant(state, action: PayloadAction<string>) {
      const last = state.messages[state.messages.length - 1];
      if (last && last.role === "assistant") {
        last.content += action.payload;
      }
    },
    persistChat(state) {
      save(getHistoryKey(), state.messages);
    },
    setAssistantMeta(state, action: PayloadAction<{ tool_calls?: ToolCall[]; citations?: Citation[] }>) {
      const last = state.messages[state.messages.length - 1];
      if (last && last.role === "assistant") {
        if (action.payload.tool_calls) last.tool_calls = action.payload.tool_calls;
        if (action.payload.citations) last.citations = action.payload.citations;
        save(getHistoryKey(), state.messages);
      }
    },
    resetChat(state, action: PayloadAction<string | undefined>) {
      const email = action?.payload || getCurrentUserEmail();
      state.sessionId = null;
      state.messages = [];
      state.isStreaming = false;
      state.processingStage = null;
      state.generationError = null;
      state.generationStopped = false;
      state.attachments = [];
      state.workspaceDocs = [];
      try {
        localStorage.removeItem(getHistoryKey(email));
        localStorage.removeItem(getSessionKey(email));
      } catch {
        /* noop */
      }
    },
    setResponseLanguage(state, action: PayloadAction<ResponseLanguage>) {
      state.responseLanguage = action.payload;
      save(RESPONSE_LANG_KEY, action.payload);
    },
    setReplyLanguage(state, action: PayloadAction<ReplyLanguage>) {
      state.replyLanguage = action.payload;
      save(REPLY_LANG_KEY, action.payload);
    },
  },
});

export const {
  switchUserChat,
  addMessage,
  setMessages,
  setSessionId,
  setStreaming,
  setProcessingStage,
  setGenerationError,
  setGenerationStopped,
  clearLastAssistant,
  setUseTools,
  addAttachment,
  removeAttachment,
  clearAttachments,
  setWorkspaceDocs,
  addWorkspaceDoc,
  removeWorkspaceDoc,
  appendToLastAssistant,
  persistChat,
  setAssistantMeta,
  resetChat,
  setResponseLanguage,
  setReplyLanguage,
} = chatSlice.actions;

export default chatSlice.reducer;
