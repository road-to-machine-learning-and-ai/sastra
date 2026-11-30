import type { Message, MessageRef, RefKind } from "../../types/chat";

/** Most Files documents sent with one message (the backend also caps their total length). */
export const MAX_DOCS_PER_MESSAGE = 5;
/** Most news stories and lessons sent with one message (the backend's limit). */
export const MAX_CONTEXT_REFS = 10;

/** A ref saved before news and lessons could be attached is a Files document. */
export const refKind = (ref: { id: string; kind?: RefKind }): RefKind => ref.kind ?? "doc";

/** A news story or lesson for the chat request's `context_refs`. */
export interface ContextRefPayload {
  kind: "news" | "lesson";
  id: string;
  /** It came with this very message (the others were attached earlier in the conversation). */
  attached: boolean;
}

/**
 * Which Files documents to send with a new message: the ones attached to it now, then the ones
 * attached earlier in this conversation (most recent first). So once a document has been sent,
 * follow-up questions are still answered from it, without it staying pinned in the input box.
 */
export function conversationDocIds(messages: Message[], attachedNow: MessageRef[] | { id: string }[]): string[] {
  const ids: string[] = (attachedNow as MessageRef[]).filter((d) => refKind(d) === "doc").map((d) => d.id);
  for (let i = messages.length - 1; i >= 0; i--) {
    for (const doc of messages[i].documents ?? []) if (refKind(doc) === "doc") ids.push(doc.id);
  }
  return [...new Set(ids)].slice(0, MAX_DOCS_PER_MESSAGE);
}

/** The same for news stories and lessons picked with "@": this message's first, then earlier ones. */
export function conversationRefs(messages: Message[], attachedNow: MessageRef[]): ContextRefPayload[] {
  const out: ContextRefPayload[] = [];
  const seen = new Set<string>();
  const add = (ref: MessageRef, attached: boolean) => {
    const kind = refKind(ref);
    if (kind === "doc" || seen.has(`${kind}:${ref.id}`)) return;
    seen.add(`${kind}:${ref.id}`);
    out.push({ kind, id: ref.id, attached });
  };
  for (const ref of attachedNow) add(ref, true);
  for (let i = messages.length - 1; i >= 0; i--) {
    for (const ref of messages[i].documents ?? []) add(ref, false);
  }
  return out.slice(0, MAX_CONTEXT_REFS);
}
