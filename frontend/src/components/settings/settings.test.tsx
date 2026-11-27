import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeStore } from "../../store";
import { setAuthCredentials, type UserProfile } from "../../features/auth/authSlice";
import { setResponseLanguage } from "../../features/chat/chatSlice";
import SettingsModal from "../SettingsModal";
import Sidebar from "../Sidebar";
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
        <SettingsModal open onClose={noop} />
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

describe("SettingsModal", () => {
  it("describes each tab in the header", () => {
    render(
      <Provider store={setup()}>
        <SettingsModal open onClose={noop} />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Privacy/ }));
    expect(screen.getByText("What's stored and how to delete it")).toBeTruthy();
    expect(screen.getByText(/administrators of this Sastra AI installation can see them/)).toBeTruthy();
  });

  it("asks guests to create an account instead of showing a profile they can't save", () => {
    const store = setup();
    render(
      <Provider store={store}>
        <SettingsModal open onClose={noop} initialTab="account" />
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
        <SettingsModal open onClose={noop} initialTab="privacy" />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Delete all conversations/ }));
    expect(store.getState().conversations.list).toHaveLength(1); // nothing deleted yet
    fireEvent.click(screen.getByRole("button", { name: "Delete all" }));
    expect(store.getState().conversations.list).toHaveLength(0);
  });
});

describe("Directory", () => {
  it("opens from the sidebar", () => {
    const store = setup();
    render(
      <Provider store={store}>
        <Sidebar open collapsed={false} onClose={noop} onToggleCollapse={noop} onOpenDocs={noop} onOpenPins={noop} />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Directory" }));
    expect(store.getState().directory.open).toBe(true);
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
