import { describe, expect, it } from "vitest";
import { detectLanguage, resolveReplyLanguage } from "./language.js";

describe("detectLanguage", () => {
  it.each([
    ["এটার দাম কত?", "bn"],
    ["আমি একটা order দিতে চাই", "bn"],
    ["ঢাকার ভিতরে ডেলিভারি চার্জ কত টাকা?", "bn"],
    ["eta koto taka?", "banglish"],
    ["vai delivery charge koto?", "banglish"],
    ["apu ei dress ta ki available ache?", "banglish"],
    ["ami 2 ta nibo, kivabe order korbo", "banglish"],
    ["What is the price of this?", "en"],
    ["Hello, is this still available?", "en"],
    ["Can you send me the size chart please", "en"],
  ] as const)("%s -> %s", (text, expected) => {
    expect(detectLanguage(text).language).toBe(expected);
  });

  it("returns null for text without letters", () => {
    expect(detectLanguage("৳১২০০ 👍").language).toBeNull();
    expect(detectLanguage("").language).toBeNull();
  });

  it("flags roughly balanced Bangla + Latin as mixed", () => {
    expect(detectLanguage("vai amar order ta kobe pabo? ঠিকানা মিরপুর").language).toBe("mixed");
  });

  it("ignores URLs and mentions", () => {
    expect(detectLanguage("https://example.com/product/very-long-english-slug দাম কত").language).toBe("bn");
  });
});

describe("resolveReplyLanguage", () => {
  it("mirrors the latest customer message on auto", () => {
    expect(resolveReplyLanguage("auto", ["দাম কত?", "koto din lagbe?"]).register).toBe("banglish");
  });
  it("skips messages without letters", () => {
    expect(resolveReplyLanguage("auto", ["What's the price?", "👍"]).register).toBe("en");
  });
  it("defaults to Bangla", () => {
    expect(resolveReplyLanguage("auto", ["😊"]).register).toBe("bn");
  });
  it("honours a fixed setting but still reports detection", () => {
    const r = resolveReplyLanguage("en", ["দাম কত?"]);
    expect(r.register).toBe("en");
    expect(r.detected).toBe("bn");
  });
});
