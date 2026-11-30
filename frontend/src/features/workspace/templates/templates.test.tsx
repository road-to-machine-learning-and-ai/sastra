import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../../store";
import { setResponseLanguage } from "../../chat/chatSlice";
import { sanitizeHtml } from "../editor/blocks";
import type { WorkspaceContent } from "../types";
import { DOC_STYLES, DOC_STYLE_MAP, applyDocStyle } from "../styles/docStyles";
import { TEMPLATE_CATEGORIES, TEMPLATES, templatePages } from "./catalog";
import { TemplateGallery } from "./TemplateGallery";

afterEach(cleanup);

/** The built-in elements the server ships (backend/assets/elements). */
// Read when the backend sits next to the frontend (not in the frontend-only Docker build).
const manifests = Object.values(
  import.meta.glob<{ elements: { name: string }[] }>("../../../../../backend/assets/elements/manifest.json", { eager: true, import: "default" }),
);
const ELEMENTS = manifests.length ? new Set(manifests[0].elements.map((e) => e.name)) : null;
const LANDSCAPE = new Set(["commendation", "training-certificate", "appreciation"]);
const TWO_PAGES = new Set(["contract", "mou", "employment-contract", "press-release-bilingual"]);

const ids = (c: WorkspaceContent) => c.pages.flatMap((p) => [...p.blocks.map((b) => b.id), ...(p.shapes ?? []).map((s) => s.id)]);

