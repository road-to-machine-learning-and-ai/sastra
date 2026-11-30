import { describe, expect, it } from "vitest";
import type { WorkspaceBlock } from "../types";
import { alignBox, framesFromRects, moveLayer, newFrame, nudgeBox, snapMove, snapResize, snapTargets, toFlow } from "./canvas";

const block = (id: string, frame?: [number, number, number, number]): WorkspaceBlock => ({ id, type: "body", html: id, box: null, script: "latin", style: {}, ...(frame ? { frame } : {}) });

describe("free layout geometry", () => {
  it("turns where blocks are drawn into frames on the paper", () => {
    // An A4 sheet drawn 800 px wide (paper 1131 px tall) at (100, 50); the text overflows below.
    const frames = framesFromRects({ left: 100, top: 50, width: 800, height: 1400 }, 297 / 210, new Map([
      ["title", { left: 180, top: 90, width: 640, height: 40 }],
      ["hidden", { left: 0, top: 0, width: 0, height: 0 }],
    ]));
    const [x, y, w, h] = frames.get("title")!;
    expect([x, w]).toEqual([0.1, 0.8]);
    expect(y).toBeCloseTo(40 / (800 * 297 / 210), 4);
    expect(h).toBeCloseTo(40 / (800 * 297 / 210), 4);
    expect(frames.has("hidden")).toBe(false); // not drawn: not measured
  });

  it("snaps a dragged box to the page centre, its margins and other items", () => {
    const targets = snapTargets([[0.6, 0.3, 0.3, 0.1]], 0.1, 0.07);
    const centred = snapMove([0.248, 0.5, 0.5, 0.05], targets, 0.01, 0.01);
    expect(centred.box[0]).toBeCloseTo(0.25); // its centre on the page's centre line
    expect(centred.guides.x).toEqual([0.5]);
    const aligned = snapMove([0.105, 0.296, 0.3, 0.1], targets, 0.01, 0.01);
    expect(aligned.box[0]).toBeCloseTo(0.1); // left edge on the margin
    expect(aligned.box[1]).toBeCloseTo(0.3); // top edge level with the other item
    const free = snapMove([0.33, 0.62, 0.11, 0.05], targets, 0.01, 0.01);
    expect(free.box).toEqual([0.33, 0.62, 0.11, 0.05]);
    expect(free.guides).toEqual({ x: [], y: [] });
  });

  it("snaps only the edges being dragged when resizing", () => {
    const targets = snapTargets([], 0.1, 0.07);
    const { box, guides } = snapResize([0.2, 0.2, 0.695, 0.3], "e", targets, 0.01, 0.01);
    expect(box[0]).toBe(0.2);
    expect(box[0] + box[2]).toBeCloseTo(0.9); // the right edge on the right margin
    expect(guides).toEqual({ x: [0.9], y: [] });
  });

  it("nudges, aligns to the page, and layers", () => {
    expect(nudgeBox([0.1, 0.1, 0.2, 0.1], 0.01, -0.2)).toEqual([0.11, 0, 0.2, 0.1]); // kept on the page
    expect(alignBox([0.3, 0.3, 0.2, 0.1], "center", 0.1, 0.07)).toEqual([0.4, 0.3, 0.2, 0.1]);
    expect(alignBox([0.3, 0.3, 0.2, 0.1], "bottom", 0.1, 0.07)).toEqual([0.3, 0.83, 0.2, 0.1]);
    const layers = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(moveLayer(layers, "a", "forward").map((l) => l.id)).toEqual(["b", "a", "c"]);
    expect(moveLayer(layers, "a", "backward")).toBe(layers); // already at the back
  });

  it("goes back to a document in reading order", () => {
    const blocks = [block("footer", [0.1, 0.9, 0.8, 0.05]), block("right", [0.55, 0.2, 0.35, 0.3]), block("left", [0.1, 0.205, 0.4, 0.3]), block("title", [0.1, 0.05, 0.8, 0.08])];
    const flow = toFlow(blocks);
    expect(flow.map((b) => b.id)).toEqual(["title", "left", "right", "footer"]);
    expect(flow.every((b) => !("frame" in b))).toBe(true);
  });

  it("drops new frames where they can be seen, without stacking them exactly", () => {
    const page = { index: 0, width: null, height: null, blocks: [block("a", [0.3, 0.4, 0.4, 0.05])] };
    expect(newFrame(page, 0.4, 0.05)).toEqual([0.32, 0.42, 0.4, 0.05]);
  });
});
