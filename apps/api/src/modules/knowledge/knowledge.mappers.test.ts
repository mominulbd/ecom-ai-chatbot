import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, normalizeTags } from "./knowledge.mappers.js";
import { safeFileName } from "./knowledge.storage.js";

describe("knowledge cursor", () => {
  it("round-trips a uuid", () => {
    const id = "01936f5e-8f3a-7c2b-9d4e-1a2b3c4d5e6f";
    expect(decodeCursor(encodeCursor(id))).toBe(id);
  });

  it("rejects garbage instead of throwing", () => {
    expect(decodeCursor("not-a-cursor")).toBeNull();
    expect(decodeCursor(Buffer.from("1; drop table x").toString("base64url"))).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});

describe("normalizeTags", () => {
  it("trims, collapses spaces and dedupes case-insensitively (Bangla-safe)", () => {
    expect(normalizeTags([" Delivery ", "delivery", "ডেলিভারি", "ডেলিভারি ", "", "  cash   on delivery "])).toEqual([
      "Delivery",
      "ডেলিভারি",
      "cash on delivery",
    ]);
  });
});

describe("safeFileName", () => {
  it("strips paths and control characters but keeps Bangla", () => {
    expect(safeFileName("../../etc/রিটার্ন পলিসি.pdf")).toBe("রিটার্ন পলিসি.pdf");
    expect(safeFileName("a\u0000b<c>.pdf")).toBe("ab_c_.pdf");
    expect(safeFileName("")).toBe("document.pdf");
  });
});
