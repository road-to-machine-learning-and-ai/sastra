import { act, cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../store";
import { LazyPinnedMessagesDrawer } from "./LazyPanels";

afterEach(cleanup);

describe("lazy panels", () => {
  it("loads a drawer's code only when it is first opened", async () => {
    const onClose = vi.fn();
    const ui = (open: boolean) => (
      <Provider store={store}>
        <LazyPinnedMessagesDrawer open={open} onClose={onClose} />
      </Provider>
    );

    const { container, rerender } = render(ui(false));
    expect(container.innerHTML).toBe("");

    await act(async () => rerender(ui(true)));
    // The drawer's code (with the Markdown renderer) loads on first open: slow when the whole suite runs at once.
    expect(await screen.findByText(/no pinned messages yet|មិនទាន់មាន/i, undefined, { timeout: 15000 })).toBeTruthy();

    // Closing hides it again (the drawer renders nothing when closed).
    await act(async () => rerender(ui(false)));
    expect(screen.queryByText(/no pinned messages yet/i)).toBeNull();
  }, 20000);
});