describe("template catalog", () => {
  it("covers every kind of document, each with a Khmer and an English name", () => {
    expect(ELEMENTS?.size ?? 0).toBeGreaterThan(50); // the element list was found
    expect(TEMPLATES.length).toBe(63);
    for (const cat of TEMPLATE_CATEGORIES) expect(TEMPLATES.some((t) => t.category === cat)).toBe(true);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) {
      expect(t.name.km).toMatch(/[ក-៿]/);
      expect(t.name.en).toMatch(/[A-Za-z]/);
      expect(t.desc.km && t.desc.en).toBeTruthy();
      expect(DOC_STYLE_MAP.has(t.style)).toBe(true);
    }
    const names = TEMPLATES.map((t) => t.id);
    for (const kind of ["law", "royal-decree", "sub-decree", "prakas", "decision", "circular", "deika", "official-letter", "bilingual-official", "invitation", "notice", "report", "minutes", "proposal", "application", "press-release", "commendation", "wedding-invitation", "contract", "authorization", "palm-leaf", "kraing", "inscription", "chronicle", "didactic-verse", "book-chapter", "lesson", "thesis", "newspaper", "magazine", "invoice",
      "ministry-letter", "english-letter", "press-release-bilingual", "note-verbale", "mission-order", "attestation", "transmittal", "speech", "agenda",
      "report-cover", "project-brief", "exam-paper", "kathen", "funeral", "housewarming", "congratulation", "condolence", "appeal", "mou",
      "employment-contract", "cv", "leave-request", "work-certificate", "recruitment", "training-certificate", "appreciation", "quotation",
      "receipt", "purchase-order", "menu", "newsletter"]) {
      expect(names).toContain(kind);
    }
  });

  it("provides all 9 researched Khmer document styles and applies them cleanly", () => {
    expect(DOC_STYLES).toHaveLength(9);
    const official = TEMPLATES.find((t) => t.id === "official-letter")!.build();
    const ministry = applyDocStyle(official, "ministry-kbach");
    expect(ministry.paper?.style).toBe("ministry-kbach");
    expect(ministry.pages[0].blocks[0].style.fontFamily).toContain("Moul");

    const kraing = applyDocStyle(ministry, "kraing-black");
    expect(kraing.paper?.style).toBe("kraing-black");
    expect(kraing.pages[0].blocks.some((b) => b.style.color === "#F2ECE1")).toBe(true);

    const restored = applyDocStyle(kraing, "official-state");
    expect(restored.paper?.style).toBe("official-state");
    expect(restored.pages[0].blocks.some((b) => b.style.color === "#20241E")).toBe(true);
  });

  it("leaves out identity papers that only the authorities issue", () => {
    const all = TEMPLATES.map((t) => `${t.name.km} ${t.name.en}`).join(" ");
    // A training certificate or a letter of thanks is the organiser's own paper; these are the state's.
    for (const word of ["អត្តសញ្ញាណប័ណ្ណ", "សំបុត្រកំណើត", "លិខិតឆ្លងដែន", "សញ្ញាបត្រ", "សៀវភៅគ្រួសារ", "ប្លង់", "ID card", "identity", "passport", "birth certificate", "marriage certificate", "diploma", "land title", "family book"]) {
      expect(all.toLowerCase()).not.toContain(word.toLowerCase());
    }
  });

  it.each(TEMPLATES.map((t) => [t.id, t] as const))("%s is valid content the server will accept", (_id, t) => {
    const a = t.build();
    const b = t.build();
    expect(a.paper?.size).toBe("A4");
    expect(a.paper?.margin).toBe(20);
    expect(a.paper?.orientation).toBe(LANDSCAPE.has(t.id) ? "landscape" : "portrait");
    if (a.paper?.style) expect(DOC_STYLE_MAP.has(a.paper.style)).toBe(true);
    expect(a.pages.map((p) => p.index)).toEqual(a.pages.map((_, i) => i));
    expect(a.pages.length).toBe(TWO_PAGES.has(t.id) ? 2 : 1);
    // Fresh ids every time, so a template can be used twice in one document.
    expect(new Set(ids(a)).size).toBe(ids(a).length);
    expect(ids(a).some((id) => ids(b).includes(id))).toBe(false);
    for (const p of a.pages) {
      expect(p.blocks.length).toBeGreaterThan(0);
      for (const blk of p.blocks) {
        expect(blk.box).toBeNull();
        expect(sanitizeHtml(blk.html)).toBe(blk.html); // nothing the server would strip
        if (blk.type === "table") {
          const rows = blk.table!.rows;
          expect(rows.every((r) => r.length === rows[0].length)).toBe(true);
          for (const cell of rows.flat()) expect(sanitizeHtml(cell.html)).toBe(cell.html);
          if (blk.table!.colWidths) expect(blk.table!.colWidths).toHaveLength(rows[0].length);
        }
        if (blk.frame) blk.frame.forEach((v) => expect(v).toBeGreaterThanOrEqual(0));
      }
      // Pictures are built-in elements (placeholders for logos, seals and photos), on the page.
      for (const shape of p.shapes ?? []) {
        const [x, y, w, h] = shape.box;
        expect(Math.min(x, y, w, h)).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(1.0001);
        expect(y + h).toBeLessThanOrEqual(1.0001);
        if (shape.kind === "image") {
          expect(shape.src).toMatch(/^element:[a-z0-9-]+$/);
          if (ELEMENTS) expect(ELEMENTS).toContain(shape.src!.slice(8));
        }
      }
    }
  });

  it("official documents start with the kingdom and its motto", () => {
    for (const id of ["law", "royal-decree", "sub-decree", "prakas", "official-letter", "contract", "ministry-letter", "mission-order", "congratulation", "employment-contract", "mou"]) {
      const first = TEMPLATES.find((t) => t.id === id)!.build().pages[0].blocks.slice(0, 2).map((b) => b.html);
      expect(first).toEqual(["ព្រះរាជាណាចក្រកម្ពុជា", "ជាតិ សាសនា ព្រះមហាក្សត្រ"]);
    }
  });

  it("renumbers a template's pages to follow a document's", () => {
    const contract = TEMPLATES.find((t) => t.id === "contract")!.build();
    expect(templatePages(contract, 3).map((p) => p.index)).toEqual([3, 4]);
  });
});

/** A template's card in the gallery, by the name it shows. */
function card(name: string) {
  const li = screen.getAllByRole("listitem").find((el) => el.querySelector("p")?.textContent === name);
  if (!li) throw new Error(`no template card named ${name}`);
  return within(li).getByRole("button");
}

function show(props: Parameters<typeof TemplateGallery>[0], locale: "km" | "en" = "en") {
  const store = makeStore();
  store.dispatch(setResponseLanguage(locale));
  return render(<Provider store={store}><TemplateGallery {...props} /></Provider>);
}

