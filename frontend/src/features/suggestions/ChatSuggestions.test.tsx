import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../store";
import { setReplyLanguage, setResponseLanguage, setSessionId } from "../chat/chatSlice";
import type { Message } from "../../types/chat";
import ChatSuggestions from "./ChatSuggestions";
import { clearSuggestionsCache } from "./useChatSuggestions";
import type { SuggestionSendOptions, SuggestionSet } from "./types";

type OnSend = (text: string, opts?: SuggestionSendOptions) => void;

const EN_SET: SuggestionSet = {
  turn_id: "t1",
  language: "en",
  topic: "Angkor Wat history",
  quick_actions: ["explain_more", "summarize", "create_table", "find_sources", "translate", "get_examples"],
  follow_up_questions: [
    { id: "q1", question: "When was Angkor Wat built?", icon: "landmark", image_url: "https://upload.wikimedia.org/a.jpg" },
    { id: "q2", question: "What are the key architectural features of Angkor Wat?", icon: "building", image_url: null },
    { id: "q3", question: "Summarize the history of Angkor Wat in a table.", icon: "table", image_url: null },
  ],
  follow_ups_failed: false,
};

function conversation(session = "s1", question = "Tell me about Angkor Wat"): Message[] {
  return [
    { role: "user", content: question, timestamp: `${session}-1` },
    { role: "assistant", content: "Angkor Wat is a symbol of Khmer civilization…", timestamp: `${session}-2` },
  ];
}

type Reply = SuggestionSet | { status: number } | Promise<Response>;

