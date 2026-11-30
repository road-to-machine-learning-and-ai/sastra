import { describe, expect, it } from "vitest";
import type { Message, MessageRef } from "../../types/chat";
import { conversationDocIds, conversationRefs, MAX_CONTEXT_REFS, refKind } from "./conversationDocs";

const user = (documents?: MessageRef[]): Message => ({ role: "user", content: "q", timestamp: "", documents });
const reply: Message = { role: "assistant", content: "a", timestamp: "" };

describe("conversationDocIds", () => {
  it("sends nothing when no document was ever attached", () => {
    expect(conversationDocIds([user(), reply], [])).toEqual([]);
  });

  it("keeps a document sent earlier in the conversation for follow-up questions", () => {
    const messages = [user([{ id: "report", name: "report.pdf" }]), reply, user(), reply];
    expect(conversationDocIds(messages, [])).toEqual(["report"]);
  });

  it("puts newly attached documents first, then earlier ones newest first, without repeats", () => {
    const messages = [user([{ id: "a", name: "a" }]), reply, user([{ id: "b", name: "b" }]), reply];
    expect(conversationDocIds(messages, [{ id: "c" }, { id: "a" }])).toEqual(["c", "a", "b"]);
  });

  it("caps how many documents go with one message", () => {
    const messages = ["1", "2", "3", "4", "5", "6"].map((id) => user([{ id, name: id }]));
    expect(conversationDocIds(messages, [])).toEqual(["6", "5", "4", "3", "2"]);
  });
});

describe("news stories and lessons picked with @", () => {
  const story = { id: "s1", name: "Rice exports rise", kind: "news" as const };
  const lesson = { id: "english/articles", name: "Articles", kind: "lesson" as const };
  const doc = { id: "report", name: "report.pdf" };

  it("keeps documents and the other kinds apart", () => {
    const messages = [user([doc, story]), reply];
    expect(conversationDocIds(messages, [lesson])).toEqual(["report"]);
    expect(conversationRefs(messages, [lesson])).toEqual([
      { kind: "lesson", id: "english/articles", attached: true },
      { kind: "news", id: "s1", attached: false },
    ]);
  });

  it("marks only this message's items as attached, without repeats", () => {
    const messages = [user([story]), reply, user([lesson]), reply];
    expect(conversationRefs(messages, [story])).toEqual([
      { kind: "news", id: "s1", attached: true },
      { kind: "lesson", id: "english/articles", attached: false },
    ]);
    expect(refKind(doc)).toBe("doc");
  });

  it("caps how many go with one message", () => {
    const messages = Array.from({ length: 12 }, (_, i) => user([{ id: `s${i}`, name: `${i}`, kind: "news" }]));
    const refs = conversationRefs(messages, []);
    expect(refs).toHaveLength(MAX_CONTEXT_REFS);
    expect(refs[0].id).toBe("s11");
  });
});
