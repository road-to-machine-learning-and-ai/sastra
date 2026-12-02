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
// jsdom can't run Monaco or workers: a textarea stands in for the editor, and runs are scripted.
vi.mock("./MonacoEditor", () => ({
  default: ({ value, label, onChange }: { value: string; label: string; onChange(v: string): void }) => (
    <textarea aria-label={`Editor: ${label}`} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock("./runners", () => ({ runCode: vi.fn(), TIME_LIMIT_SECONDS: { python: 30, javascript: 10 } }));

import { makeStore } from "../../store";
import { setResponseLanguage } from "../chat/chatSlice";
import LearningView from "../learning/LearningView";
import type { RoadmapNode } from "../learning/learningApi";
import { parseHash, routeToHash } from "../../lib/route";
import { addSnippet, buildPreview, isValidName, runTarget, uniqueName } from "./files";
import { inspect } from "./inspect";
import { runCode } from "./runners";
import type { CodeProject, Exercise } from "./codeLabApi";

const run = vi.mocked(runCode);

describe("Code Lab files", () => {
  it("keeps plain, flat file names with a known extension", () => {
    for (const ok of ["main.py", "my_page.html", "data-2.json", "README.md"]) expect(isValidName(ok)).toBe(true);
    for (const bad of ["../x.py", "src/main.py", "main", "run.exe", ".hidden.py", "a b.py", "x..py"]) expect(isValidName(bad)).toBe(false);
    expect(uniqueName([{ path: "example.py", content: "" }, { path: "example-2.py", content: "" }], "example.py")).toBe("example-3.py");
  });

  it("runs Python and JavaScript on their own, and pages in the preview", () => {
    const files = [
      { path: "main.py", content: "" },
      { path: "tool.js", content: "" },
      { path: "index.html", content: '<link rel="stylesheet" href="style.css"><script src="./app.js"></script>' },
      { path: "app.js", content: "" },
      { path: "style.css", content: "" },
      { path: "notes.md", content: "" },
    ];
    expect(runTarget(files, "main.py")).toEqual({ runner: "python", entry: "main.py" });
    expect(runTarget(files, "tool.js")).toEqual({ runner: "javascript", entry: "tool.js" });
    expect(runTarget(files, "app.js")).toEqual({ runner: "web", entry: "index.html" }); // the page uses it
    expect(runTarget(files, "style.css")).toEqual({ runner: "web", entry: "index.html" });
    expect(runTarget(files, "notes.md")).toBeNull();
  });

  it("writes the project's style sheets and scripts into the preview page", () => {
    const doc = buildPreview(
      [
        { path: "index.html", content: '<html><head><link rel="stylesheet" href="style.css"></head><body><script src="app.js"></script><script src="https://cdn.example/x.js"></script></body></html>' },
        { path: "style.css", content: "body { color: red }" },
        { path: "app.js", content: 'console.log("</script>")' },
      ],
      "index.html",
    );
    expect(doc).toContain("<style>\nbody { color: red }\n</style>");
    expect(doc).toContain('console.log("<\\/script>")'); // can't end the inlined script early
    expect(doc).toContain('src="https://cdn.example/x.js"'); // other sites' scripts are left as they are
    expect(doc.indexOf("__sastraPreview")).toBeLessThan(doc.indexOf("<style>")); // console bridge first
  });

  it("adds a lesson's example once, under a free name", () => {
    const first = addSnippet([], "python", "print(1)");
    expect(first).toEqual({ files: [{ path: "example.py", content: "print(1)\n" }], path: "example.py" });
    expect(addSnippet(first.files, "py", "print(1)\n").path).toBe("example.py"); // already there
    expect(addSnippet(first.files, "python", "print(2)").path).toBe("example-2.py");
    expect(addSnippet(first.files, "html", "<p>hi</p>").path).toBe("index.html");
  });

  it("shows values the way console.log does", () => {
    const loop: Record<string, unknown> = { a: 1 };
    loop.self = loop;
    expect(inspect([1, "two", { three: 3 }])).toBe('[ 1, "two", { three: 3 } ]');
    expect(inspect(loop)).toBe("{ a: 1, self: [Circular] }");
    expect(inspect(new Map([["k", 1]]))).toBe('Map(1) { "k" => 1 }');
    expect(inspect(undefined)).toBe("undefined");
  });

  it("has a route for each project", () => {
    expect(parseHash("#/learn/code/0123456789abcdef0123456789abcdef")).toEqual({ name: "learn", code: "0123456789abcdef0123456789abcdef" });
    expect(routeToHash({ name: "learn", code: "abc" })).toBe("#/learn/code/abc");
  });
});

type Call = { method: string; url: string; body: unknown };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const sse = (...events: object[]) => new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "Content-Type": "text/event-stream" } });

function mockFetch(handlers: Record<string, (body: unknown) => Response>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(req.url);
    const text = req.method === "GET" || req.method === "DELETE" ? "" : await req.clone().text();
    const body = text ? JSON.parse(text) : null;
    calls.push({ method: req.method, url: url.pathname + url.search, body });
    const handler = handlers[`${req.method} ${url.pathname}`];
    return handler ? handler(body) : new Response("{}", { status: 404 });
  });
  return calls;
}

