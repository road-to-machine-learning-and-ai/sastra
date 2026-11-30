import { describe, expect, it } from "vitest";
import { blocksToCheck, findTextRanges, keepPresent } from "./uncertain";
import type { WorkspaceContent } from "../types";

describe("words the OCR wasn't sure of", () => {
  it("finds every occurrence, across inline tags", () => {
    const el = document.createElement("div");
    el.innerHTML = "ខ្ញុំទៅ<b>សាលា</b>រៀន និងសាលារៀន";
    const ranges = findTextRanges(el, ["សាលារៀន", "absent"]);
    expect(ranges.map((r) => r.toString())).toEqual(["សាលារៀន", "សាលារៀន"]);
  });

  it("forgets words the user corrected", () => {
    expect(keepPresent(["ពិភពលោគ", "សួស្តី"], "សួស្តី ពិភពលោក")).toEqual(["សួស្តី"]);
    expect(keepPresent(["ពិភពលោគ"], "ពិភពលោក")).toBeUndefined();
    expect(keepPresent(undefined, "x")).toBeUndefined();
  });

  it("lists blocks to check in document order", () => {
    const block = (id: string, uncertain?: string[]) => ({ id, type: "body" as const, html: id, box: null, script: "latin" as const, style: {}, uncertain });
    const content = { pages: [
      { index: 0, width: null, height: null, blocks: [block("a"), block("b", ["x"])] },
      { index: 1, width: null, height: null, blocks: [block("c", ["y", "z"])] },
    ] } as unknown as WorkspaceContent;
    expect(blocksToCheck(content).map((b) => b.id)).toEqual(["b", "c"]);
    expect(blocksToCheck(null)).toEqual([]);
  });
});
