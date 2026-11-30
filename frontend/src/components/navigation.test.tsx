import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../store";
import { setAuthCredentials, type UserProfile } from "../features/auth/authSlice";
import { renameConversation, saveConversation } from "../features/conversations/conversationsSlice";
import { setResponseLanguage } from "../features/chat/chatSlice";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import WelcomeScreen from "./WelcomeScreen";
import NewsPanel from "../features/news/NewsPanel";
import { setPanelOpen } from "../features/agent/agentSlice";
import { togglePin } from "../features/pin/pinSlice";
import { SidebarControlContext } from "../lib/sidebarControl";

const member: UserProfile = { id: "usr-1", email: "dara@example.com", name: "Dara Sok", role: "member", createdAt: 0 };

function setup(user: UserProfile = member) {
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  store.dispatch(setAuthCredentials({ user, token: "tok" }));
  return store;
}

const noop = () => {};

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("WelcomeScreen", () => {
  it("offers each topic as a real button that sends its prompt", () => {
    const store = setup();
    const onPick = vi.fn();
    render(
      <Provider store={store}>
        <WelcomeScreen onPick={onPick} />
      </Provider>,
    );
    const chatCard = screen.getByRole("button", { name: /Chat with AI.*AI Assistant/ });
    fireEvent.click(chatCard);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick.mock.calls[0][0]).toEqual(expect.any(String));
    // Five topic cards plus six quick prompts, all reachable by keyboard.
    expect(screen.getAllByRole("button")).toHaveLength(11);
    expect(screen.getByText(/Hello Dara/)).toBeTruthy();
  });

  it("hides decorative images from screen readers", () => {
    const store = setup();
    const { container } = render(
      <Provider store={store}>
        <WelcomeScreen onPick={noop} />
      </Provider>,
    );
    const imgs = [...container.querySelectorAll("img")];
    expect(imgs.length).toBeGreaterThan(0);
    expect(imgs.every((img) => img.getAttribute("alt") === "")).toBe(true);
  });
});

