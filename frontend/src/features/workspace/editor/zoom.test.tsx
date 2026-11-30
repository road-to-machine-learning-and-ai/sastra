import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ZoomControls } from "./ZoomControls";
import { clampZoom, computeFitZoom, stepZoom } from "./zoom";

afterEach(cleanup);

describe("zoom math", () => {
  it("clamps and steps zoom levels cleanly", () => {
    expect(clampZoom(0.1)).toBe(0.25);
    expect(clampZoom(5)).toBe(3);
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(0.25, -1)).toBe(0.25);
    expect(stepZoom(3, 1)).toBe(3);
  });

  it("computes fit-width and fit-page scales for paper inside a pane", () => {
    // A4 portrait is ~794x1123. Inside a 448x648 container with 48px padding -> 400x600 available.
    expect(computeFitZoom(448, 648, 794, 1123, "fit-width")).toBeCloseTo(0.5, 2);
    // Tall narrow pane: fit-page constrains by height (600 / 1123 = 0.53) vs width (800 / 794 = 1.01).
    expect(computeFitZoom(848, 648, 794, 1123, "fit-page")).toBeCloseTo(0.53, 2);
    expect(computeFitZoom(0, 0, 794, 1123, "fit-width")).toBe(1);
  });
});

describe("ZoomControls", () => {
  const labels = {
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    zoomLevel: "Zoom",
    fitWidth: "Fit width",
    fitPage: "Fit page",
    actualSize: "Actual size (100%)",
  };

  it("steps zoom, switches fit modes, and selects presets from the menu", () => {
    const onMode = vi.fn();
    const onZoom = vi.fn();
    render(<ZoomControls mode="fit-width" effectiveZoom={0.85} onMode={onMode} onZoom={onZoom} labels={labels} />);

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(onMode).toHaveBeenLastCalledWith("custom");
    expect(onZoom).toHaveBeenLastCalledWith(0.9);

    fireEvent.click(screen.getByRole("button", { name: "Fit page" }));
    expect(onMode).toHaveBeenLastCalledWith("fit-page");

    fireEvent.click(screen.getByRole("button", { name: "Zoom: 85%" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "150%" }));
    expect(onZoom).toHaveBeenLastCalledWith(1.5);
  });
});
