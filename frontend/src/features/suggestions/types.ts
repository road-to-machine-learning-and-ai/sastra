import type { ReplyLanguage } from "../chat/chatSlice";

/** Quick actions the server can pick for an answer (the page writes their messages). */
export const QUICK_ACTION_IDS = [
  "explain_more",
  "summarize",
  "create_table",
  "find_sources",
  "translate",
  "get_examples",
  "generate_code",
  "create_quiz",
  "compare",
  "create_document",
  "extract_text",
] as const;
export type QuickActionId = (typeof QUICK_ACTION_IDS)[number];

/** A conversation's language: suggested questions and action messages are written in it. */
export type SuggestionLanguage = "km" | "en" | "fr" | "zh";
export const SUGGESTION_LANGUAGES: SuggestionLanguage[] = ["km", "en", "fr", "zh"];

export interface FollowUpQuestion {
  id: string;
  question: string;
  /** One of the icon names in catalog.ts (FOLLOW_UP_ICONS). */
  icon: string;
  /** A small photo from Wikimedia Commons, or null (the icon is shown instead). */
  image_url: string | null;
}

/** Suggestions for one turn, as returned by POST /api/chat/suggestions. */
export interface SuggestionSet {
  turn_id: string;
  language: SuggestionLanguage;
  /** What the answer is about, in a few words: "find sources" searches for it. */
  topic: string;
  quick_actions: QuickActionId[];
  follow_up_questions: FollowUpQuestion[];
  /** No questions could be made this time (quick actions are still there). */
  follow_ups_failed: boolean;
}

export interface SuggestionSendOptions {
  /** This reply's language, e.g. the target of "Translate". */
  replyLanguage?: ReplyLanguage;
  /** Images to send with the message ("Extract text" reads the conversation's images again). */
  images?: string[];
}