describe("Sidebar", () => {
  const renderSidebar = (store: ReturnType<typeof makeStore>) =>
    render(
      <Provider store={store}>
        <Sidebar open collapsed={false} onClose={noop} onToggleCollapse={noop} onOpenDocs={noop} />
      </Provider>,
    );

  it("invites the first conversation when there are none", () => {
    renderSidebar(setup());
    expect(screen.getByText("Your conversations will appear here.")).toBeTruthy();
  });

  it("keeps pinned messages out of the main navigation (they're in the chat's top bar)", () => {
    const store = setup();
    store.dispatch(togglePin({ role: "assistant", content: "Pinned answer", timestamp: "2026-11-29T10:00:00Z" }));
    renderSidebar(store);
    expect(screen.queryByRole("button", { name: /Bookmarks|Pinned/ })).toBeNull();
  });

  it("lists recent conversations, newest activity first, each deletable by name", () => {
    const store = setup();
    const msg = (content: string) => [
      { role: "user" as const, content, timestamp: new Date().toISOString() },
      { role: "assistant" as const, content: "answer", timestamp: new Date().toISOString() },
    ];
    store.dispatch(saveConversation({ messages: msg("About Angkor"), sessionId: "s1" }));
    store.dispatch(saveConversation({ messages: msg("Khmer grammar"), sessionId: "s2" }));
    store.dispatch(saveConversation({ messages: msg("About Angkor again"), sessionId: "s1" })); // s1 active again

    renderSidebar(store);
    const list = screen.getByRole("list");
    const titles = within(list).getAllByTestId("conversation-entry").map((b) => b.textContent);
    expect(titles[0]).toContain("About Angkor again");
    expect(titles[1]).toContain("Khmer grammar");

    // Today's conversations sit under a "Today" heading, not a raw date.
    expect(within(list).getByText("Today")).toBeTruthy();

    // Deleting asks first: Cancel keeps the conversation, Delete removes it.
    fireEvent.click(screen.getByRole("button", { name: /Delete conversation: Khmer grammar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(store.getState().conversations.list).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Delete conversation: Khmer grammar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(store.getState().conversations.list.map((c) => c.sessionId)).toEqual(["s1"]);
  });

  it("searches and renames conversations without losing the title on save", () => {
    const store = setup();
    const messages = [
      { role: "user" as const, content: "Khmer document", timestamp: new Date().toISOString() },
      { role: "assistant" as const, content: "Response", timestamp: new Date().toISOString() },
    ];
    store.dispatch(saveConversation({ messages, sessionId: "search-1" }));
    store.dispatch(renameConversation({ id: "search-1", title: "My research" }));
    store.dispatch(saveConversation({ messages, sessionId: "search-1" }));
    renderSidebar(store);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search conversations" }), { target: { value: "research" } });
    expect(screen.getByTestId("conversation-entry").textContent).toContain("My research");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search conversations" }), { target: { value: "missing" } });
    expect(screen.getByText("No conversations match your search.")).toBeTruthy();
    expect(screen.queryByTestId("conversation-entry")).toBeNull();
  });
});

describe("Topbar", () => {
  const renderTopbar = (store: ReturnType<typeof makeStore>) =>
    render(
      <Provider store={store}>
        <Topbar onToggleMobileSidebar={noop} onToggleCollapse={noop} sidebarCollapsed={false} onOpenDocs={noop} onOpenPins={noop} />
      </Provider>,
    );

  it("always has a menu button, so phones can reach the sidebar", () => {
    renderTopbar(setup());
    const menu = screen.getByRole("button", { name: "Expand sidebar" });
    expect(menu.className).not.toMatch(/(^|\s)(opacity-0|pointer-events-none)(\s|$)/);
  });

  it("shows the admin console link only to admins", () => {
    renderTopbar(setup());
    fireEvent.click(screen.getByRole("button", { name: "User Account" }));
    expect(screen.queryByRole("link", { name: /Admin Console/ })).toBeNull();
    cleanup();
    renderTopbar(setup({ ...member, role: "admin" }));
    fireEvent.click(screen.getByRole("button", { name: "User Account" }));
    expect(screen.getByRole("link", { name: /Admin Console/ })).toBeTruthy();
  });

  it("offers guests an account instead of a profile they can't edit", () => {
    const store = setup({ ...member, id: "guest-1", name: "Guest", role: "guest" });
    renderTopbar(store);
    fireEvent.click(screen.getByRole("button", { name: "User Account" }));
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(store.getState().auth.authModalOpen).toBe(true);
    expect(store.getState().auth.authMode).toBe("signup");
  });

  it("shows pinned messages only once something is pinned", () => {
    const store = setup();
    const openPins = vi.fn();
    const { rerender } = render(
      <Provider store={store}>
        <Topbar onToggleMobileSidebar={noop} onToggleCollapse={noop} sidebarCollapsed={false} onOpenDocs={noop} onOpenPins={openPins} />
      </Provider>,
    );
    expect(screen.queryByRole("button", { name: /Pinned messages/ })).toBeNull();
    store.dispatch(togglePin({ role: "assistant", content: "Pinned answer", timestamp: "2026-11-29T10:00:00Z" }));
    store.dispatch(togglePin({ role: "user", content: "Pinned question", timestamp: "2026-11-29T10:01:00Z" }));
    rerender(
      <Provider store={store}>
        <Topbar onToggleMobileSidebar={noop} onToggleCollapse={noop} sidebarCollapsed={false} onOpenDocs={noop} onOpenPins={openPins} />
      </Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Pinned messages (2)" }));
    expect(openPins).toHaveBeenCalledOnce();
  });

  it("has no notification bell (there are no notifications)", () => {
    renderTopbar(setup());
    expect(screen.queryByRole("button", { name: /notification/i })).toBeNull();
  });
});

describe("NewsPanel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps a sidebar toggle in its header, because it covers the Topbar", async () => {
    vi.stubGlobal("fetch", async () =>
      new Response(JSON.stringify({ fetched_at: new Date().toISOString(), stories: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const store = setup();
    store.dispatch(setPanelOpen(true));
    const toggle = vi.fn();
    render(
      <Provider store={store}>
        <SidebarControlContext.Provider value={{ collapsed: true, toggle }}>
          <NewsPanel sidebarCollapsed />
        </SidebarControlContext.Provider>
      </Provider>,
    );
    await screen.findByText("No stories match your filters.");
    const button = screen.getByRole("button", { name: "Expand sidebar" });
    expect(button.className).not.toMatch(/md:hidden/); // visible on desktop while collapsed
    fireEvent.click(button);
    expect(toggle).toHaveBeenCalledTimes(1);
  });
});
