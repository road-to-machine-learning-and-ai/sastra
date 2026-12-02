import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import { setResponseLanguage } from "../chat/chatSlice";
import LearningView from "./LearningView";
import type { RoadmapNode } from "./learningApi";
import { continueLesson, EDGE, GAP_X, layoutMap, lessonsAfter, lessonsUnder, nextLesson, panInto, pathTo } from "./roadmap";
import { lessonsThisWeek, startOfWeek } from "./progress";
import { parseHash, routeToHash } from "../../lib/route";

const TREE: RoadmapNode = {
  id: "cs", en: "Computer Science", km: "វិទ្យាសាស្ត្រកុំព្យូទ័រ",
  children: [
    { id: "systems", en: "Computer systems", km: "ប្រព័ន្ធកុំព្យូទ័រ", children: [
      { id: "unix-linux", en: "Unix and Linux", km: "Unix និង Linux" },
      { id: "file-systems", en: "Files and file systems", km: "ឯកសារ និងប្រព័ន្ធឯកសារ" },
    ] },
    { id: "devops", en: "DevOps", km: "DevOps", children: [{ id: "dockerfile", en: "Building images with a Dockerfile", km: "Dockerfile" }] },
  ],
};

describe("roadmap helpers", () => {
  it("lays the map out from the left, each open branch centred on its children", () => {
    const size = () => ({ w: 100, h: 40 });
    const closed = layoutMap(TREE, new Set(["cs"]), size);
    expect(closed.nodes.map((n) => n.node.id)).toEqual(["cs", "systems", "devops"]);
    const [root, a, b] = closed.nodes;
    expect(a.x).toBe(root.x + root.w + GAP_X);
    expect(root.y + root.h / 2).toBeCloseTo((a.y + b.y + b.h) / 2); // centred on its children
    expect([a.branch, b.branch]).toEqual([0, 1]);

    const opened = layoutMap(TREE, new Set(["cs", "systems"]), size);
    const unix = opened.nodes.find((n) => n.node.id === "unix-linux")!;
    expect(unix.depth).toBe(2);
    expect(unix.branch).toBe(0); // keeps its area's colour
    expect(opened.height).toBeGreaterThan(closed.height);
  });

  it("moves the map only as far as needed to show a node", () => {
    const v = { x: 0, y: 0, k: 1 };
    expect(panInto(v, { x: 100, y: 200, w: 50, h: 20 }, 800, 600)).toBe(v); // already on screen: untouched
    const right = panInto(v, { x: 900, y: 200, w: 100, h: 20 }, 800, 600); // behind a panel on the right
    expect(right.x + 1000).toBe(800 - EDGE.right);
    expect(right.y).toBe(0);
    const up = panInto({ x: 0, y: 0, k: 2 }, { x: 10, y: 5, w: 50, h: 20 }, 800, 600); // under the toolbar, zoomed
    expect(up.y + 5 * 2).toBe(EDGE.top);
    const tall = panInto(v, { x: 10, y: 1000, w: 50, h: 5000 }, 800, 600); // too tall: show its start
    expect(tall.y + 1000).toBe(EDGE.top);
  });

  it("knows the study order", () => {
    expect(lessonsUnder(TREE).map((n) => n.id)).toEqual(["unix-linux", "file-systems", "dockerfile"]);
    expect(pathTo(TREE, "dockerfile").map((n) => n.id)).toEqual(["cs", "devops", "dockerfile"]);
    expect(nextLesson(TREE, "file-systems")?.id).toBe("dockerfile");
    expect(nextLesson(TREE, "systems")?.id).toBe("unix-linux"); // an area starts with its first lesson
    expect(nextLesson(TREE, "dockerfile")).toBeNull();
  });

  it("knows where to pick a major up, and what comes next", () => {
    const none = new Set<string>();
    expect(continueLesson(TREE, undefined, none)?.id).toBe("unix-linux");
    expect(continueLesson(TREE, "file-systems", none)?.id).toBe("file-systems"); // the last one opened, unfinished
    expect(continueLesson(TREE, "file-systems", new Set(["file-systems"]))?.id).toBe("dockerfile");
    expect(continueLesson(TREE, "devops", new Set(["dockerfile"]))?.id).toBe("unix-linux"); // wraps round to what's left
    expect(continueLesson(TREE, "systems", new Set(["unix-linux", "file-systems", "dockerfile"]))).toBeNull();
    expect(lessonsAfter(TREE, "unix-linux", new Set(["file-systems"]), 3).map((n) => n.id)).toEqual(["dockerfile"]);
  });

  it("links straight to a topic", () => {
    expect(parseHash("#/learn/computer-science/unix-linux")).toEqual({ name: "learn", major: "computer-science", topic: "unix-linux" });
    expect(parseHash("#/learn/computer-science")).toEqual({ name: "learn", major: "computer-science" });
    expect(routeToHash({ name: "learn", major: "computer-science", topic: "unix-linux" })).toBe("#/learn/computer-science/unix-linux");
  });

  it("counts the lessons done since Monday", () => {
    const wed = new Date(2026, 11, 2, 15, 0); // Wednesday 2 December 2026
    expect(new Date(startOfWeek(wed))).toEqual(new Date(2026, 10, 30)); // Monday 30 November, midnight
    const log = [
      { major: "cs", topic: "a", at: new Date(2026, 10, 29, 23, 0).getTime() }, // last Sunday
      { major: "cs", topic: "b", at: new Date(2026, 10, 30, 8, 0).getTime() },
      { major: "cs", topic: "c", at: new Date(2026, 11, 2, 9, 0).getTime() },
    ];
    expect(lessonsThisWeek(log, wed)).toBe(2);
  });
});

