import { describe, expect, it } from "vitest";
import { conversationGroup, formatConversationDate } from "./utils";

describe("conversationGroup", () => {
  const now = new Date(2026, 10, 29, 8, 0); // 29 Nov 2026, 08:00 local

  it("buckets by calendar day, not 24-hour spans", () => {
    expect(conversationGroup(new Date(2026, 10, 29, 0, 5).toISOString(), now)).toBe("today");
    expect(conversationGroup(new Date(2026, 10, 28, 23, 0).toISOString(), now)).toBe("yesterday");
    expect(conversationGroup(new Date(2026, 10, 27, 12, 0).toISOString(), now)).toBe("week");
    expect(conversationGroup(new Date(2026, 10, 22, 12, 0).toISOString(), now)).toBe("month");
    expect(conversationGroup(new Date(2026, 9, 31, 12, 0).toISOString(), now)).toBe("month");
  });

  it("groups older conversations by month, and survives bad input", () => {
    expect(conversationGroup(new Date(2026, 8, 3).toISOString(), now)).toBe("2026-09");
    expect(conversationGroup("not a date", now)).toBe("older");
  });
});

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
