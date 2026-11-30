import { API_BASE, authHeaders } from "../../config/api";
import type { ReplyLanguage } from "../chat/chatSlice";
import { QUICK_ACTION_IDS, SUGGESTION_LANGUAGES, type QuickActionId, type SuggestionSet } from "./types";

export interface SuggestionsRequest {
  session_id: string;
  /** The start of the latest user message on screen: the server only answers for that turn. */
  user_message_start: string;
  reply_language: ReplyLanguage;
  refresh?: boolean;
  /** Questions already shown for this turn. */
  exclude?: string[];
  context?: ("documents" | "images")[];
}

export class SuggestionsError extends Error {
  status: number;

  constructor(status: number, message = `HTTP ${status}`) {
    super(message);
    this.status = status;
  }
}

/** The first characters of a message, by whole characters (never half an emoji). */
export function messageStart(text: string): string {
  return Array.from(text || "").slice(0, 500).join("");
}

function isSuggestionSet(data: unknown): data is SuggestionSet {
  const d = data as SuggestionSet;
  return !!d && Array.isArray(d.quick_actions) && Array.isArray(d.follow_up_questions) && typeof d.turn_id === "string";
}

export async function fetchSuggestions(body: SuggestionsRequest, signal?: AbortSignal): Promise<SuggestionSet> {
  const res = await fetch(`${API_BASE}/api/chat/suggestions`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    signal,
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = (data as { detail?: unknown } | null)?.detail;
    throw new SuggestionsError(res.status, typeof detail === "string" ? detail : undefined);
  }
  if (!isSuggestionSet(data)) throw new SuggestionsError(502, "Unexpected suggestions response");
  // Only what the page knows how to show.
  return {
    ...data,
    language: SUGGESTION_LANGUAGES.includes(data.language) ? data.language : "en",
    quick_actions: data.quick_actions.filter((a): a is QuickActionId => (QUICK_ACTION_IDS as readonly string[]).includes(a)),
    follow_up_questions: data.follow_up_questions.filter((q) => q && typeof q.question === "string" && q.question.trim()),
  };
}