type Call = { method: string; url: string; body: unknown };
const sse = (...events: object[]) => new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "Content-Type": "text/event-stream" } });
const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });

function mockFetch(handlers: Record<string, (body: unknown) => Response>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(req.url);
    const body = req.method === "GET" ? null : JSON.parse(await req.clone().text());
    calls.push({ method: req.method, url: url.pathname, body });
    const handler = handlers[`${req.method} ${url.pathname}`];
    return handler ? handler(body) : new Response("{}", { status: 404 });
  });
  return calls;
}

const MAJORS = [
  { id: "computer-science", en: "Computer Science", km: "វិទ្យាសាស្ត្រកុំព្យូទ័រ", icon: "cpu", category: "technology", available: true, desc_en: "Algorithms and more.", desc_km: "ក្បួនដោះស្រាយ", lessons: 3 },
  { id: "law", en: "Law", km: "នីតិសាស្ត្រ", icon: "scale", category: "social", available: false, desc_en: "Cambodian law.", desc_km: "ច្បាប់", lessons: 0 },
];

function show(major?: string, topic?: string) {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  return render(<Provider store={store}><LearningView major={major} topic={topic} /></Provider>);
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LearningView", () => {
  it("shows the majors; only the ready ones open", async () => {
    mockFetch({ "GET /api/learn/majors": () => json(MAJORS) });
    show();
    const cs = await screen.findByRole("button", { name: /Computer Science/ });
    expect(within(cs).getByText("0 of 3 lessons (0%)")).toBeTruthy();
    const law = screen.getByRole("button", { name: /Law/ }) as HTMLButtonElement;
    expect(law.disabled).toBe(true);
    expect(within(law).getByText("Coming soon")).toBeTruthy();
    fireEvent.click(cs);
    expect(window.location.hash).toBe("#/learn/computer-science");
  });

  it("starts with a first course, then picks up where the learner left off", async () => {
    mockFetch({
      "GET /api/learn/majors": () => json(MAJORS),
      "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: ["dockerfile"] }),
    });
    const first = show();
    const hero = await screen.findByRole("region", { name: "Computer Science" });
    expect(within(hero).getByText("Start here")).toBeTruthy();
    expect(screen.getByText("Start a course and your progress shows up here.")).toBeTruthy();
    fireEvent.click(within(hero).getByRole("button", { name: /Start learning/ }));
    expect(window.location.hash).toBe("#/learn/computer-science"); // the map first, not a lesson
    first.unmount();

    localStorage.setItem("sastra_learning_done:computer-science", JSON.stringify(["unix-linux"]));
    localStorage.setItem("sastra_learning_recent", JSON.stringify({ "computer-science": { topic: "unix-linux", at: 1 } }));
    show();
    const again = await screen.findByRole("region", { name: "Computer Science" });
    expect(await within(again).findByText("Up next: Files and file systems")).toBeTruthy();
    expect(within(again).getByText("1 of 3 lessons (33%)")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Progress: 33%" })).toBeTruthy();
    // Recommended: what comes after, with lessons already written marked as ready.
    const recommended = screen.getByRole("button", { name: /Building images with a Dockerfile/ });
    expect(within(recommended).getByText("DevOps")).toBeTruthy(); // its area
    expect(within(recommended).getByText("Ready")).toBeTruthy();
    fireEvent.click(within(again).getByRole("button", { name: /Continue learning/ }));
    expect(window.location.hash).toBe("#/learn/computer-science/file-systems");
  });

  it("filters courses by category and finds lessons by name", async () => {
    mockFetch({
      "GET /api/learn/majors": () => json(MAJORS),
      "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: [] }),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: /^Social Science/ }));
    expect(screen.queryByRole("button", { name: /Algorithms and more/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Law/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^All courses/ }));

    fireEvent.change(screen.getByRole("searchbox", { name: "Search lessons, courses, topics…" }), { target: { value: "docker" } });
    const results = await screen.findByRole("region", { name: "Lessons and topics" });
    const hit = await within(results).findByRole("button", { name: /Building images with a Dockerfile/ });
    expect(within(hit).getByText("Computer Science › DevOps")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Computer Science" })).toBeNull(); // the hero makes room for results
    fireEvent.click(hit);
    expect(window.location.hash).toBe("#/learn/computer-science/dockerfile");
  });

  it("keeps a weekly goal", async () => {
    mockFetch({ "GET /api/learn/majors": () => json(MAJORS) });
    show();
    fireEvent.click(await screen.findByRole("button", { name: /Set a goal/ }));
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(screen.getByText("Learn 5 lessons this week")).toBeTruthy();
    expect(screen.getByText("0 / 5")).toBeTruthy();
    expect(localStorage.getItem("sastra_learning_goal")).toBe("5");
  });

  it("opens the topic in the link, and remembers it for next time", async () => {
    mockFetch({
      "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: [] }),
      "POST /api/learn/lesson": () => sse({ content: "# Files\n\nText." }, { done: true, cached: true }),
    });
    show("computer-science", "file-systems");
    const panel = await screen.findByRole("complementary", { name: "Files and file systems" });
    fireEvent.click(within(panel).getByRole("button", { name: "Mark as done" }));
    const recent = JSON.parse(localStorage.getItem("sastra_learning_recent")!);
    expect(recent["computer-science"].topic).toBe("file-systems");
    const log = JSON.parse(localStorage.getItem("sastra_learning_log")!);
    expect(log.map((e: { topic: string }) => e.topic)).toEqual(["file-systems"]);
  });

  it("opens topics on the mind map, streams a lesson, tracks progress and answers follow-ups", async () => {
    const calls = mockFetch({
      "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: [] }),
      "POST /api/learn/lesson": () => sse({ content: "# Unix and Linux\n\nUnix is an operating system " }, { content: "family." }, { done: true, cached: false }),
      "POST /api/learn/ask": () => sse({ content: "For example, `ls -l` lists files." }, { done: true }),
    });
    show("computer-science");
    // First view: the major and its areas; lessons are hidden until a branch opens.
    const open = await screen.findByRole("button", { name: "Open branch: Computer systems" });
    expect(screen.queryByRole("button", { name: "Unix and Linux" })).toBeNull();
    expect(screen.getByRole("button", { name: "Computer systems (0/2)" })).toBeTruthy();
    fireEvent.click(open);
    expect(open.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Unix and Linux" }));
    const panel = await screen.findByRole("complementary", { name: "Unix and Linux" });
    await waitFor(() => expect(within(panel).getByText(/Unix is an operating system family\./)).toBeTruthy());
    const lessonCall = calls.find((c) => c.url === "/api/learn/lesson")!;
    expect(lessonCall.body).toEqual({ major: "computer-science", topic: "unix-linux", language: "en" });

    // Progress: done on the panel, counted on the map and in the header.
    fireEvent.click(within(panel).getByRole("button", { name: "Mark as done" }));
    expect(screen.getByRole("button", { name: "Computer systems (1/2)" })).toBeTruthy();
    expect(screen.getByText("1 of 3 done")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("sastra_learning_done:computer-science")!)).toEqual(["unix-linux"]);

    // A follow-up question, then another with the first answer as history.
    fireEvent.click(within(panel).getByRole("button", { name: "Give me another example" }));
    await waitFor(() => expect(within(panel).getByText(/lists files/)).toBeTruthy());
    fireEvent.change(within(panel).getByRole("textbox", { name: "Ask about this lesson…" }), { target: { value: "And for folders?" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(calls.filter((c) => c.url === "/api/learn/ask")).toHaveLength(2));
    const second = calls.filter((c) => c.url === "/api/learn/ask")[1].body as { question: string; history: { role: string; content: string }[] };
    expect(second.question).toBe("And for folders?");
    expect(second.history).toEqual([
      { role: "user", content: "Give me another example" },
      { role: "assistant", content: "For example, `ls -l` lists files." },
    ]);

    // Next topic follows the roadmap's order.
    fireEvent.click(within(panel).getByRole("button", { name: /Next topic/ }));
    expect(await screen.findByRole("complementary", { name: "Files and file systems" })).toBeTruthy();
  });

  it("says so when a new lesson takes a while to write", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockFetch({
        "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: [] }),
        // Still being written: the stream stays open.
        "POST /api/learn/lesson": () => new Response(new ReadableStream({ start() {} }), { headers: { "Content-Type": "text/event-stream" } }),
      });
      show("computer-science");
      fireEvent.click(await screen.findByRole("button", { name: "DevOps (0/1)" }));
      const panel = await screen.findByRole("complementary", { name: "DevOps" });
      expect(within(panel).getByText("Writing your lesson…")).toBeTruthy();
      expect(within(panel).queryByText(/a minute or two/)).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(8000);
      });
      expect(within(panel).getByText(/a minute or two to write the first time/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the lesson card be resized, and remembers the width", async () => {
    mockFetch({
      "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: [] }),
      "POST /api/learn/lesson": () => sse({ content: "# Computer systems\n\nText." }, { done: true, cached: true }),
    });
    show("computer-science");
    fireEvent.click(await screen.findByRole("button", { name: "Computer systems (0/2)" }));
    const handle = await screen.findByRole("separator", { name: /Resize the lesson/ });
    const card = handle.parentElement!;
    expect(card.style.getPropertyValue("--lesson-w")).toBe(""); // the usual width
    fireEvent.keyDown(handle, { key: "ArrowLeft" }); // wider (never below the minimum)
    const saved = Number(localStorage.getItem("sastra_learning_panel_width"));
    expect(saved).toBeGreaterThanOrEqual(360);
    expect(card.style.getPropertyValue("--lesson-w")).toBe(`${saved}px`);
    fireEvent.doubleClick(handle); // back to the usual width
    expect(localStorage.getItem("sastra_learning_panel_width")).toBeNull();
    expect(card.style.getPropertyValue("--lesson-w")).toBe("");
  });

  it("offers to try again when a lesson can't be written", async () => {
    let fail = true;
    mockFetch({
      "GET /api/learn/majors/computer-science": () => json({ major: MAJORS[0], tree: TREE, ready: [] }),
      "POST /api/learn/lesson": () => (fail ? sse({ error: "busy" }) : sse({ content: "# DevOps overview\n\nText." }, { done: true, cached: true })),
    });
    show("computer-science");
    fireEvent.click(await screen.findByRole("button", { name: "DevOps (0/1)" }));
    const panel = await screen.findByRole("complementary", { name: "DevOps" });
    expect(within(panel).getByText("Overview")).toBeTruthy();
    await waitFor(() => expect(within(panel).getByRole("alert")).toBeTruthy());
    fail = false;
    fireEvent.click(within(panel).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(within(panel).getByText("Text.")).toBeTruthy());
  });
});