describe("TemplateGallery", () => {
  it("browses by kind and by name, then makes a document from the choice", () => {
    const onCreate = vi.fn();
    const onClose = vi.fn();
    show({ mode: "create", onCreate, onClose });
    const dialog = screen.getByRole("dialog", { name: "Templates" });
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(63);

    fireEvent.click(screen.getByRole("button", { name: /Legal instruments/ }));
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search templates" }), { target: { value: "ប្រកាស" } });
    // Khmer or English, names and descriptions.
    const found = within(dialog).getAllByRole("listitem").map((li) => within(li).getByRole("button").getAttribute("aria-pressed") !== null && li.querySelector("p")!.textContent);
    expect(found).toEqual(["Prakas", "Press release", "Bilingual press release"]);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search templates" }), { target: { value: "invitation" } });
    const card = screen.getByRole("button", { name: /^Invitation/ });
    const use = screen.getByRole("button", { name: "Use this template" });
    expect((use as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(use);
    expect(onCreate).toHaveBeenCalledOnce();
    const [tpl, content] = onCreate.mock.calls[0];
    expect(tpl.id).toBe("invitation");
    expect(content.pages[0].blocks.some((b: { html: string }) => b.html === "លិខិតអញ្ជើញ")).toBe(true);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search templates" }), { target: { value: "zzzz" } });
    expect(screen.getByText("No template matches.")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  }, 20000); // 63 previews take a while to draw in jsdom

  it("in the editor, adds a template after the pages or replaces them", () => {
    const onApply = vi.fn();
    show({ mode: "apply", onApply, onClose: vi.fn() }, "km");
    expect(screen.getByRole("dialog", { name: "ពុម្ពឯកសារ" })).toBeTruthy();
    fireEvent.click(card("កិច្ចសន្យា"));
    fireEvent.click(screen.getByRole("button", { name: "បន្ថែមជាទំព័រថ្មី" }));
    expect(onApply.mock.calls[0][0].id).toBe("contract");
    expect(onApply.mock.calls[0][2]).toBe("append");
    fireEvent.click(screen.getByRole("button", { name: "ជំនួសឯកសារនេះ" }));
    expect(onApply.mock.calls[1][2]).toBe("replace");
  });

  it("zooms into a selected Khmer template and steps through multi-page templates", () => {
    show({ mode: "create", onCreate: vi.fn(), onClose: vi.fn() });
    const dialog = screen.getByRole("dialog", { name: "Templates" });
    fireEvent.click(card("Contract"));

    // Multi-page navigation (Contract has 2 pages) and zoom controls inside the inspector.
    const inspector = within(dialog).getByRole("region", { name: "Zoom" });
    expect(within(inspector).getByText("1 / 2")).toBeTruthy();
    fireEvent.click(within(inspector).getByRole("button", { name: "Next page" }));
    expect(within(inspector).getByText("2 / 2")).toBeTruthy();

    fireEvent.click(within(inspector).getByRole("button", { name: "Zoom in" }));
    expect(within(inspector).getByRole("button", { name: /110%/ })).toBeTruthy();
    fireEvent.click(within(inspector).getByRole("button", { name: /110%/ }));
    fireEvent.click(within(inspector).getByRole("menuitem", { name: "200%" }));
    expect(within(inspector).getByRole("button", { name: /200%/ })).toBeTruthy();
  });

  it("lets the user preview and switch Khmer document styles before creating", () => {
    const onCreate = vi.fn();
    show({ mode: "create", onCreate, onClose: vi.fn() });
    const dialog = screen.getByRole("dialog", { name: "Templates" });
    fireEvent.click(within(dialog).getByRole("button", { name: /^Invitation/ }));

    const picker = within(dialog).getByRole("group", { name: "Document style" });
    const ministryBtn = within(picker).getByRole("button", { name: "Ministry Kbach" });
    fireEvent.click(ministryBtn);
    expect(ministryBtn.getAttribute("aria-pressed")).toBe("true");

    const kraingBtn = within(picker).getByRole("button", { name: "Black Kraing" });
    fireEvent.click(kraingBtn);
    expect(kraingBtn.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(dialog).getByRole("button", { name: "Use this template" }));
    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.calls[0][1].paper.style).toBe("kraing-black");
  });
});
