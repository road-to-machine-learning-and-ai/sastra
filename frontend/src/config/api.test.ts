import { afterEach, describe, expect, it } from "vitest";
import { authHeaders, AUTH_TOKEN_KEY, resolveApiBase } from "./api";

describe("resolveApiBase", () => {
  it("uses the server the page was loaded from by default", () => {
    // Docker's nginx and Vite's dev proxy both forward /api, so no port guessing.
    expect(resolveApiBase(undefined)).toBe("");
    expect(resolveApiBase("")).toBe("");
  });

  it("ignores a local backend address baked into the build", () => {
    // http://localhost:8001 isn't reachable from the Docker app (port 8001 isn't published).
    expect(resolveApiBase("http://localhost:8001")).toBe("");
    expect(resolveApiBase("http://127.0.0.1:8001")).toBe("");
    expect(resolveApiBase("http://192.168.1.20:8001")).toBe("");
  });

  it("uses an explicit public API URL, without a trailing slash", () => {
    expect(resolveApiBase("https://api.example.com/")).toBe("https://api.example.com");
  });

  it("ignores an unparseable API URL", () => {
    expect(resolveApiBase("not a url")).toBe("");
  });
});

describe("authHeaders", () => {
  afterEach(() => localStorage.clear());

  it("adds a bearer token when signed in and keeps extra headers", () => {
    localStorage.setItem(AUTH_TOKEN_KEY, "tok123");
    expect(authHeaders({ "Content-Type": "application/json" })).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer tok123",
    });
  });

  it("sends no Authorization header when signed out", () => {
    expect(authHeaders()).toEqual({});
  });
});
