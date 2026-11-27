import { afterEach, describe, expect, it } from "vitest";
import reducer, { logout, setAuthCredentials, type UserProfile } from "./authSlice";

const user: UserProfile = {
  id: "usr-1",
  email: "sokha@example.com",
  name: "Sokha",
  role: "member",
  createdAt: 0,
};

describe("authSlice", () => {
  afterEach(() => localStorage.clear());

  it("signs in and persists the session for page reloads", () => {
    const state = reducer(undefined, setAuthCredentials({ user, token: "tok123" }));
    expect(state.isAuthenticated).toBe(true);
    expect(state.isGuest).toBe(false);
    expect(localStorage.getItem("sastra_auth_token")).toBe("tok123");
    expect(JSON.parse(localStorage.getItem("sastra_auth_user")!)).toMatchObject({ id: "usr-1" });
  });

  it("marks guest sessions", () => {
    const state = reducer(undefined, setAuthCredentials({ user: { ...user, role: "guest" }, token: "g" }));
    expect(state.isGuest).toBe(true);
  });

  it("logout clears the stored token so no further requests are authenticated", () => {
    const signedIn = reducer(undefined, setAuthCredentials({ user, token: "tok123" }));
    const state = reducer(signedIn, logout());
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(state.authModalOpen).toBe(true);
    expect(localStorage.getItem("sastra_auth_token")).toBeNull();
    expect(localStorage.getItem("sastra_auth_user")).toBeNull();
  });
});
