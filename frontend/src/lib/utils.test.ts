import { describe, expect, it } from "vitest";
import { formatConversationDate } from "./utils";

describe("formatConversationDate", () => {
  const now = new Date(2026, 10, 27, 18, 30);

  it("shows the time for today's conversations", () => {
    expect(formatConversationDate(new Date(2026, 10, 27, 9, 5).toISOString(), "en", now)).toMatch(/09:05/);
  });

  it("shows the date for earlier days, and the year only when it differs", () => {
    const earlier = formatConversationDate(new Date(2026, 10, 3).toISOString(), "en", now);
    expect(earlier).toMatch(/Nov/);
    expect(earlier).not.toMatch(/2026/);
    expect(formatConversationDate(new Date(2025, 0, 15).toISOString(), "en", now)).toMatch(/2025/);
  });

  it("handles Khmer and bad input", () => {
    expect(formatConversationDate(new Date(2026, 10, 3).toISOString(), "km", now)).not.toBe("");
    expect(formatConversationDate("not a date", "en", now)).toBe("");
  });
});
