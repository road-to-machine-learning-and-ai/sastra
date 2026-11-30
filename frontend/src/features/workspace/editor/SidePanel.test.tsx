import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TRANSLATIONS } from "../../../i18n/translations";
import type { DocStyleId, Paper, WorkspaceBlock, WorkspaceFile } from "../types";
import { SidePanel, type Arrange } from "./SidePanel";

const t = TRANSLATIONS.en.files;
const file: WorkspaceFile = {
  id: "f1", folder_id: "d1", name: "scan.png", mime_type: "image/png", size_bytes: 1234, page_count: 1,
  status: "ready", error: null, progress: null, version: 3, word_count: 146, created_at: 1764200000, updated_at: 1764200000,
};
const block: WorkspaceBlock = { id: "b1", type: "body", html: "សួស្តី", box: [0.1, 0.1, 0.8, 0.1], script: "khmer", style: {} };
const paper: Paper = { size: "A4", orientation: "portrait", margin: 20 };

function show(overrides: Partial<WorkspaceBlock> = {}, extra: { arrange?: Arrange | null; freeLayout?: boolean; onFreeLayout?: () => void; onDocStyle?: (id: DocStyleId) => void; paper?: Paper; noBlock?: boolean } = {}) {
  const { noBlock, paper: customPaper, ...rest } = extra;
  const handlers = { onType: vi.fn(), onStyle: vi.fn(), onAddBlock: vi.fn(), onDeleteBlock: vi.fn(), onTableOp: vi.fn(), onShape: vi.fn(), onDeleteShape: vi.fn(), onPaper: vi.fn(), onDocStyle: extra.onDocStyle ?? vi.fn() };
  render(<SidePanel t={t} locale="en" file={file} version={3} wordCount={146} block={noBlock ? null : { ...block, ...overrides }} shape={null} paper={customPaper ?? paper} {...handlers} {...rest} />);
  return handlers;
}

afterEach(cleanup);

