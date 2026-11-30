import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NO_BACKGROUND_ID } from "../../data/backgrounds";
import { makeStore } from "../../store";
import { setAuthCredentials, type UserProfile } from "../../features/auth/authSlice";
import { setResponseLanguage } from "../../features/chat/chatSlice";
import KhmerSanctuaryBackdrop from "../KhmerSanctuaryBackdrop";
import SettingsPage from "../SettingsPage";
import Topbar from "../Topbar";
import ChatInput from "../ChatInput";

const guest: UserProfile = { id: "guest-1", email: "guest-1@guest.sastra.ai", name: "Guest", role: "guest", createdAt: 0 };
const noop = () => {};

function setup(user: UserProfile = guest) {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  store.dispatch(setAuthCredentials({ user, token: "tok" }));
  return store;
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("reply language", () => {
  it("defaults to Auto, independent of the interface language", () => {
    const store = setup();
    expect(store.getState().chat.replyLanguage).toBe("auto");
    render(
      <Provider store={store}>
        <SettingsPage />
      </Provider>,
    );
    // Opens on General, which says what it's for.
    expect(screen.getByText("Language and read-aloud voice")).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Auto/ }).getAttribute("aria-checked")).toBe("true");

    const replyGroup = screen.getByRole("radiogroup", { name: "Reply language" });
    fireEvent.click(replyGroup.querySelector('[role="radio"]:nth-child(2)')!); // ភាសាខ្មែរ
    expect(store.getState().chat.replyLanguage).toBe("km");
    expect(store.getState().chat.responseLanguage).toBe("en"); // interface unchanged
    expect(localStorage.getItem("sastra_reply_language")).toBe('"km"');
  });
});

describe("SettingsPage", () => {
  it("describes each tab in the header and gives it its own address", () => {
    render(
      <Provider store={setup()}>
        <SettingsPage />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Privacy/ }));
    expect(screen.getByText("What's stored and how to delete it")).toBeTruthy();
    // Settings is a page: each tab has its own address, so Back and links work.
    expect(window.location.hash).toBe("#/settings/privacy");
    expect(screen.getByRole("tab", { name: /Privacy/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/administrators of this Sastra AI installation can see them/)).toBeTruthy();
  });

  it("asks guests to create an account instead of showing a profile they can't save", () => {
    const store = setup();
    render(
      <Provider store={store}>
        <SettingsPage tab="account" />
      </Provider>,
    );
    expect(screen.queryByText(/Save Profile/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(store.getState().auth.authModalOpen).toBe(true);
    expect(store.getState().auth.authMode).toBe("signup");
  });

  it("confirms before deleting all conversations", () => {
    const store = setup();
    store.dispatch({ type: "conversations/saveConversation", payload: { messages: [{ role: "user", content: "hi", timestamp: "" }], sessionId: "s1" } });
    render(
      <Provider store={store}>
        <SettingsPage tab="privacy" />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Delete all conversations/ }));
    expect(store.getState().conversations.list).toHaveLength(1); // nothing deleted yet
    fireEvent.click(screen.getByRole("button", { name: "Delete all" }));
    expect(store.getState().conversations.list).toHaveLength(0);
  });
});

describe("ChatInput", () => {
  it("is tall enough for one line of 16px text, so no scrollbar shows", () => {
    render(
      <Provider store={setup()}>
        <ChatInput onSend={noop} onStop={noop} disabled={false} isStreaming={false} onOpenDocuments={noop} />
      </Provider>,
    );
    const box = screen.getByRole("textbox");
    expect(box.style.minHeight).toBe("32px");
    expect(box.style.overflowY).toBe("hidden");
  });
});

describe("Appearance background and wallpaper", () => {
  it("switches between White and Black backgrounds in Settings and Topbar", () => {
    const store = setup();
    render(
      <Provider store={store}>
        <Topbar onToggleMobileSidebar={noop} onToggleCollapse={noop} sidebarCollapsed={false} onOpenDocs={noop} onOpenPins={noop} />
        <SettingsPage tab="appearance" />
      </Provider>,
    );

    const group = screen.getByRole("radiogroup", { name: "Background" });
    const whiteBtn = within(group).getByRole("radio", { name: /White/i });
    const blackBtn = within(group).getByRole("radio", { name: /Black/i });

    expect(store.getState().theme.current).toBe("dark");
    expect(blackBtn.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(whiteBtn);
    expect(store.getState().theme.current).toBe("light");
    expect(whiteBtn.getAttribute("aria-checked")).toBe("true");
    expect(blackBtn.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Switch to black background" }));
    expect(store.getState().theme.current).toBe("dark");
    expect(blackBtn.getAttribute("aria-checked")).toBe("true");
  });

  it("supports choosing No Wallpaper, disabling brightness and removing the backdrop image", () => {
    const store = setup();
    const { container } = render(
      <Provider store={store}>
        <KhmerSanctuaryBackdrop />
        <SettingsPage tab="appearance" />
      </Provider>,
    );

    expect(container.querySelector('[style*="background-image"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /No Wallpaper/i }));
    expect(store.getState().theme.backgroundId).toBe(NO_BACKGROUND_ID);
    expect(container.querySelector('[style*="background-image"]')).toBeNull();

    const brightnessGroup = screen.getByRole("radiogroup", { name: "Wallpaper brightness" });
    const brightnessOptions = within(brightnessGroup).getAllByRole("radio");
    expect(brightnessOptions.every((el) => (el as HTMLButtonElement).disabled)).toBe(true);
  });
});