/** fetch answers the suggestion requests with these replies in turn; returns the request bodies. */
function stubFetch(...replies: Reply[]) {
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    const reply = replies.length > 1 ? replies.shift()! : replies[0];
    if (reply instanceof Promise) return reply;
    if ("status" in reply && !("turn_id" in reply)) return new Response(JSON.stringify({ detail: "no" }), { status: reply.status });
    return new Response(JSON.stringify(reply), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  return bodies;
}

function setup(options: { session?: string; replyLanguage?: "auto" | "km" | "en" } = {}) {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  store.dispatch(setReplyLanguage(options.replyLanguage ?? "auto"));
  store.dispatch(setSessionId(options.session ?? "s1"));
  return store;
}

function show(store: ReturnType<typeof makeStore>, messages: Message[], extra: { isStreaming?: boolean } = {}) {
  const onSend = vi.fn<OnSend>();
  const view = render(
    <Provider store={store}>
      <ChatSuggestions messages={messages} isStreaming={extra.isStreaming ?? false} generationError={null} generationStopped={false} onSend={onSend} />
    </Provider>,
  );
  return { ...view, onSend };
}

beforeEach(() => clearSuggestionsCache());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("chat suggestions", () => {
  it("shows quick actions and follow-up questions for the latest finished reply", async () => {
    const bodies = stubFetch(EN_SET);
    const { container } = show(setup(), conversation());
    expect(await screen.findByText("When was Angkor Wat built?")).toBeTruthy();
    // No visible headings; each part keeps its name for screen readers.
    expect(screen.queryByText("Continue with quick actions")).toBeNull();
    expect(screen.queryByText("Suggested follow-up questions")).toBeNull();
    expect(screen.getByRole("region", { name: "Continue with quick actions" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Suggested follow-up questions" })).toBeTruthy();
    for (const label of ["Explain more", "Summarize", "Create a table", "Find sources", "Translate", "Get examples"]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
    // The first question has a photo; the others show their icon in a box the same size.
    expect([...container.querySelectorAll("img")].map((img) => img.getAttribute("src"))).toEqual(["https://upload.wikimedia.org/a.jpg"]);
    expect(bodies[0]).toMatchObject({ session_id: "s1", user_message_start: "Tell me about Angkor Wat", reply_language: "auto", context: [] });
  });

  it("isn't shown while a reply is streaming, and asks nothing", () => {
    const bodies = stubFetch(EN_SET);
    const { container } = show(setup(), conversation(), { isStreaming: true });
    expect(container.innerHTML).toBe("");
    expect(bodies).toHaveLength(0);
  });

  it("sends quick actions as messages in the conversation's language, once", async () => {
    stubFetch({ ...EN_SET, language: "km", topic: "ប្រវត្តិអង្គរវត្ត" });
    const { onSend } = show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Find sources" }));
    expect(onSend).toHaveBeenCalledWith(
      "សូមស្វែងរកលើអ៊ីនធឺណិតនូវប្រភពដែលគួរឱ្យទុកចិត្តអំពី ប្រវត្តិអង្គរវត្ត ដែលគាំទ្រចម្លើយមុនរបស់អ្នក ព្រមទាំងតំណភ្ជាប់។",
      undefined,
    );
    // No second message from a double click.
    fireEvent.click(screen.getByRole("button", { name: "Summarize" }));
    fireEvent.click(screen.getByRole("button", { name: /Ask: When was Angkor Wat built\?/ }));
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("names the answer's topic, so the reply stays on it", async () => {
    stubFetch({ ...EN_SET, language: "km", topic: "អាំងតេក្រាល" });
    const { onSend } = show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Explain more" }));
    expect(onSend).toHaveBeenCalledWith("សូមពន្យល់ចម្លើយមុនរបស់អ្នកអំពី អាំងតេក្រាល ឱ្យបានលម្អិតបន្ថែម។", undefined);
  });

  it("sends the conversation's images again to extract their text, and isn't offered without them", async () => {
    const withExtract = { ...EN_SET, quick_actions: ["extract_text", "explain_more"] as SuggestionSet["quick_actions"] };
    stubFetch(withExtract);
    const messages = conversation();
    messages[0] = { ...messages[0], images: ["data:image/png;base64,AAAA"] };
    const { onSend } = show(setup(), messages);
    fireEvent.click(await screen.findByRole("button", { name: "Extract text" }));
    expect(onSend).toHaveBeenCalledWith("Extract all the text from the images I attached.", { images: ["data:image/png;base64,AAAA"] });

    // After a reload the page only has placeholders for the images: nothing to send.
    cleanup();
    clearSuggestionsCache();
    stubFetch(withExtract);
    const reloaded = conversation();
    reloaded[0] = { ...reloaded[0], images: ["[Attachment 1]"] };
    show(setup(), reloaded);
    await screen.findByRole("button", { name: "Explain more" });
    expect(screen.queryByRole("button", { name: "Extract text" })).toBeNull();
  });

  it("asks a follow-up question when its card is clicked", async () => {
    stubFetch(EN_SET);
    const { onSend } = show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Ask: What are the key architectural features of Angkor Wat?" }));
    expect(onSend).toHaveBeenCalledWith("What are the key architectural features of Angkor Wat?", undefined);
  });

  it("translates into the language picked, and answers in it", async () => {
    stubFetch({ ...EN_SET, language: "km" });
    const { onSend } = show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Translate" }));
    expect(screen.queryByRole("button", { name: "Khmer" })).toBeNull(); // already the conversation's language
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(onSend).toHaveBeenCalledWith("សូមបកប្រែចម្លើយមុនរបស់អ្នកជាភាសាអង់គ្លេស។", { replyLanguage: "en" });
  });

  it("refreshes the questions without repeating them", async () => {
    const fresh = { ...EN_SET, follow_up_questions: [{ id: "q1", question: "Who built Angkor Thom?", icon: "landmark", image_url: null }] };
    const bodies = stubFetch(EN_SET, fresh);
    show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("Who built Angkor Thom?")).toBeTruthy();
    expect(screen.queryByText("When was Angkor Wat built?")).toBeNull();
    expect(bodies[1]).toMatchObject({ refresh: true, exclude: EN_SET.follow_up_questions.map((q) => q.question) });
  });

  it("says when no more questions can be made, and stops offering a refresh", async () => {
    stubFetch(EN_SET, { status: 429 });
    show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("That's all the new questions for this answer.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
    expect(screen.getByText("When was Angkor Wat built?")).toBeTruthy(); // still there
  });

  it("offers to try again when suggestions fail, without touching the chat", async () => {
    const bodies = stubFetch({ status: 500 }, EN_SET);
    show(setup(), conversation());
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("When was Angkor Wat built?")).toBeTruthy();
    expect(bodies).toHaveLength(2);
  });

  it("shows nothing when the conversation has moved on", async () => {
    stubFetch({ status: 409 });
    const { container } = show(setup(), conversation());
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("never shows one conversation's suggestions in another", async () => {
    let answerFirst: (r: Response) => void = () => {};
    const first = new Promise<Response>((resolve) => { answerFirst = resolve; });
    const other = { ...EN_SET, turn_id: "t2", follow_up_questions: [{ id: "q1", question: "What is Bayon famous for?", icon: "landmark", image_url: null }] };
    stubFetch(first, other);
    const store = setup();
    const { rerender, onSend } = show(store, conversation());
    // The user opens another conversation before the first suggestions arrive.
    act(() => { store.dispatch(setSessionId("s2")); });
    rerender(
      <Provider store={store}>
        <ChatSuggestions messages={conversation("s2", "Tell me about Bayon")} isStreaming={false} generationError={null} generationStopped={false} onSend={onSend} />
      </Provider>,
    );
    expect(await screen.findByText("What is Bayon famous for?")).toBeTruthy();
    await act(async () => { answerFirst(new Response(JSON.stringify(EN_SET), { status: 200 })); });
    expect(screen.queryByText("When was Angkor Wat built?")).toBeNull();
  });

  it("reuses suggestions when a conversation is opened again", async () => {
    const bodies = stubFetch(EN_SET);
    const store = setup();
    show(store, conversation());
    await screen.findByText("When was Angkor Wat built?");
    cleanup();
    show(store, conversation());
    expect(await screen.findByText("When was Angkor Wat built?")).toBeTruthy();
    expect(bodies).toHaveLength(1);
  });

  it("falls back to the icon when a photo can't load", async () => {
    stubFetch(EN_SET);
    const { container } = show(setup(), conversation());
    await screen.findByText("When was Angkor Wat built?");
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
  });

  it("tells the server about attached images and documents", async () => {
    const bodies = stubFetch(EN_SET);
    const messages = conversation();
    messages[0] = { ...messages[0], images: ["data:image/png;base64,AAAA"], documents: [{ id: "f1", name: "a.pdf" }] };
    show(setup(), messages);
    await screen.findByText("When was Angkor Wat built?");
    expect(bodies[0].context).toEqual(["documents", "images"]);
  });
});
