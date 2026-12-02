import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Absolute API URLs: Node's fetch/Request can't resolve relative ones in tests.
vi.mock("../../config/api", () => ({
  API_BASE: "http://test.local",
  AUTH_TOKEN_KEY: "sastra_auth_token",
  authHeaders: (extra: Record<string, string> = {}) => ({ ...extra, Authorization: "Bearer tok" }),
  resolveApiBase: () => "",
  downloadAuthenticated: vi.fn(async () => undefined),
}));

import { makeStore } from "../../store";
import { setResponseLanguage } from "../chat/chatSlice";
import { parseHash, routeToHash } from "../../lib/route";
import { countWords, detectScript, sanitizeHtml } from "./editor/blocks";
import EditorView from "./editor/EditorView";
import FilesView from "./FilesView";
import { SidebarControlContext } from "../../lib/sidebarControl";
import type { WorkspaceContent, WorkspaceFile } from "./types";

const file: WorkspaceFile = {
  id: "f1", folder_id: "d1", name: "scan.png", mime_type: "image/png", size_bytes: 1234, page_count: 1,
  status: "ready", error: null, progress: null, version: 3, word_count: 4, created_at: 1764200000, updated_at: 1764200000,
};
const content: WorkspaceContent = {
  pages: [{
    index: 0, width: 800, height: 1000,
    blocks: [
      { id: "b1", type: "title", html: "ដំណើរការ", box: [0.1, 0.05, 0.8, 0.08], script: "khmer", style: {} },
      { id: "b2", type: "body", html: "Hello <b>world</b> again", box: [0.1, 0.2, 0.8, 0.3], script: "latin", style: {} },
    ],
  }],
};

type Handler = (req: Request) => Response | Promise<Response>;
function mockFetch(routes: Record<string, Handler>) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(req.url).pathname;
    const body = req.method === "GET" ? null : await req.clone().text().then((t) => { try { return JSON.parse(t); } catch { return t; } });
    calls.push({ method: req.method, url: path, body });
    const handler = routes[`${req.method} ${path}`];
    return handler ? handler(req) : new Response(JSON.stringify({ detail: "not mocked" }), { status: 404 });
  });
  return calls;
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("sastra_editor_tour", "1"); // the first-visit tour has its own tests
  Element.prototype.scrollIntoView = vi.fn(); // not implemented by jsdom
  URL.createObjectURL = vi.fn(() => "blob:original");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  return store;
}

describe("routes", () => {
  it("round-trips the hash URLs", () => {
    expect(parseHash("#/files/abc123")).toEqual({ name: "files", folderId: "abc123" });
    expect(parseHash("#/edit/f_1")).toEqual({ name: "edit", fileId: "f_1" });
    expect(parseHash("#/edit/../../etc")).toEqual({ name: "chat" });
    expect(routeToHash({ name: "files" })).toBe("#/files");
    // Settings is a page; each tab has its own link, and unknown tabs fall back to General.
    expect(parseHash("#/settings")).toEqual({ name: "settings" });
    expect(parseHash("#/settings/appearance")).toEqual({ name: "settings", tab: "appearance" });
    expect(parseHash("#/settings/nope")).toEqual({ name: "settings" });
    expect(routeToHash({ name: "settings", tab: "privacy" })).toBe("#/settings/privacy");
    expect(routeToHash({ name: "settings", tab: "general" })).toBe("#/settings");
  });
});

