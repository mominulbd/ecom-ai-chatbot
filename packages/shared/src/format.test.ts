import { describe, expect, it } from "vitest";
import { formatBDT, formatNumber, formatTime, parseTakaToMinor, toBanglaDigits, toLatinDigits } from "./format.js";

describe("bn/en formatting", () => {
  it("converts digits both ways", () => {
    expect(toBanglaDigits("01712345678")).toBe("০১৭১২৩৪৫৬৭৮");
    expect(toLatinDigits("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
  });
  it("formats BDT from poisha with lakh grouping", () => {
    expect(formatBDT(125000, "bn")).toBe("৳১,২৫০");
    expect(formatBDT(125000, "en")).toBe("৳1,250");
    expect(formatBDT(12500000, "en")).toBe("৳1,25,000");
    expect(formatBDT(125050, "en")).toBe("৳1,250.50");
    expect(formatNumber(1250000, "bn")).toBe("১২,৫০,০০০");
  });
  it("formats time as ৩:১২ PM in Asia/Dhaka", () => {
    const t = new Date("2026-12-10T09:12:00Z"); // 15:12 Dhaka
    expect(formatTime(t, "bn")).toBe("৩:১২ PM");
    expect(formatTime(t, "en")).toBe("3:12 PM");
  });
  it("parses taka input to poisha", () => {
    expect(parseTakaToMinor("৳১,৪৫০")).toBe(145000);
    expect(parseTakaToMinor("1450 tk")).toBe(145000);
    expect(parseTakaToMinor("abc")).toBeNull();
  });
});