const ID = "0123456789abcdef0123456789abcdef";
const PROJECT: CodeProject = {
  id: ID, title: "Hash tables", major: "computer-science", topic: "hash-tables", exercise: null, created_at: 1, updated_at: 1,
  files: [{ path: "main.py", content: "print(nam)\n" }, { path: "notes.md", content: "# Notes\n" }],
};
const EXERCISE: Exercise = {
  language: "python", title: "Sum of a list", task: "Write `total(numbers)`.", starter: "def total(numbers):\n    pass\n",
  solution: "def total(numbers):\n    return sum(numbers)\n", tests: "assert total([1]) == 1", hint: "Start from 0.",
};

function show(view: { major?: string; topic?: string; code?: string }) {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  return render(<Provider store={store}><LearningView {...view} /></Provider>);
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
  run.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Code Lab", () => {
  it("edits, saves to the account, runs, and asks Sastra AI about an error", async () => {
    const calls = mockFetch({
      [`GET /api/code/projects/${ID}`]: () => json(PROJECT),
      [`PUT /api/code/projects/${ID}`]: (body) => json({ ...PROJECT, ...(body as object) }),
      "POST /api/code/help": () => sse({ content: "You wrote `nam`: it should be `name`." }, { done: true }),
    });
    run.mockImplementation((_runner, _req, on) => {
      on.status("running");
      on.output("err", "NameError: name 'nam' is not defined\n");
      return { done: Promise.resolve({ ok: false, error: "NameError: name 'nam' is not defined", ms: 5 }), stop: vi.fn() };
    });
    show({ code: ID });

    const editor = await screen.findByRole("textbox", { name: "Editor: main.py" });
    expect(screen.getByRole("list", { name: "Explorer" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /main\.py/ }).getAttribute("aria-selected")).toBe("true");

    fireEvent.change(editor, { target: { value: "name = 'Dara'\nprint(nam)\n" } });
    expect(screen.getByText("Not saved yet")).toBeTruthy();
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true), { timeout: 3000 });
    const put = calls.find((c) => c.method === "PUT")!.body as { files: { path: string; content: string }[]; title: string };
    expect(put.files[0]).toEqual({ path: "main.py", content: "name = 'Dara'\nprint(nam)\n" });
    expect(put.title).toBe("Hash tables");
    await screen.findByText("Saved");

    fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
    await screen.findByText(/NameError: name 'nam' is not defined/, { selector: "span" });
    expect(run.mock.calls[0][0]).toBe("python");
    expect(run.mock.calls[0][1]).toMatchObject({ entry: "main.py", stdin: "", tests: undefined });
    expect(screen.getByText("Stopped with an error")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Ask Sastra AI about this error" }));
    const ai = await screen.findByRole("complementary", { name: "Sastra AI" });
    await within(ai).findByText(/it should be/);
    const help = calls.find((c) => c.url === "/api/code/help")!.body as Record<string, unknown>;
    expect(help).toMatchObject({ active: "main.py", question: "", project: ID, language: "en" });
    expect(help.output).toContain("NameError");
  });

  it("makes, renames and deletes files", async () => {
    mockFetch({
      [`GET /api/code/projects/${ID}`]: () => json(PROJECT),
      [`PUT /api/code/projects/${ID}`]: (body) => json({ ...PROJECT, ...(body as object) }),
    });
    show({ code: ID });
    await screen.findByRole("textbox", { name: "Editor: main.py" });
    fireEvent.click(screen.getByRole("button", { name: "New file" }));
    const name = screen.getByRole("textbox", { name: "New file" });
    fireEvent.change(name, { target: { value: "util" } });
    expect(screen.getByRole("alert").textContent).toMatch(/end with \.py/);
    fireEvent.change(name, { target: { value: "MAIN.py" } });
    expect(screen.getByRole("alert").textContent).toBe("There's already a file called MAIN.py.");
    fireEvent.change(name, { target: { value: "util.py" } });
    fireEvent.submit(name.closest("form")!);
    expect(await screen.findByRole("textbox", { name: "Editor: util.py" })).toBeTruthy(); // opened in a new tab

    fireEvent.click(screen.getByRole("button", { name: "Rename: notes.md" }));
    const rename = screen.getByRole("textbox", { name: "Rename" });
    fireEvent.change(rename, { target: { value: "ideas.md" } });
    fireEvent.submit(rename.closest("form")!);
    expect(within(screen.getByRole("list", { name: "Explorer" })).getByText("ideas.md")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete ideas.md" }));
    fireEvent.click(screen.getByRole("button", { name: "Click again to delete" }));
    expect(within(screen.getByRole("list", { name: "Explorer" })).queryByText("ideas.md")).toBeNull();
  });

  it("checks an exercise's answer", async () => {
    mockFetch({
      [`GET /api/code/projects/${ID}`]: () => json({ ...PROJECT, exercise: EXERCISE, files: [{ path: "main.py", content: EXERCISE.starter }] }),
    });
    run.mockImplementation(() => ({
      done: Promise.resolve({ ok: true, ms: 3, checks: [{ ok: true, check: "assert total([1]) == 1", message: "" }, { ok: false, message: "total([]) should be 0" }] }),
      stop: vi.fn(),
    }));
    show({ code: ID });
    const panel = await screen.findByRole("complementary", { name: "Exercise" });
    expect(within(panel).getByText("Sum of a list")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Check my answer" }));
    expect(await within(panel).findByText("1 of 2 checks passed")).toBeTruthy();
    expect(within(panel).getByText("total([]) should be 0")).toBeTruthy();
    expect(run.mock.calls[0][1]).toMatchObject({ entry: "main.py", tests: EXERCISE.tests });
    fireEvent.click(within(panel).getByRole("button", { name: "Show a hint" }));
    expect(within(panel).getByText("Start from 0.")).toBeTruthy();
  });

  it("shows a web page in the preview", async () => {
    mockFetch({
      [`GET /api/code/projects/${ID}`]: () => json({
        ...PROJECT,
        files: [{ path: "index.html", content: '<link rel="stylesheet" href="style.css"><h1>Hi</h1>' }, { path: "style.css", content: "h1 { color: gold }" }],
      }),
    });
    show({ code: ID });
    await screen.findByRole("textbox", { name: "Editor: index.html" });
    fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
    const frame = (await screen.findByTitle("Preview")) as HTMLIFrameElement;
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame.getAttribute("srcdoc")).toContain("h1 { color: gold }");
    expect(run).not.toHaveBeenCalled();
  });

  it("says so when a project can't be opened", async () => {
    mockFetch({});
    show({ code: ID });
    expect(await screen.findByText("This project couldn't be opened.")).toBeTruthy();
  });
});

