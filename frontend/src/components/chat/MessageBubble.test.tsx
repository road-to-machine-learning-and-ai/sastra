import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../store";
import { setResponseLanguage } from "../../features/chat/chatSlice";
import { MessageBubble } from "./MessageBubble";

afterEach(cleanup);

function show(content: string, options: { streaming?: boolean; stage?: "reading_document" | "searching" | null; error?: string; stopped?: boolean; retry?: () => void; regenerate?: () => void; locale?: "en" | "km" } = {}) {
  const store = makeStore();
  store.dispatch(setResponseLanguage(options.locale ?? "en"));
  return render(<Provider store={store}><MessageBubble
    message={{ role: "assistant", content, timestamp: new Date().toISOString() }}
    isLast isStreaming={options.streaming ?? false}
    processingStage={options.stage ?? null}
    generationError={options.error ?? null}
    generationStopped={options.stopped ?? false}
    onRetry={options.retry ?? vi.fn()}
    onRegenerate={options.regenerate}
    messageIndex={0}
    onOpenImageGallery={() => {}}
  /></Provider>);
}

describe("assistant generation state", () => {
  it("shows a real document processing stage with minimal dots", () => {
    const { container } = show("", { streaming: true, stage: "reading_document" });
    expect(screen.getByRole("status").textContent).toContain("Reading extracted text");
    expect(container.querySelectorAll(".sastra-thinking-dot")).toHaveLength(3);
    expect(container.querySelector(".lucide-sparkles")).toBeNull();
  });

  it("replaces the waiting label when response text arrives", () => {
    show("First token", { streaming: true, stage: null });
    expect(screen.queryByText(/Thinking/)).toBeNull();
    expect(screen.getByText("First token")).toBeTruthy();
  });

  it("uses Khmer processing labels when the interface is Khmer", () => {
    show("", { streaming: true, stage: "searching", locale: "km" });
    expect(screen.getByRole("status").textContent).toContain("កំពុងស្វែងរកព័ត៌មាន");
  });

  it("shows an error and retries on request", () => {
    const retry = vi.fn();
    show("", { error: "Connection lost", retry });
    expect(screen.getByRole("alert").textContent).toContain("Connection lost");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("assistant reply header", () => {
  it("shows no logo or 'Sastra AI' name, only the answer (time moves to the action row)", () => {
    const { container } = show("The answer");
    expect(screen.getByText("The answer")).toBeTruthy();
    expect(screen.queryByText("Sastra AI")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("time")).toHaveLength(1);
  });

  it("offers copy, listen, share, pin and feedback, but no export or download", () => {
    show("The answer");
    expect(screen.getByRole("button", { name: /copy/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /pin message/i })).toBeTruthy();
    expect(screen.queryByTitle(/export/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /export|download/i })).toBeNull();
  });

  it("offers to regenerate the latest reply only", () => {
    const regenerate = vi.fn();
    show("The answer", { regenerate });
    fireEvent.click(screen.getByRole("button", { name: "Regenerate response" }));
    expect(regenerate).toHaveBeenCalledOnce();
    cleanup();
    show("An older answer");
    expect(screen.queryByRole("button", { name: "Regenerate response" })).toBeNull();
  });
});

describe("user message with an attached document", () => {
  it("shows the document on the sent message, linking to it", () => {
    const store = makeStore();
    store.dispatch(setResponseLanguage("en"));
    render(<Provider store={store}><MessageBubble
      message={{ role: "user", content: "Summarise this", timestamp: new Date().toISOString(), documents: [{ id: "f_1", name: "report.pdf" }] }}
      isLast={false} isStreaming={false} processingStage={null} generationError={null} generationStopped={false}
      onRetry={vi.fn()} messageIndex={0} onOpenImageGallery={() => {}}
    /></Provider>);
    fireEvent.click(screen.getByRole("button", { name: "report.pdf" }));
    expect(window.location.hash).toBe("#/edit/f_1");
  });
});
