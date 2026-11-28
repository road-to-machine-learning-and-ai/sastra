import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Absolute API URLs: Node's fetch/Request can't resolve relative ones in tests.
vi.mock("../../config/api", () => ({
  API_BASE: "http://test.local",
  AUTH_TOKEN_KEY: "sastra_auth_token",
  authHeaders: (extra: Record<string, string> = {}) => ({ ...extra, Authorization: "Bearer tok" }),
  resolveApiBase: () => "",
}));

import { makeStore } from "../../store";
import { setResponseLanguage } from "../chat/chatSlice";
import { parseHash, routeToHash } from "../../lib/route";
import { countWords, detectScript, sanitizeHtml } from "./editor/blocks";
import EditorView from "./editor/EditorView";
import FilesView from "./FilesView";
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
      "GET /api/workspace/files/f1": () => json({ file: { ...file, status: "failed", error: "The AI service is busy." }, content: null }),
      "GET /api/workspace/files/f1/original": () => new Response(new Uint8Array([137, 80, 78, 71])),
      "GET /api/workspace/folders": () => json([]),
    });
    render(<Provider store={setup()}><EditorView fileId="f1" /></Provider>);
    expect(await screen.findByText(/Transcription failed: The AI service is busy\./)).toBeTruthy();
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

describe("FilesView", () => {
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