describe("Generated documents", () => {
  it("paginates documents and switches between list and cards", async () => {
    mockFetch({
      "GET /api/workspace/folders": () => json([]),
      "GET /api/documents/generated/list": () => json({ documents: Array.from({ length: 13 }, (_, index) => ({
        id: `doc_${index}`, title: `Document ${index + 1}`, filename: `Document_${index + 1}.pdf`,
        format: "pdf", size_formatted: "1 KB", created_at: 13 - index,
        download_url: `/api/documents/generated/doc_${index}`,
      })) }),
    });
    render(<Provider store={setup()}><FilesView folderId="generated" /></Provider>);
    await screen.findByText("Document 1");
    expect(screen.queryByText("Document 13")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Document 13")).toBeTruthy();
    expect(screen.queryByText("Document 1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Grid" }));
    expect(screen.getByRole("button", { name: "Grid" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search documents" }), { target: { value: "Document 1" } });
    expect(screen.getByText("Document 1")).toBeTruthy();
  });

  it("renames, opens, and deletes a saved document", async () => {
    const document = { id: "a", title: "Original", filename: "Original.pdf", format: "pdf", size_formatted: "1 KB", created_at: 2, download_url: "/api/documents/generated/a" };
    const calls = mockFetch({
      "GET /api/workspace/folders": () => json([]),
      "GET /api/documents/generated/list": () => json({ documents: [document] }),
      "PATCH /api/documents/generated/a": () => json({ ...document, title: "Renamed", filename: "Renamed.pdf" }),
      "POST /api/documents/generated/a/edit": () => json({ file_id: "draft_1" }),
      "DELETE /api/documents/generated/a": () => json({ status: "ok" }),
    });
    render(<Provider store={setup()}><FilesView folderId="generated" /></Provider>);
    await screen.findByText("Original");
    fireEvent.click(screen.getByRole("button", { name: "More actions: Original" }));
    fireEvent.click(screen.getByText("Rename"));
    const input = screen.getByRole("textbox", { name: "Rename Original" });
    fireEvent.change(input, { target: { value: "Renamed" } });
    fireEvent.blur(input);
    await screen.findByText("Renamed");
    expect(calls.some((call) => call.method === "PATCH" && (call.body as { title: string }).title === "Renamed")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Edit Renamed" }));
    await waitFor(() => expect(window.location.hash).toBe("#/edit/draft_1"));
    fireEvent.click(screen.getByRole("button", { name: "More actions: Renamed" }));
    fireEvent.click(screen.getByText("Delete"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await screen.findByText("No generated documents yet.");
    expect(calls.some((call) => call.method === "DELETE" && call.url === "/api/documents/generated/a")).toBe(true);
  });

  it("filters saved documents by title and format", async () => {
    mockFetch({
      "GET /api/workspace/folders": () => json([]),
      "GET /api/documents/generated/list": () => json({ documents: [
        { id: "a", title: "Scientists", filename: "Scientists.pdf", format: "pdf", size_formatted: "20 KB", created_at: 2, download_url: "/api/documents/generated/a" },
        { id: "b", title: "Project plan", filename: "Plan.docx", format: "docx", size_formatted: "10 KB", created_at: 1, download_url: "/api/documents/generated/b" },
      ] }),
    });
    render(<Provider store={setup()}><FilesView folderId="generated" /></Provider>);
    await screen.findByText("Scientists");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search documents" }), { target: { value: "project" } });
    expect(screen.queryByText("Scientists")).toBeNull();
    expect(screen.getByText("Project plan")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Filter" }), { target: { value: "pdf" } });
    expect(screen.getByText("No documents match your search.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Scientists")).toBeTruthy();
  });

  it("lists saved files and creates a document from a prompt", async () => {
    const calls = mockFetch({
      "GET /api/workspace/folders": () => json([]),
      "GET /api/documents/generated/list": () => json({ documents: [] }),
      "POST /api/documents/generate-from-prompt": () => json({
        id: "doc_1", title: "Scientists", filename: "Scientists.pdf", format: "pdf",
        size_formatted: "20 KB", created_at: 1764300000,
        download_url: "/api/documents/generated/doc_1",
      }),
    });
    render(<Provider store={setup()}><FilesView folderId="generated" /></Provider>);
    await screen.findByText("No generated documents yet.");
    fireEvent.click(screen.getByRole("button", { name: "Generate document" }));
    fireEvent.change(await screen.findByLabelText("Instructions"), { target: { value: "Stories of four famous scientists" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate Document" }));
    expect((await screen.findAllByText("Scientists")).length).toBeGreaterThan(0);
    expect(calls.some((call) => call.url === "/api/documents/generate-from-prompt" && (call.body as { prompt: string }).prompt === "Stories of four famous scientists")).toBe(true);
  });

  it("navigates back to the folders view from Generated documents", async () => {
    window.location.hash = "#/files/generated";
    mockFetch({
      "GET /api/workspace/folders": () => json([]),
      "GET /api/documents/generated/list": () => json({ documents: [] }),
    });
    render(<Provider store={setup()}><FilesView folderId="generated" /></Provider>);
    await screen.findByText("No generated documents yet.");
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    fireEvent.click(within(nav).getByRole("button", { name: "Documents" }));
    expect(window.location.hash).toBe("#/files");
  });
});

describe("block helpers", () => {
  it("keeps only the inline formatting the server allows", () => {
    const dirty = 'Hi <b>bold</b><script>alert(1)</script><img src=x onerror=alert(1)><span style="color: #ff0000; position: fixed" onclick="x()">red</span><a href="javascript:x">link</a>';
    // The browser normalises #ff0000 to rgb(255, 0, 0); position:fixed and the handlers are gone.
    expect(sanitizeHtml(dirty)).toBe('Hi <b>bold</b>alert(1)<span style="color: rgb(255, 0, 0)">red</span>link');
    expect(sanitizeHtml("one<div>two</div>")).toBe("one<br>two");
    expect(sanitizeHtml('<font color="#00ff00">g</font>')).toBe('<span style="color: #00ff00">g</span>');
  });

  it("counts words and detects the script", () => {
    expect(countWords(content)).toBe(4);
    expect(detectScript("ជំរាបសួរ")).toBe("khmer");
    expect(detectScript("Hello")).toBe("latin");
    expect(detectScript("ជំរាបសួរ Hello")).toBe("mixed");
  });
});

describe("EditorView", () => {
  it("shows the transcription, links boxes to blocks, and autosaves with the current version", async () => {
    const calls = mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 }),
      "GET /api/workspace/folders": () => json([{ id: "d1", name: "Research", file_count: 1, created_at: 0, updated_at: 0 }]),
      "PUT /api/workspace/files/f1/content": () => json({ version: 4, updated_at: 1764200100, word_count: 5 }),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);

    const title = await screen.findByRole("textbox", { name: "Title" });
    expect(title.textContent).toBe("ដំណើរការ");
    expect(screen.getByText("v3")).toBeTruthy();

    // Clicking the outlined region on the original selects (focuses) its text block.
    const box = await waitFor(() => {
      const el = document.querySelector('[data-box-id="b2"]');
      if (!el) throw new Error("box not rendered yet; calls: " + calls.map((c) => `${c.method} ${c.url}`).join(", "));
      return el as HTMLElement;
    });
    fireEvent.click(box);
    const body = screen.getByRole("textbox", { name: "Body" });
    await waitFor(() => expect(document.activeElement).toBe(body));

    // Typing marks the document unsaved, then autosaves against version 3.
    body.innerHTML = "Hello <b>world</b> again, edited";
    fireEvent.input(body);
    expect(screen.getAllByText("Unsaved changes").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText("v4")).toBeTruthy(), { timeout: 4000 });
    const put = calls.find((c) => c.method === "PUT")!;
    expect((put.body as { base_version: number }).base_version).toBe(3);
    const saved = (put.body as { content: WorkspaceContent }).content.pages[0].blocks[1];
    expect(saved.html).toBe("Hello <b>world</b> again, edited");
    expect(screen.getAllByText("Saved").length).toBeGreaterThan(0);
  });

  it("lets the owner allow their document and corrections to be used to improve Khmer reading", async () => {
    const calls = mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
      "PATCH /api/workspace/files/f1": () => json({ ...file, training_consent: true }),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    const consent = await screen.findByRole("checkbox", { name: "Help improve Khmer reading" });
    expect((consent as HTMLInputElement).checked).toBe(false); // off unless the owner turns it on
    expect(consent.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByText(/can't be taken back out/)).toBeTruthy(); // says what it means before they choose
    fireEvent.click(consent);
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ training_consent: true });
  });

  it("asks to reload instead of overwriting a newer version", async () => {
    mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
      "PUT /api/workspace/files/f1/content": () => json({ detail: "This file was changed by another save." }, 409),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    const body = await screen.findByRole("textbox", { name: "Body" });
    body.innerHTML = "changed";
    fireEvent.input(body);
    // (shown in the header and, on small screens, the status bar)
    expect((await screen.findAllByText(/changed somewhere else/, undefined, { timeout: 4000 })).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
  });

  it("explains a failed transcription and offers a retry", async () => {
    mockFetch({
      // The server's message already starts with "Transcription failed:"; it must be shown once.
      "GET /api/workspace/files/f1": () => json({ file: { ...file, status: "failed", error: "Transcription failed: the AI service is busy, try again." }, content: null }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    expect(await screen.findByText("Transcription failed: the AI service is busy, try again.")).toBeTruthy();
    expect(screen.queryByText(/Transcription failed: Transcription failed/)).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("rebuilds the page on paper with tables, shapes and a paper size", async () => {
    const tableContent: WorkspaceContent = {
      paper: { size: "A5", orientation: "portrait", margin: 15 },
      pages: [{
        index: 0, width: 800, height: 1000,
        blocks: [
          { id: "b1", type: "title", html: "ដំណើរការ", box: [0.1, 0.05, 0.8, 0.08], script: "khmer", style: {} },
          {
            id: "t1", type: "table", html: "", box: [0.1, 0.3, 0.8, 0.3], script: "khmer", style: {},
            table: { rows: [
              [{ html: "Name", header: true, colspan: 2 }, { html: "", covered: true }],
              [{ html: "សិន" }, { html: "ខ្មែរ" }],
            ] },
          },
        ],
      }],
    };
    const calls = mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content: tableContent }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
      "PUT /api/workspace/files/f1/content": () => json({ version: 4, updated_at: 1764200100, word_count: 3 }),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);

    // The AI's paper is used; merged header cells span their columns.
    await screen.findByRole("textbox", { name: "Title" });
    expect((screen.getByRole("combobox", { name: "Paper" }) as HTMLSelectElement).value).toBe("A5");
    const header = screen.getByRole("textbox", { name: "Cell 1, 1" });
    expect(header.closest("td")!.colSpan).toBe(2);
    expect(screen.queryByRole("textbox", { name: "Cell 1, 2" })).toBeNull();

    // Editing a cell saves the table; adding a row keeps the grid whole.
    fireEvent.click(screen.getByRole("button", { name: "Design" })); // open the side panel
    const cell = screen.getByRole("textbox", { name: "Cell 2, 2" });
    fireEvent.focus(cell);
    cell.innerHTML = "ខ្មែរ <b>ថ្មី</b>";
    fireEvent.input(cell);
    fireEvent.click(screen.getByRole("button", { name: "Add row below" }));
    expect(await screen.findByRole("textbox", { name: "Cell 3, 1" })).toBeTruthy();

    // Insert a rectangle; change the paper to Letter landscape.
    fireEvent.click(screen.getByRole("button", { name: "Insert" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Rectangle" }));
    expect(screen.getByRole("img", { name: "Rectangle" })).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Paper" }), { target: { value: "Letter" } });
    fireEvent.click(screen.getByRole("button", { name: "Portrait" }));

    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true), { timeout: 4000 });
    await waitFor(() => {
      const saved = (calls.filter((c) => c.method === "PUT").at(-1)!.body as { content: WorkspaceContent }).content;
      expect(saved.paper).toEqual({ size: "Letter", orientation: "landscape", margin: 15 });
    }, { timeout: 4000 });
    const saved = (calls.filter((c) => c.method === "PUT").at(-1)!.body as { content: WorkspaceContent }).content;
    const table = saved.pages[0].blocks[1].table!;
    expect(table.rows).toHaveLength(3);
    expect(table.rows.every((r) => r.length === 2)).toBe(true);
    expect(table.rows[1][1].html).toBe("ខ្មែរ <b>ថ្មី</b>");
    expect(saved.pages[0].shapes).toHaveLength(1);
    expect(saved.pages[0].shapes![0].kind).toBe("rect");
  });

  it("draws a new region with the Region tool, moves a box, and adds a page", async () => {
    const calls = mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
      "PUT /api/workspace/files/f1/content": () => json({ version: 4, updated_at: 1764200100, word_count: 4 }),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    // R picks the Region tool (when not typing).
    fireEvent.keyDown(document.body, { key: "r" });
    expect(screen.getByRole("radio", { name: /Region/ }).getAttribute("aria-checked")).toBe("true");

    const boxB2 = await waitFor(() => {
      const el = document.querySelector('[data-box-id="b2"]');
      if (!el) throw new Error("box not rendered yet");
      return el as HTMLElement;
    });
    const layer = boxB2.parentElement as HTMLElement;
    layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });

    // Drag on an empty spot: a new region and an empty block for its text.
    fireEvent.pointerDown(layer, { button: 0, clientX: 20, clientY: 60, pointerId: 1 });
    fireEvent.pointerMove(layer, { clientX: 100, clientY: 80, pointerId: 1 });
    fireEvent.pointerUp(layer, { clientX: 100, clientY: 80, pointerId: 1 });
    await waitFor(() => expect(screen.getAllByRole("textbox", { name: "Body" })).toHaveLength(2));

    // Drag an existing box: it moves, but stays on the page.
    fireEvent.pointerDown(boxB2, { button: 0, clientX: 100, clientY: 40, pointerId: 2 });
    fireEvent.pointerMove(layer, { clientX: 140, clientY: 50, pointerId: 2 });
    fireEvent.pointerUp(layer, { clientX: 140, clientY: 50, pointerId: 2 });

    // Add a blank page from the page rail.
    fireEvent.click(screen.getByRole("button", { name: "Add page" }));
    expect(await screen.findByRole("article", { name: "Page 2" })).toBeTruthy();

    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true), { timeout: 4000 });
    const saved = (calls.filter((c) => c.method === "PUT").at(-1)!.body as { content: WorkspaceContent }).content;
    const [, b2, drawn] = saved.pages[0].blocks;
    expect(b2.box![0]).toBeCloseTo(0.2); // 0.1 + 0.2, capped so the 0.8-wide box stays on the page
    expect(b2.box![1]).toBeCloseTo(0.3);
    expect(drawn.html).toBe("");
    drawn.box!.forEach((v, i) => expect(v).toBeCloseTo([0.1, 0.6, 0.4, 0.2][i]));
    expect(saved.pages).toHaveLength(2);
  });
});

describe("EditorView free layout", () => {
  const t = { on: "Free layout: move blocks anywhere, like a slide", off: "Back to document layout" };
  const frameOf = (id: string) => {
    const el = document.querySelector(`[data-frame-id="${id}"]`);
    if (!el) throw new Error(`no frame for ${id}`);
    return el as HTMLElement;
  };
  const lastSaved = (calls: { method: string; body: unknown }[]) =>
    (calls.filter((c) => c.method === "PUT").at(-1)?.body as { content: WorkspaceContent } | undefined)?.content;

  it("edits a page like a slide: move, nudge, duplicate, delete, type, and back to a document", async () => {
    const calls = mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content: { ...content, paper: { size: "A4", orientation: "portrait", margin: 20 } } }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
      "PUT /api/workspace/files/f1/content": () => json({ version: 4, updated_at: 1764200100, word_count: 4 }),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    // One switch turns every block into a box on the page, in the same order.
    fireEvent.click(screen.getByRole("button", { name: t.on, pressed: false }));
    const b2 = await waitFor(() => frameOf("b2"));
    expect(screen.getByRole("button", { name: t.off, pressed: true })).toBeTruthy();
    expect(screen.getAllByText(/Drag to move/).length).toBeGreaterThan(0);

    // Drag a box down the page (the layer is 200 × 283 on screen).
    const layer = b2.parentElement as HTMLElement;
    layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 283, right: 200, bottom: 283, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerDown(b2, { button: 0, clientX: 100, clientY: 40, pointerId: 1 });
    fireEvent.pointerMove(b2, { clientX: 100, clientY: 80, pointerId: 1 });
    fireEvent.pointerUp(b2, { clientX: 100, clientY: 80, pointerId: 1 });
    // Selected, it has the keyboard: Shift+↓ nudges 10 px.
    await waitFor(() => expect(document.activeElement).toBe(frameOf("b2")));
    fireEvent.keyDown(frameOf("b2"), { key: "ArrowDown", shiftKey: true });

    // Ctrl+D duplicates (the copy is selected), Delete removes it.
    fireEvent.keyDown(frameOf("b2"), { key: "d", ctrlKey: true });
    expect(document.querySelectorAll("[data-frame-id]")).toHaveLength(3);
    const copy = [...document.querySelectorAll<HTMLElement>("[data-frame-id]")].find((el) => !["b1", "b2"].includes(el.dataset.frameId!))!;
    await waitFor(() => expect(document.activeElement).toBe(copy));
    fireEvent.keyDown(copy, { key: "Delete" });
    expect(document.querySelectorAll("[data-frame-id]")).toHaveLength(2);

    // Double-click to type in a box; Escape stops typing and keeps it selected.
    fireEvent.doubleClick(frameOf("b1"), { clientX: 50, clientY: 20 });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Title" })));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(frameOf("b1")));

    // Saved: every block has a frame; b2 moved by the drag (40 / 283 of the page) and the nudge (10 px of 1123).
    await waitFor(() => {
      const saved = lastSaved(calls);
      expect(saved?.pages[0].blocks).toHaveLength(2);
      expect(saved!.pages[0].blocks[1].frame![1]).toBeCloseTo(0.1173 + 40 / 283 + 10 / 1122.5, 3);
    }, { timeout: 4000 });
    const [f1, f2] = lastSaved(calls)!.pages[0].blocks.map((b) => b.frame!);
    expect(f1[1]).toBeLessThan(f2[1]);
    expect(f2[0]).toBeCloseTo(f1[0]); // still on the left margin

    // Back to a document: the boxes go, the blocks flow top to bottom.
    fireEvent.click(screen.getByRole("button", { name: t.off, pressed: true }));
    await waitFor(() => expect(document.querySelector("[data-frame-id]")).toBeNull());
    await waitFor(() => {
      const blocks = lastSaved(calls)!.pages[0].blocks;
      expect(blocks.map((b) => b.id)).toEqual(["b1", "b2"]);
      expect(blocks.every((b) => !b.frame)).toBe(true);
    }, { timeout: 4000 });
  });
});

describe("Templates", () => {
  const written: WorkspaceFile = { ...file, id: "w1", name: "លិខិតរដ្ឋបាល", mime_type: "application/vnd.sastra.document", size_bytes: 0, version: 1, has_original: false };

  it("makes a new document from a template and opens it", async () => {
    const calls = mockFetch({
      "GET /api/workspace/folders": () => json([{ id: "d1", name: "Research", file_count: 0, created_at: 0, updated_at: 0 }]),
      "GET /api/workspace/files": () => json([]),
      "GET /api/workspace/folders/d1/files": () => json([]),
      "POST /api/workspace/folders/d1/documents": () => json(written),
    });
    window.location.hash = "#/files/d1";
    render(<Provider store={setup()}><SidebarControlContext.Provider value={{ collapsed: false, toggle: vi.fn() }}><FilesView folderId="d1" /></SidebarControlContext.Provider></Provider>);
    await screen.findByRole("heading", { name: "Research" });

    fireEvent.click(screen.getAllByRole("button", { name: "New document" })[0]);
    const dialog = await screen.findByRole("dialog", { name: "Templates" });
    fireEvent.click(within(dialog).getByRole("button", { name: /^Official letter\s*លិខិតរដ្ឋបាល/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Use this template" }));

    await waitFor(() => expect(window.location.hash).toBe("#/edit/w1"));
    const post = calls.find((c) => c.method === "POST")!;
    const body = post.body as { name: string; content: WorkspaceContent };
    expect(body.name).toBe("Official letter");
    expect(body.content.paper).toEqual({ size: "A4", orientation: "portrait", margin: 20 });
    expect(body.content.pages[0].blocks.map((b) => b.html).slice(0, 2)).toEqual(["ព្រះរាជាណាចក្រកម្ពុជា", "ជាតិ សាសនា ព្រះមហាក្សត្រ"]);
  });

  it("edits a document written here: no scan, and templates added or swapped in (Ctrl+Z undoes)", async () => {
    const letter: WorkspaceContent = {
      paper: { size: "A4", orientation: "portrait", margin: 20 },
      pages: [{ index: 0, width: null, height: null, blocks: [{ id: "b1", type: "title", html: "លិខិត", box: null, script: "khmer", style: {} }] }],
    };
    const calls = mockFetch({
      "GET /api/workspace/files/w1": () => json({ file: written, content: letter }),
      "GET /api/workspace/folders": () => json([]),
      "PUT /api/workspace/files/w1/content": () => json({ version: 2, updated_at: 1764200100, word_count: 9 }),
    });
    render(<Provider store={setup()}><EditorView fileId="w1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    // Nothing that needs a scan.
    expect(calls.some((c) => c.url.endsWith("/original"))).toBe(false);
    expect(screen.queryByRole("radio", { name: "Original" })).toBeNull();
    expect(screen.queryByRole("radio", { name: /Region/ })).toBeNull();
    expect(screen.queryByText("Help improve Khmer reading")).toBeNull();
    fireEvent.keyDown(document.body, { key: "r" }); // the Region shortcut does nothing
    expect(screen.queryByRole("radio", { name: /Region/ })).toBeNull();

    // Add a two-page contract after the letter.
    fireEvent.click(screen.getByRole("button", { name: "Templates" }));
    let dialog = await screen.findByRole("dialog", { name: "Templates" });
    fireEvent.click(within(dialog).getByRole("button", { name: /Contract/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Add as new pages" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("article", { name: "Page 3" })).toBeTruthy();

    // Replace everything with an invitation; Ctrl+Z brings the three pages back.
    fireEvent.click(screen.getByRole("button", { name: "Templates" }));
    dialog = await screen.findByRole("dialog", { name: "Templates" });
    fireEvent.click(within(dialog).getByRole("button", { name: /Invitation/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace this document" }));
    await waitFor(() => expect(screen.queryByRole("article", { name: "Page 2" })).toBeNull());
    expect(screen.queryByRole("textbox", { name: "Title" })).not.toBeNull(); // the invitation's title
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(await screen.findByRole("article", { name: "Page 3" })).toBeTruthy();

    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true), { timeout: 4000 });
    const saved = (calls.filter((c) => c.method === "PUT").at(-1)!.body as { content: WorkspaceContent }).content;
    expect(saved.pages.map((p) => p.index)).toEqual([0, 1, 2]);
    expect(saved.pages[0].blocks[0].id).toBe("b1");
  });

  it("supports keyboard zoom shortcuts and zoom presets in the editor", async () => {
    mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    fireEvent.keyDown(document.body, { key: "=", ctrlKey: true });
    expect(screen.getByRole("button", { name: /Zoom: 110%/ })).toBeTruthy();

    fireEvent.keyDown(document.body, { key: "0", ctrlKey: true });
    expect(screen.getByRole("button", { name: /Zoom: 100%/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Zoom: 100%/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "150%" }));
    expect(screen.getByRole("button", { name: /Zoom: 150%/ })).toBeTruthy();
  });
});

describe("Editor tour", () => {
  // jsdom lays nothing out: give every element a size, except those a test hides.
  function layOut(hidden: string[] = []) {
    return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const gone = hidden.some((name) => this.closest(`[data-tour="${name}"]`));
      const w = gone ? 0 : 120, h = gone ? 0 : 32;
      return { x: 40, y: 60, left: 40, top: 60, width: w, height: h, right: 40 + w, bottom: 60 + h, toJSON: () => ({}) } as DOMRect;
    });
  }
  afterEach(() => vi.restoreAllMocks());

  it("starts by itself the first time, walks through every place on screen, and doesn't start again", async () => {
    localStorage.removeItem("sastra_editor_tour");
    layOut(["ask-ai"]); // e.g. a window too narrow for the Ask AI button
    mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
    });
    const view = render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    let tour = await screen.findByRole("dialog", { name: "Welcome to the document editor" }, { timeout: 3000 });
    expect(within(tour).getByText("1 of 20")).toBeTruthy(); // 21 stops, less the hidden Ask AI button
    expect(document.activeElement).toBe(within(tour).getByRole("button", { name: "Next" }));

    fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog", { name: "Your document" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(screen.getByRole("dialog", { name: "Original and text" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(screen.getByRole("dialog", { name: "Your document" })).toBeTruthy();

    // The editor's shortcuts wait while the tour is open.
    fireEvent.keyDown(document.body, { key: "r" });
    expect(screen.getByRole("radio", { name: /Region/ }).getAttribute("aria-checked")).toBe("false");

    const titles: string[] = [];
    for (let i = 0; i < 30; i++) {
      tour = screen.getByRole("dialog");
      titles.push(within(tour).getByRole("heading").textContent ?? "");
      const done = within(tour).queryByRole("button", { name: "Done" });
      if (done) break;
      fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    }
    expect(titles).toHaveLength(19); // from "Your document" to the end
    expect(titles).not.toContain("Ask AI about this document");
    expect(titles).toEqual(expect.arrayContaining(["Templates", "Elements & logos", "Free layout", "Text formatting", "Design panel", "Export", "Zoom"]));
    expect(titles.at(-1)).toBe("Take the tour again anytime");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("sastra_editor_tour")).toBe("1");

    // Shortcuts work again, and opening the editor again doesn't start the tour.
    fireEvent.keyDown(document.body, { key: "r" });
    expect(screen.getByRole("radio", { name: /Region/ }).getAttribute("aria-checked")).toBe("true");
    view.unmount();
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });
    await new Promise((r) => setTimeout(r, 1200));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("can be taken again from the header, skips what a written document doesn't have, and Esc closes it", async () => {
    layOut();
    const written: WorkspaceFile = { ...file, id: "w1", name: "Letter", mime_type: "application/vnd.sastra.document", size_bytes: 0, has_original: false };
    mockFetch({
      "GET /api/workspace/files/w1": () => json({ file: written, content: { pages: [{ index: 0, width: null, height: null, blocks: content.pages[0].blocks }] } }),
      "GET /api/workspace/folders": () => json([]),
    });
    render(<Provider store={setup()}><EditorView fileId="w1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });
    expect(screen.queryByRole("dialog")).toBeNull(); // already seen

    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    const tour = await screen.findByRole("dialog", { name: "Welcome to the document editor" });
    expect(within(tour).getByText("1 of 18")).toBeTruthy(); // no view switch, scan or scan tools
    fireEvent.click(within(tour).getByRole("button", { name: "Next" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Next" }));
    expect(screen.getByRole("dialog", { name: "Insert" })).toBeTruthy();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Pictures (elements and uploads)", () => {
  const written: WorkspaceFile = { ...file, id: "w1", name: "Letter", mime_type: "application/vnd.sastra.document", size_bytes: 0, has_original: false };
  const letter: WorkspaceContent = {
    paper: { size: "A4", orientation: "portrait", margin: 20 },
    pages: [{ index: 0, width: null, height: null, blocks: [{ id: "b1", type: "title", html: "លិខិត", box: null, script: "khmer", style: {} }] }],
  };
  const manifest = {
    categories: [{ id: "emblem", km: "និមិត្តសញ្ញាខ្មែរ", en: "Khmer symbols" }, { id: "placeholder", km: "កន្លែងដាក់រូប", en: "Logos & placeholders" }],
    elements: [
      { name: "lotus", category: "emblem", km: "ផ្កាឈូក", en: "Lotus", recolor: true, stretch: false, width: 0.16, aspect: 120 / 90, tags: "lotus" },
      { name: "angkor-wat", category: "emblem", km: "ប្រាសាទអង្គរវត្ត", en: "Angkor Wat", recolor: true, stretch: false, width: 0.3, aspect: 200 / 110, tags: "temple" },
      { name: "logo-placeholder-round", category: "placeholder", km: "កន្លែងដាក់ស្លាកសញ្ញា", en: "Logo placeholder (round)", recolor: true, stretch: false, width: 0.13, aspect: 1, tags: "logo" },
    ],
  };
  const logo = { id: "a".repeat(32), name: "Ministry logo.png", mime_type: "image/png", width: 300, height: 100, size_bytes: 1234, created_at: 1 };

  function routes(extra: Record<string, Handler> = {}) {
    return mockFetch({
      "GET /api/workspace/files/w1": () => json({ file: written, content: letter }),
      "GET /api/workspace/folders": () => json([]),
      "GET /api/workspace/elements": () => json(manifest),
      "GET /api/workspace/assets": () => json([logo]),
      [`GET /api/workspace/assets/${logo.id}`]: () => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } }),
      "PUT /api/workspace/files/w1/content": () => json({ version: 2, updated_at: 1764200100, word_count: 1 }),
      ...extra,
    });
  }
  const savedShapes = async (calls: { method: string; body: unknown }[]) => {
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true), { timeout: 4000 });
    return (calls.filter((c) => c.method === "PUT").at(-1)!.body as { content: WorkspaceContent }).content.pages[0].shapes ?? [];
  };

  it("adds a Khmer element from the panel and changes its colour, opacity and layer", async () => {
    const calls = routes();
    render(<Provider store={setup()}><EditorView fileId="w1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    fireEvent.click(screen.getByRole("button", { name: "Elements" }));
    const panel = await screen.findByRole("complementary", { name: "Elements" });
    expect(await within(panel).findByRole("heading", { name: "Khmer symbols" })).toBeTruthy();
    // Search narrows the grid.
    fireEvent.change(within(panel).getByRole("searchbox", { name: "Search elements" }), { target: { value: "temple" } });
    expect(within(panel).queryByRole("button", { name: "Lotus" })).toBeNull();
    fireEvent.change(within(panel).getByRole("searchbox", { name: "Search elements" }), { target: { value: "" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Lotus" }));

    // It lands on the page, selected, at its own proportions.
    fireEvent.click(screen.getByRole("button", { name: "Design" })); // the settings panel (closed on narrow screens)
    const picture = await screen.findByRole("img", { name: "Lotus" });
    expect(picture).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Picture: Lotus" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Colour"), { target: { value: "#9f1d20" } });
    fireEvent.change(screen.getByRole("slider", { name: "Opacity" }), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("switch", { name: "Behind text" }));

    const [shape] = await savedShapes(calls);
    expect(shape).toMatchObject({ kind: "image", src: "element:lotus", fill: "#9f1d20", opacity: 0.6, behind: true, strokeWidth: 0 });
    const [, , w, h] = shape.box;
    expect(w).toBeCloseTo(0.16, 3);
    expect((w * 794) / (h * 1123)).toBeCloseTo(120 / 90, 2); // the lotus's own proportions on A4
  });

  it("uploads a logo, adds it, and swaps a placeholder for it", async () => {
    const calls = routes({
      "POST /api/workspace/assets": () => json({ ...logo, id: "b".repeat(32), name: "New logo.png" }),
    });
    render(<Provider store={setup()}><EditorView fileId="w1" /></Provider>);
    await screen.findByRole("textbox", { name: "Title" });

    // Insert → Picture or logo opens the uploads.
    fireEvent.click(screen.getByRole("button", { name: "Insert" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Picture or logo" }));
    const panel = await screen.findByRole("complementary", { name: "Elements" });
    expect(within(panel).getByRole("tab", { name: "My pictures" }).getAttribute("aria-selected")).toBe("true");
    const input = panel.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([137, 80, 78, 71])], "New logo.png", { type: "image/png" })] } });
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/workspace/assets")).toBe(true));

    // A placeholder from the elements, then "Replace picture" with the uploaded logo.
    fireEvent.click(within(panel).getByRole("tab", { name: "Elements" }));
    fireEvent.click(await within(panel).findByRole("button", { name: "Logo placeholder (round)" }));
    fireEvent.click(screen.getByRole("button", { name: "Design" }));
    fireEvent.click(await screen.findByRole("button", { name: "Replace picture" }));
    expect(within(panel).getByRole("status").textContent).toContain("Pick a picture to replace");
    fireEvent.click(within(panel).getByRole("tab", { name: "My pictures" }));
    fireEvent.click(await within(panel).findByRole("button", { name: "Ministry logo.png" }));

    const shapes = await savedShapes(calls);
    await waitFor(async () => expect((await savedShapes(calls))[0].src).toBe(`asset:${logo.id}`));
    const [shape] = await savedShapes(calls);
    expect(shapes).toHaveLength(1);
    // Same place and width as the placeholder, the logo's own 3:1 proportions; no recolouring.
    expect(shape.box[2]).toBeCloseTo(0.13, 3);
    expect((shape.box[2] * 794) / (shape.box[3] * 1123)).toBeCloseTo(3, 2);
    expect(shape.fill).toBeNull();
    expect(within(panel).queryByRole("status")).toBeNull();
  });
});

describe("FilesView", () => {
  it("offers a way back to the navigation after the sidebar is collapsed", async () => {
    mockFetch({
      "GET /api/workspace/folders": () => json([{ id: "d1", name: "Research", file_count: 0, created_at: 0, updated_at: 0 }]),
      "GET /api/workspace/files": () => json([]),
      "GET /api/workspace/folders/d1/files": () => json([]),
    });
    const toggle = vi.fn();
    const store = setup();
    const view = (collapsed: boolean, folderId?: string) => (
      <Provider store={store}>
        <SidebarControlContext.Provider value={{ collapsed, toggle }}>
          <FilesView folderId={folderId} />
        </SidebarControlContext.Provider>
      </Provider>
    );

    // Home: the toggle sits in the page header and is visible on desktop while collapsed.
    const { rerender } = render(view(true));
    await screen.findByRole("heading", { name: "Documents" });
    const button = screen.getByRole("button", { name: "Expand sidebar" });
    expect(button.className).not.toMatch(/md:hidden/);
    fireEvent.click(button);
    expect(toggle).toHaveBeenCalledTimes(1);

    // Inside a folder it sits beside the breadcrumb.
    rerender(view(true, "d1"));
    await screen.findByRole("heading", { name: "Research" });
    expect(screen.getByRole("button", { name: "Expand sidebar" }).className).not.toMatch(/md:hidden/);

    // With the sidebar expanded, desktop hides it; phones still get it to open the drawer.
    rerender(view(false, "d1"));
    expect(screen.getByRole("button", { name: "Expand sidebar" }).className).toMatch(/md:hidden/);
  });

  it("rejects files that aren't PDFs or images before uploading", async () => {
    const calls = mockFetch({
      "GET /api/workspace/folders": () => json([{ id: "d1", name: "Research", file_count: 0, created_at: 0, updated_at: 0 }]),
      "GET /api/workspace/folders/d1/files": () => json([]),
    });
    render(<Provider store={setup()}><FilesView folderId="d1" /></Provider>);
    await screen.findByRole("heading", { name: "Research" });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["x"], "notes.docx", { type: "application/msword" })] } });
    });
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("searches, loads image thumbnails, and deletes several selected files", async () => {
    let list: WorkspaceFile[] = [
      { ...file, id: "f1", name: "scan.png" },
      { ...file, id: "f2", name: "report.pdf", mime_type: "application/pdf" },
      { ...file, id: "f3", name: "notes.jpg", mime_type: "image/jpeg" },
    ];
    const remove = (id: string) => () => {
      list = list.filter((f) => f.id !== id);
      return json({ status: "ok" });
    };
    const thumb = () => new Response(new Uint8Array([82, 73, 70, 70]), { headers: { "Content-Type": "image/webp" } });
    const calls = mockFetch({
      "GET /api/workspace/folders": () => json([{ id: "d1", name: "Research", file_count: list.length, created_at: 0, updated_at: 0 }]),
      "GET /api/workspace/folders/d1/files": () => json(list),
      "GET /api/workspace/files/f1/thumbnail": thumb,
      "GET /api/workspace/files/f3/thumbnail": thumb,
      "DELETE /api/workspace/files/f1": remove("f1"),
      "DELETE /api/workspace/files/f3": remove("f3"),
    });
    render(<Provider store={setup()}><FilesView folderId="d1" /></Provider>);
    await screen.findByText("report.pdf");

    // Thumbnails are fetched for images only; PDFs show an icon.
    await waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith("/thumbnail")).map((c) => c.url).sort()).toEqual([
        "/api/workspace/files/f1/thumbnail",
        "/api/workspace/files/f3/thumbnail",
      ]),
    );

    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "REPORT" } });
    expect(screen.queryByText("scan.png")).toBeNull();
    expect(screen.getByText("report.pdf")).toBeTruthy();
    fireEvent.change(search, { target: { value: "" } });

    fireEvent.click(screen.getByRole("checkbox", { name: "scan.png" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "notes.jpg" }));
    fireEvent.click(screen.getByRole("button", { name: /Delete selected \(2\)/ }));
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("scan.png")).toBeNull());
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.url)).toEqual(["/api/workspace/files/f1", "/api/workspace/files/f3"]);
    expect(screen.getByText("report.pdf")).toBeTruthy();
  });
});

describe("OriginalPane", () => {
  it("says so when the original can't be loaded instead of spinning forever", async () => {
    mockFetch({
      "GET /api/workspace/files/f1": () => json({ file, content }),
      "GET /api/workspace/files/f1/original": () => json({ detail: "gone" }, 404),
      "GET /api/workspace/folders": () => json([]),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    expect(await screen.findByText("The original file couldn't be shown.")).toBeTruthy();
  });
});
