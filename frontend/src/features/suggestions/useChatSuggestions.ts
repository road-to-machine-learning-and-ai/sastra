import { useCallback, useEffect, useRef, useState } from "react";
import type { ReplyLanguage } from "../chat/chatSlice";
import { fetchSuggestions, messageStart, SuggestionsError } from "./suggestionsApi";
import type { SuggestionSet } from "./types";

/**
 * idle: nothing to suggest for (no finished reply). loading: first request for this reply.
 * ready: suggestions shown. refreshing: new questions on the way, the old ones still shown.
 * error: the request failed (can be retried). hidden: the server has nothing for this reply
 * (e.g. the conversation moved on), so nothing is shown.
 */
export type SuggestionsStatus = "idle" | "loading" | "ready" | "refreshing" | "error" | "hidden";

/** Refreshes the server allows per reply (services/chat_suggestions.py MAX_REFRESHES_PER_TURN). */
export const MAX_REFRESHES = 5;

interface CacheEntry {
  data: SuggestionSet;
  /** Every question shown for this reply, so a refresh asks for new ones. */
  shown: string[];
  refreshes: number;
}

// Suggestions per reply for this page's lifetime: reopening a conversation shows them at once.
const cache = new Map<string, CacheEntry>();

export function clearSuggestionsCache() {
  cache.clear();
}

export interface SuggestionsTarget {
  sessionId: string;
  /** The reply's user message: the server checks it's still the latest turn. */
  userMessage: string;
  /** Identifies the reply (its timestamp). */
  replyKey: string;
  replyLanguage: ReplyLanguage;
  context: ("documents" | "images")[];
}

/** Suggestions for the latest finished reply; `target` null while there is none (e.g. streaming). */
export function useChatSuggestions(target: SuggestionsTarget | null) {
  const key = target ? `${target.sessionId}|${target.replyKey}|${target.replyLanguage}` : null;
  const [state, setState] = useState<{ key: string | null; status: SuggestionsStatus; data: SuggestionSet | null; limitReached: boolean }>(
    { key: null, status: "idle", data: null, limitReached: false },
  );
  const [attempt, setAttempt] = useState(0);
  const targetRef = useRef(target);
  targetRef.current = target;
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    const current = targetRef.current;
    if (!key || !current) {
      setState({ key: null, status: "idle", data: null, limitReached: false });
      return;
    }
    const cached = cache.get(key);
    if (cached) {
      setState({ key, status: "ready", data: cached.data, limitReached: cached.refreshes >= MAX_REFRESHES });
      return;
    }
    const controller = new AbortController();
    setState({ key, status: "loading", data: null, limitReached: false });
    fetchSuggestions(
      {
        session_id: current.sessionId,
        user_message_start: messageStart(current.userMessage),
        reply_language: current.replyLanguage,
        context: current.context,
      },
      controller.signal,
    )
      .then((data) => {
        // A set without questions isn't kept: "Try again" (or reopening) asks again.
        if (!data.follow_ups_failed) {
          cache.set(key, { data, shown: data.follow_up_questions.map((q) => q.question), refreshes: 0 });
        }
        setState({ key, status: "ready", data, limitReached: false });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return; // another reply or conversation now
        const status = error instanceof SuggestionsError ? error.status : 0;
        setState({ key, status: status === 404 || status === 409 ? "hidden" : "error", data: null, limitReached: false });
      });
    return () => controller.abort();
  }, [key, attempt]);

  /** Three other questions for the same reply (the answer itself isn't regenerated). */
  const refresh = useCallback(async () => {
    const current = targetRef.current;
    const entry = key ? cache.get(key) : undefined;
    if (!key || !current || !entry || state.status !== "ready" || entry.refreshes >= MAX_REFRESHES) return;
    setState((s) => ({ ...s, status: "refreshing" }));
    try {
      const data = await fetchSuggestions({
        session_id: current.sessionId,
        user_message_start: messageStart(current.userMessage),
        reply_language: current.replyLanguage,
        context: current.context,
        refresh: true,
        exclude: entry.shown.slice(-15),
      });
      entry.refreshes += 1;
      // Keep the questions on screen when there are no new ones.
      const next = data.follow_up_questions.length > 0 ? data : { ...entry.data, quick_actions: data.quick_actions };
      entry.data = next;
      entry.shown.push(...data.follow_up_questions.map((q) => q.question));
      if (keyRef.current === key) {
        setState({ key, status: "ready", data: next, limitReached: entry.refreshes >= MAX_REFRESHES || data.follow_up_questions.length === 0 });
      }
    } catch (error) {
      const limited = error instanceof SuggestionsError && error.status === 429;
      if (limited) entry.refreshes = MAX_REFRESHES;
      if (keyRef.current === key) setState((s) => ({ ...s, status: "ready", limitReached: limited || s.limitReached }));
    }
  }, [key, state.status]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const current = state.key === key ? state : { key, status: key ? ("loading" as const) : ("idle" as const), data: null, limitReached: false };
  return { status: current.status, data: current.data, limitReached: current.limitReached, refresh, retry };
}
