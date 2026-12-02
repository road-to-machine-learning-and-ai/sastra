import { configureStore } from "@reduxjs/toolkit";
import { chatApi } from "./features/chat/chatApi";
import { authApi } from "./features/auth/authApi";
import chatReducer from "./features/chat/chatSlice";
import authReducer from "./features/auth/authSlice";
import modesReducer from "./features/modes/modesSlice";
import pinReducer from "./features/pin/pinSlice";
import providerReducer from "./features/provider/providerSlice";
import themeReducer from "./features/theme/themeSlice";
import conversationsReducer from "./features/conversations/conversationsSlice";
import documentsReducer from "./features/documents/documentsSlice";
import agentReducer from "./features/agent/agentSlice";
import { workspaceApi } from "./features/workspace/workspaceApi";
import { learningApi } from "./features/learning/learningApi";
import { newsApi } from "./features/news/newsApi";
import { codeLabApi } from "./features/codelab/codeLabApi";

/** A fresh store; tests use this to start from a clean state. */
export function makeStore() {
  return configureStore({
    reducer: {
      chat: chatReducer,
      auth: authReducer,
      modes: modesReducer,
      pin: pinReducer,
      provider: providerReducer,
      theme: themeReducer,
      conversations: conversationsReducer,
      documents: documentsReducer,
      agent: agentReducer,
      [chatApi.reducerPath]: chatApi.reducer,
      [authApi.reducerPath]: authApi.reducer,
      [workspaceApi.reducerPath]: workspaceApi.reducer,
      [learningApi.reducerPath]: learningApi.reducer,
      [newsApi.reducerPath]: newsApi.reducer,
      [codeLabApi.reducerPath]: codeLabApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }).concat(chatApi.middleware, authApi.middleware, workspaceApi.middleware, learningApi.middleware, newsApi.middleware, codeLabApi.middleware),
  });
}

export const store = makeStore();

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
