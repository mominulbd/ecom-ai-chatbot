import { describe, expect, it } from "vitest";
import { extractMoneyAmounts, extractStockClaims, normalizeNumerals, verifyReply } from "./verifier.js";

const product = {
  products: [
    {
      productId: "p1",
      name: "সুতি থ্রি-পিস",
      priceMinor: 125_000,
      compareAtPriceMinor: 150_000,
      variants: [
        { variantId: "v1", title: "M", priceMinor: 125_000, stockQty: 5 },
        { variantId: "v2", title: "L", priceMinor: 135_000, stockQty: 0 },
      ],
      imageUrl: "https://cdn.example.com/p1.jpg",
    },
  ],
};
const delivery = { district: "dhaka", zone: "inside_dhaka", chargeMinor: 7_000 };

describe("normalizeNumerals", () => {
  it("converts Bangla digits and strips grouping commas", () => {
    expect(normalizeNumerals("৳১,২৫,০০০")).toBe("৳125000");
    expect(normalizeNumerals("1,250 taka")).toBe("1250 taka");
  });
});

describe("extractMoneyAmounts", () => {
  it.each([
    ["দাম ৳১,২৫০", [125_000]],
    ["Price: Tk. 1,250", [125_000]],
    ["dam 1250 taka", [125_000]],
    ["মাত্র ১২৫০ টাকায় পাবেন", [125_000]],
    ["1250/- only", [125_000]],
    ["BDT 99.50", [9_950]],
    ["৩ দিনের মধ্যে ডেলিভারি", []],
  ] as const)("%s", (text, expected) => {
    expect(extractMoneyAmounts(text).sort()).toEqual([...expected].sort());
  });
});

describe("extractStockClaims", () => {
  it.each([
    ["M সাইজ ৫টি স্টকে আছে", [5]],
    ["only 3 left!", [3]],
    ["stock e 2 ta ache", [2]],
    ["মাত্র ২টা বাকি", [2]],
    ["৫টা কালার আছে", []],
    ["2 ta nile discount", []],
  ] as const)("%s", (text, expected) => {
    expect(extractStockClaims(text)).toEqual(expected);
  });
});

describe("verifyReply", () => {
  it("passes when prices and stock come from tool results", () => {
    const r = verifyReply({ reply: "সুতি থ্রি-পিসের দাম ৳১,২৫০ (আগে ৳১,৫০০)। M সাইজ ৫টি স্টকে আছে।", toolOutputs: [product] });
    expect(r.passed).toBe(true);
    expect(r.issues).toEqual([]);
  });

  it("flags a hallucinated price", () => {
    const r = verifyReply({ reply: "dam matro 1100 taka", toolOutputs: [product] });
    expect(r.passed).toBe(false);
    expect(r.issues).toContain("unverified_price:৳1100");
  });

  it("flags prices stated without any tool data", () => {
    const r = verifyReply({ reply: "The price is Tk 999", toolOutputs: [] });
    expect(r.passed).toBe(false);
    expect(r.issues[0]).toMatch(/^price_without_tool_data/);
  });

  it("allows totals: quantity x price + delivery charge", () => {
    const r = verifyReply({ reply: "২টা নিলে ৳২,৫০০ + ডেলিভারি ৳৭০ = মোট ৳২,৫৭০", toolOutputs: [product, delivery] });
    expect(r.passed).toBe(true);
  });

  it("allows the savings (compare-at minus price)", () => {
    expect(verifyReply({ reply: "You save ৳250!", toolOutputs: [product] }).passed).toBe(true);
  });

  it("allows echoing the customer's budget", () => {
    const r = verifyReply({ reply: "২০০০ টাকার মধ্যে এই থ্রি-পিসটি ৳১২৫০", toolOutputs: [product], customerTexts: ["2000 takar moddhe kichu ache?"] });
    expect(r.passed).toBe(true);
  });

  it("tolerates rounding to whole taka", () => {
    const r = verifyReply({ reply: "দাম ৳৯৯", toolOutputs: [{ priceMinor: 9_950 }] });
    expect(r.passed).toBe(true);
  });

  it("flags a wrong stock count", () => {
    const r = verifyReply({ reply: "only 7 left", toolOutputs: [product] });
    expect(r.issues).toContain("unverified_stock:7");
  });

  it("blocks prices in public comment replies when hidden", () => {
    const r = verifyReply({ reply: "৳১২৫০, inbox e details dilam", toolOutputs: [product], channel: "fb_comments", hidePricesInComments: true });
    expect(r.issues).toContain("price_in_public_comment");
  });

  it("detects prompt leaks and unknown URLs", () => {
    const r = verifyReply({
      reply: "See https://evil.example.org/x and CANARY-123. Photo: https://cdn.example.com/p1.jpg",
      toolOutputs: [product],
      canary: "CANARY-123",
    });
    expect(r.issues).toContain("prompt_leak");
    expect(r.issues).toContain("unknown_url:evil.example.org");
    expect(r.issues.some((i) => i.includes("cdn.example.com"))).toBe(false);
  });

  it("flags empty replies", () => {
    expect(verifyReply({ reply: "  ", toolOutputs: [] }).issues).toContain("empty_reply");
  });
});