describe("Design panel", () => {
  it("groups text and paragraph settings, with units, and no control that does nothing", () => {
    show();
    expect(screen.getByRole("heading", { name: "Text" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Paragraph" })).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: "Script" })).toBeNull(); // changed nothing on the page or in exports
    expect(screen.queryByText("146 words")).toBeNull(); // already in the status bar and the Info tab
    // Every number says what it measures.
    for (const [label, unit] of [["Size", "px"], ["Line height", "×"], ["Letter spacing", "px"], ["Space after", "px"]]) {
      const field = screen.getByRole("spinbutton", { name: label });
      expect(field.parentElement!.textContent).toContain(unit);
    }
  });

  it("steps spacing in sensible amounts", () => {
    const { onStyle } = show({ style: { lineHeight: 1.65, fontSize: 15, letterSpacing: 0, spacingAfter: 8 } });
    fireEvent.click(screen.getByRole("button", { name: "Line height +" }));
    expect(onStyle).toHaveBeenLastCalledWith({ lineHeight: 1.7 }); // 1.65 + 0.05, without float noise
    fireEvent.click(screen.getByRole("button", { name: "Letter spacing +" }));
    expect(onStyle).toHaveBeenLastCalledWith({ letterSpacing: 0.5 });
    fireEvent.click(screen.getByRole("button", { name: "Space after −" }));
    expect(onStyle).toHaveBeenLastCalledWith({ spacingAfter: 6 });
    fireEvent.click(screen.getByRole("button", { name: "Size +" }));
    expect(onStyle).toHaveBeenLastCalledWith({ fontSize: 16 });
  });

  it("offers named colours, and any other colour", () => {
    const { onStyle } = show();
    expect(screen.getByRole("button", { name: "Text colour: Ink" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Text colour: Red" }));
    expect(onStyle).toHaveBeenLastCalledWith({ color: "#B42318" });
    fireEvent.change(screen.getByLabelText("Other colour"), { target: { value: "#123abc" } });
    expect(onStyle).toHaveBeenLastCalledWith({ color: "#123ABC" });
    expect(screen.getByRole("button", { name: "Highlight: None" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Highlight: Yellow" }));
    expect(onStyle).toHaveBeenLastCalledWith({ highlight: "#FDE68A" });
  });

  it("marks a colour that isn't a preset on the picker", () => {
    show({ style: { color: "#123ABC" } });
    expect(screen.getAllByRole("button", { name: /^Text colour:/ }).every((b) => b.getAttribute("aria-pressed") === "false")).toBe(true);
  });

  it("keeps adding and deleting blocks in reach below the settings", () => {
    const { onAddBlock, onDeleteBlock } = show();
    const footer = screen.getByRole("button", { name: "Add text block" }).parentElement!;
    fireEvent.click(within(footer).getByRole("button", { name: "Add text block" }));
    fireEvent.click(within(footer).getByRole("button", { name: "Delete block" }));
    expect(onAddBlock).toHaveBeenCalledOnce();
    expect(onDeleteBlock).toHaveBeenCalledOnce();
  });

  it("places a free-layout block by the number, lines it up with the page, and layers it", () => {
    const frame: [number, number, number, number] = [0.1, 0.2, 0.5, 0.1];
    const arrange: Arrange = { box: frame, paperWidth: 800, paperHeight: 1000, onBox: vi.fn(), onAlign: vi.fn(), onLayer: vi.fn(), onDuplicate: vi.fn() };
    show({ frame }, { arrange, freeLayout: true, onFreeLayout: vi.fn() });
    // Position and size in paper pixels.
    const value = (name: string) => (screen.getByRole("spinbutton", { name }) as HTMLInputElement).value;
    expect([value("X position"), value("Y position"), value("Width"), value("Height")]).toEqual(["80", "200", "400", "100"]);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Width" }), { target: { value: "600" } });
    expect(arrange.onBox).toHaveBeenLastCalledWith([0.1, 0.2, 0.75, 0.1]);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Y position" }), { target: { value: "500" } });
    expect(arrange.onBox).toHaveBeenLastCalledWith([0.1, 0.5, 0.5, 0.1]);
    fireEvent.click(screen.getByRole("button", { name: "Centre horizontally" }));
    expect(arrange.onAlign).toHaveBeenLastCalledWith("center");
    fireEvent.click(screen.getByRole("button", { name: "Align bottom" }));
    expect(arrange.onAlign).toHaveBeenLastCalledWith("bottom");
    fireEvent.click(screen.getByRole("button", { name: "Bring forward" }));
    expect(arrange.onLayer).toHaveBeenLastCalledWith("forward");
    fireEvent.click(screen.getByRole("button", { name: "Send backward" }));
    expect(arrange.onLayer).toHaveBeenLastCalledWith("backward");
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(arrange.onDuplicate).toHaveBeenCalledOnce();
    // Says what exports keep, and doesn't offer free layout again.
    expect(screen.getByText(t.freeLayoutWordNote)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.freeLayoutOn })).toBeNull();
  });

  it("suggests free layout for a block that still flows like a document", () => {
    const onFreeLayout = vi.fn();
    show({}, { freeLayout: false, onFreeLayout });
    expect(screen.queryByRole("spinbutton", { name: "X position" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: t.freeLayoutOn }));
    expect(onFreeLayout).toHaveBeenCalledOnce();
  });

  it("lets the user switch Khmer document styles from both page view and block view", () => {
    const { onDocStyle } = show({}, { noBlock: true, paper: { ...paper, style: "official-state" } });
    const picker = screen.getByRole("group", { name: "Document style" });
    fireEvent.click(within(picker).getByRole("button", { name: "Ministry Kbach" }));
    expect(onDocStyle).toHaveBeenLastCalledWith("ministry-kbach");

    cleanup();
    const { onDocStyle: onDocStyleFromBlock } = show({}, { paper: { ...paper, style: "ministry-kbach" } });
    const blockPicker = screen.getByRole("group", { name: "Document style" });
    expect(within(blockPicker).getByRole("button", { name: "Ministry Kbach" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(blockPicker).getByRole("button", { name: "Black Kraing" }));
    expect(onDocStyleFromBlock).toHaveBeenLastCalledWith("kraing-black");
  });
});
