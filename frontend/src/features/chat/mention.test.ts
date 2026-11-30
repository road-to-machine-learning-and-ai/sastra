import { describe, expect, it } from "vitest";
import { findMention } from "./mention";

describe("findMention", () => {
  const at = (text: string) => findMention(text, text.length);

  it("finds the @ being typed and what follows it", () => {
    expect(at("@")).toEqual({ start: 0, query: "" });
    expect(at("Explain @ielts")).toEqual({ start: 8, query: "ielts" });
    expect(at("សួរអំពី@")).toEqual({ start: 7, query: "" }); // straight after Khmer text
    expect(at("(@news")).toEqual({ start: 1, query: "news" });
  });

  it("ignores e-mail addresses and finished mentions", () => {
    expect(at("mail me at sok@example.com")).toBeNull();
    expect(at("@ielts and then")).toBeNull(); // a space ends it
    expect(at("no at sign")).toBeNull();
  });

  it("looks only before the caret", () => {
    expect(findMention("Explain @ielts please", 14)).toEqual({ start: 8, query: "ielts" });
    expect(findMention("Explain @ielts please", 5)).toBeNull();
  });
});
