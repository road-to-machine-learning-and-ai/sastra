import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./authErrors";

describe("authErrorMessage", () => {
  it("says the server can't be reached instead of blaming the email", () => {
    expect(authErrorMessage({ status: "FETCH_ERROR", error: "TypeError: Failed to fetch" }, "en", "Registration failed."))
      .toMatch(/Can't reach the Sastra AI server/);
    expect(authErrorMessage({ status: "FETCH_ERROR" }, "km", "x")).toMatch(/មិនអាចភ្ជាប់/);
  });

  it("shows the server's own explanation", () => {
    expect(authErrorMessage({ status: 400, data: { detail: "An account with this email already exists." } }, "en", "x"))
      .toBe("An account with this email already exists.");
    expect(authErrorMessage({ status: 401, data: { detail: "Invalid email or password." } }, "en", "x"))
      .toBe("Invalid email or password.");
  });

  it("handles validation error lists and unknown errors", () => {
    expect(authErrorMessage({ status: 422, data: { detail: [{ msg: "String should have at least 6 characters" }] } }, "en", "x"))
      .toBe("String should have at least 6 characters");
    expect(authErrorMessage(undefined, "en", "Registration failed.")).toBe("Registration failed.");
  });
});
