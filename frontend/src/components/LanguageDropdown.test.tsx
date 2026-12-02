import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../store";
import { setReplyLanguage, setResponseLanguage } from "../features/chat/chatSlice";
import LanguageDropdown from "./LanguageDropdown";

function setup() {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  store.dispatch(setReplyLanguage("auto"));
  render(
    <Provider store={store}>
      <LanguageDropdown size="sm" placement="bottom" />
    </Provider>,
  );
  return store;
}

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: /Reply language: Auto · Interface language: English/ }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("LanguageDropdown", () => {
  it("is a plain icon button that names both languages for screen readers and on hover", () => {
    setup();
    const button = screen.getByRole("button", { name: /Reply language: Auto · Interface language: English/ });
    expect(button.textContent).toBe(""); // no flag, name or badge: just the icon
    expect(button.getAttribute("title")).toBe("Reply language: Auto · Interface language: English");
    expect(button.querySelector("svg")).toBeTruthy();
  });

  it("shows the AI reply language and the interface language as two separate choices", () => {
    setup();
    openMenu();
    const reply = screen.getByRole("radiogroup", { name: "Reply language" });
    const ui = screen.getByRole("radiogroup", { name: "Interface language" });
    expect(within(reply).getAllByRole("radio").map((r) => r.textContent)).toEqual([
      expect.stringContaining("Auto"),
      expect.stringContaining("ភាសាខ្មែរ"),
      expect.stringContaining("English"),
      expect.stringContaining("Français"),
      expect.stringContaining("中文"),
    ]);
    expect(within(ui).getAllByRole("radio")).toHaveLength(4);
    expect(within(reply).getByRole("radio", { checked: true }).textContent).toContain("Auto");
    expect(within(ui).getByRole("radio", { checked: true }).textContent).toContain("English");
  });

  it("changes only the reply language from the first section", () => {
    const store = setup();
    openMenu();
    const reply = screen.getByRole("radiogroup", { name: "Reply language" });
    fireEvent.click(within(reply).getByRole("radio", { name: /ភាសាខ្មែរ/ }));
    expect(store.getState().chat.replyLanguage).toBe("km");
    expect(store.getState().chat.responseLanguage).toBe("en"); // the interface stays in English
    // The menu stays open so the other language can be set too.
    expect(screen.getByRole("radiogroup", { name: "Interface language" })).toBeTruthy();
  });

  it("changes only the interface language from the second section", () => {
    const store = setup();
    openMenu();
    const ui = screen.getByRole("radiogroup", { name: "Interface language" });
    fireEvent.click(within(ui).getByRole("radio", { name: /Français/ }));
    expect(store.getState().chat.responseLanguage).toBe("fr");
    expect(store.getState().chat.replyLanguage).toBe("auto"); // the AI still answers in your message's language
    // The menu now speaks French.
    expect(screen.getByRole("radiogroup", { name: "Langue de l'interface" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Langue des réponses" })).toBeTruthy();
  });

  it("keeps the open menu on screen on a narrow phone", () => {
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    // Right-aligned under the button, the 304px menu would start 50px off the left edge of a 390px screen.
    rect.mockImplementation(function (this: HTMLElement) {
      return this.getAttribute("role") === "dialog"
        ? ({ left: -50, right: 254, top: 50, bottom: 376, width: 304, height: 326, x: -50, y: 50 } as DOMRect)
        : ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 } as DOMRect);
    });
    try {
      setup();
      openMenu();
      expect(screen.getByRole("dialog").style.translate).toBe("62px"); // 12px from the edge
    } finally {
      rect.mockRestore();
    }
  });

  it("leaves a menu that fits where it is", () => {
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      { left: 400, right: 704, top: 50, bottom: 376, width: 304, height: 326, x: 400, y: 50 } as DOMRect,
    );
    try {
      setup();
      openMenu();
      expect(screen.getByRole("dialog").style.translate).toBe("");
    } finally {
      rect.mockRestore();
    }
  });

  it("closes with Escape", () => {
    setup();
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("radiogroup", { name: "Reply language" })).toBeNull();
  });
});