const TREE: RoadmapNode = {
  id: "cs", en: "Computer Science", km: "វិទ្យាសាស្ត្រកុំព្យូទ័រ",
  children: [{ id: "data", en: "Data structures", km: "រចនាសម្ព័ន្ធទិន្នន័យ", children: [{ id: "hash-tables", en: "Hash tables", km: "តារាង Hash" }] }],
};
const MAJOR = { id: "computer-science", en: "Computer Science", km: "វិទ្យាសាស្ត្រកុំព្យូទ័រ", icon: "cpu", available: true, practice: "code", desc_en: "", desc_km: "", lessons: 1 };

describe("Code Lab from a lesson", () => {
  it("opens a lesson's example in the lesson's project, and the lesson's exercise in its own", async () => {
    const calls = mockFetch({
      "GET /api/learn/majors/computer-science": () => json({ major: MAJOR, tree: TREE, ready: ["hash-tables"] }),
      "POST /api/learn/lesson": () => sse({ content: "# Hash tables\n\n```python\nprices = {'rice': 1}\nprint(prices['rice'])\n```\n" }, { done: true, cached: true }),
      "GET /api/code/projects": () => json([]),
      "POST /api/code/projects": (body) => json({ ...PROJECT, ...(body as object), id: (body as { exercise?: unknown }).exercise ? "e".repeat(32) : ID }, 201),
      "POST /api/code/exercise": () => json({ exercise: EXERCISE }),
    });
    show({ major: "computer-science", topic: "hash-tables" });
    const panel = await screen.findByRole("complementary", { name: "Hash tables" });
    fireEvent.click(await within(panel).findByRole("button", { name: "Open in Code Lab" }));
    await waitFor(() => expect(window.location.hash).toBe(`#/learn/code/${ID}`));
    const made = calls.find((c) => c.method === "POST" && c.url === "/api/code/projects")!.body;
    expect(made).toEqual({
      title: "Hash tables", major: "computer-science", topic: "hash-tables",
      files: [{ path: "example.py", content: "prices = {'rice': 1}\nprint(prices['rice'])\n" }],
    });
    expect(localStorage.getItem(`sastra_codelab_open:${ID}`)).toBe("example.py");

    fireEvent.click(within(panel).getByRole("button", { name: "Practise in Code Lab" }));
    await waitFor(() => expect(window.location.hash).toBe(`#/learn/code/${"e".repeat(32)}`));
    expect(calls.find((c) => c.url === "/api/code/exercise")!.body).toEqual({ major: "computer-science", topic: "hash-tables", language: "en" });
    const practice = calls.filter((c) => c.method === "POST" && c.url === "/api/code/projects")[1].body as Record<string, unknown>;
    expect(practice).toMatchObject({ title: "Sum of a list", exercise: EXERCISE, files: [{ path: "main.py", content: EXERCISE.starter }] });
  });

  it("says so when a lesson has nothing to practise in code", async () => {
    mockFetch({
      "GET /api/learn/majors/computer-science": () => json({ major: MAJOR, tree: TREE, ready: [] }),
      "POST /api/learn/lesson": () => sse({ content: "# Hash tables\n\nText." }, { done: true, cached: true }),
      "GET /api/code/projects": () => json([]),
      "POST /api/code/exercise": () => json({ exercise: null }),
    });
    show({ major: "computer-science", topic: "hash-tables" });
    const panel = await screen.findByRole("complementary", { name: "Hash tables" });
    fireEvent.click(await within(panel).findByRole("button", { name: "Practise in Code Lab" }));
    expect(await within(panel).findByText("No coding exercise for this lesson")).toBeTruthy();
  });
});
