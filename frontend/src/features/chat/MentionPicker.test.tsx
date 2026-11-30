import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../config/api", () => ({
  API_BASE: "http://test.local",
  AUTH_TOKEN_KEY: "sastra_auth_token",
  authHeaders: (extra: Record<string, string> = {}) => ({ ...extra, Authorization: "Bearer tok" }),
  resolveApiBase: () => "",
  downloadAuthenticated: vi.fn(async () => undefined),
}));

import { makeStore } from "../../store";
import { setResponseLanguage } from "./chatSlice";
import ChatInput from "../../components/ChatInput";

const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });

const FILES = [
  { id: "f1", folder_id: "d1", name: "Budget 2026.pdf", mime_type: "application/pdf", status: "ready", word_count: 1200, updated_at: 2, created_at: 1 },
  { id: "f2", folder_id: "d1", name: "Scan.png", mime_type: "image/png", status: "processing", word_count: 0, updated_at: 1, created_at: 1 },
];
const STORIES = [
  { id: "a".repeat(64), title: "Rice exports rise", url: "https://x/1", source: "Khmer Times", published_at: "2026-11-29T08:00:00+00:00", region: "Cambodia" },
  { id: "b".repeat(64), title: "New bridge opens", url: "https://x/2", source: "Phnom Penh Post", published_at: "2026-11-30T08:00:00+00:00", region: "Cambodia" },
];
const ENGLISH = { id: "english", en: "English Language", km: "ភាសាអង់គ្លេស", icon: "languages", available: true, desc_en: "", desc_km: "", lessons: 2 };
const TREE = {
  id: "english", en: "English Language", km: "ភាសាអង់គ្លេស",
  children: [{ id: "exams", en: "English exams", km: "ការប្រឡង", children: [
    { id: "ielts-speaking", en: "IELTS Speaking", km: "IELTS Speaking" },
    { id: "toefl", en: "TOEFL iBT", km: "TOEFL iBT" },
  ] }],
};

function mockApi() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(req.url).pathname;
    calls.push(path);
    if (path === "/api/workspace/files") return json(FILES);
    if (path === "/api/workspace/folders") return json([{ id: "d1", name: "Finance", file_count: 2 }]);
    if (path === "/api/news/briefing") return json({ fetched_at: "", stories: STORIES });
    if (path === "/api/learn/majors") return json([ENGLISH, { ...ENGLISH, id: "law", available: false }]);
    if (path === "/api/learn/majors/english") return json({ major: ENGLISH, tree: TREE, ready: ["ielts-speaking"] });
    return new Response("{}", { status: 404 });
  });
  return calls;
}

function show() {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  const onSend = vi.fn();
  render(
    <Provider store={store}>
      <ChatInput onSend={onSend} onStop={vi.fn()} disabled={false} isStreaming={false} onOpenDocuments={vi.fn()} />
    </Provider>,
  );
  const box = screen.getByRole("textbox", { name: "Ask Sastra AI anything…" }) as HTMLTextAreaElement;
  const type = (value: string) => fireEvent.change(box, { target: { value } });
  return { store, onSend, box, type };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the chat box's @ menu", () => {
  it("offers documents, news and learning, and attaches the picked story", async () => {
    const calls = mockApi();
    const { store, box, type } = show();
    type("Explain @");
    const menu = screen.getByRole("listbox", { name: "Add to your message" });
    expect(within(menu).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "DocumentsFiles in your folders", "NewsLatest stories", "LearningLessons from each major",
    ]);
    expect(calls).toEqual([]); // nothing loads until a list is opened

    fireEvent.click(within(menu).getByRole("option", { name: /News/ }));
    const news = await screen.findByRole("listbox", { name: "News" });
    // Newest first, with source and date.
    const stories = await within(news).findAllByRole("option");
    expect(stories[0].textContent).toContain("New bridge opens");
    expect(stories[0].textContent).toContain("Phnom Penh Post");
    fireEvent.click(within(news).getByRole("option", { name: /Rice exports rise/ }));

    // The story is attached, the "@" is gone, and the menu is closed.
    expect(store.getState().chat.workspaceDocs).toEqual([{ kind: "news", id: "a".repeat(64), name: "Rice exports rise" }]);
    expect(box.value).toBe("Explain ");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByTitle("News story: Rice exports rise")).toBeTruthy();
  });

  it("searches everything from the first page, and Enter picks", async () => {
    mockApi();
    const { store, box, type } = show();
    type("Practise @ielts");
    const menu = screen.getByRole("listbox", { name: "Add to your message" });
    const option = await within(menu).findByRole("option", { name: /IELTS Speaking/ });
    expect(option.textContent).toContain("English Language › English exams"); // where it sits
    expect(within(menu).getByText("Learning")).toBeTruthy(); // grouped by source
    fireEvent.keyDown(box, { key: "Enter" });
    expect(store.getState().chat.workspaceDocs).toEqual([{ kind: "lesson", id: "english/ielts-speaking", name: "IELTS Speaking" }]);
    expect(box.value).toBe("Practise ");
  });

  it("goes major by major in Learning, and back with Backspace", async () => {
    mockApi();
    const { type, box } = show();
    type("@");
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Learning/ }));
    const learning = await screen.findByRole("listbox", { name: "Learning" });
    fireEvent.click(await within(learning).findByRole("option", { name: /English Language/ }));
    const topics = await screen.findByRole("listbox", { name: "English Language" });
    expect(within(topics).getAllByRole("option").map((o) => o.textContent?.split("English")[0])).toEqual(["", "IELTS Speaking", "TOEFL iBT"]);
    expect(within(topics).getByLabelText("Lesson written")).toBeTruthy(); // IELTS Speaking is ready
    fireEvent.keyDown(box, { key: "Backspace" });
    expect(screen.getByRole("listbox", { name: "Learning" })).toBeTruthy();
    expect(box.value).toBe("@");
  });

  it("only offers documents that are ready", async () => {
    mockApi();
    const { store, type } = show();
    type("@");
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Documents/ }));
    const docs = await screen.findByRole("listbox", { name: "Documents" });
    const scan = await within(docs).findByRole("option", { name: /Scan.png/ });
    expect(scan.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(scan);
    expect(store.getState().chat.workspaceDocs).toEqual([]);
    fireEvent.click(within(docs).getByRole("option", { name: /Budget 2026.pdf/ }));
    expect(store.getState().chat.workspaceDocs).toEqual([{ kind: "doc", id: "f1", name: "Budget 2026.pdf" }]);
  });

  it("stays out of the way: Esc hides it, and e-mail addresses don't open it", async () => {
    mockApi();
    const { box, type, onSend } = show();
    type("write to sok@example.com");
    expect(screen.queryByRole("listbox")).toBeNull();
    type("hello @");
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(box.value).toBe("hello @");
    // With the menu closed, Enter sends as usual.
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(onSend).toHaveBeenCalledWith("hello @"));
  });
});
