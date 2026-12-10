import { describe, expect, it } from "vitest";
import { chunkPages, chunkText, estimateTokens, qaChunkContent } from "./chunk.js";
import { orderQuickReplies, parseOrderPostback } from "./orders.js";
import { inPostScope, matchesKeywords, pickVariation, renderTemplate } from "./playbook-rules.js";
import { previewText } from "./serialize.js";
import { waIdToBdPhone } from "../processors/inbound.js";
import { jobIds } from "../lib/queues.js";

describe("chunkText", () => {
  it("keeps short text in one chunk", () => {
    const chunks = chunkText("ডেলিভারি চার্জ ঢাকার ভিতরে ৬০ টাকা।");
    expect(chunks).toHaveLength(1);
    expect(chunks[0]!.tokenCount).toBeGreaterThan(0);
  });

  it("splits long text at sentence boundaries (incl. the Bangla dari) within the limit", () => {
    const sentence = "আমাদের সব পণ্য ১০০% কটন এবং দেশে তৈরি। ";
    const text = sentence.repeat(80);
    const chunks = chunkText(text, { maxChars: 300, overlapChars: 40 });
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) expect(c.content.length).toBeLessThanOrEqual(300);
    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_, i) => i));
  });

  it("returns nothing for blank input and keeps page numbers", () => {
    expect(chunkText("   \n\n  ")).toEqual([]);
    const pages = chunkPages(["Page one text about returns.", "", "Page three text about delivery."]);
    expect(pages.map((p) => p.metadata.page)).toEqual([1, 3]);
    expect(pages.map((p) => p.index)).toEqual([0, 1]);
  });

  it("estimates Bangla denser than Latin", () => {
    expect(estimateTokens("আমাদের দোকান")).toBeGreaterThan(estimateTokens("our shop!!!!"));
    expect(qaChunkContent(" Q ", " A ")).toContain("Q: Q");
  });
});

describe("playbook rules", () => {
  it("matches keywords case-insensitively and tolerates Bangla digits", () => {
    expect(matchesKeywords("PRICE koto?", ["price"])).toBe(true);
    expect(matchesKeywords("দাম কত ভাই", ["দাম"])).toBe(true);
    expect(matchesKeywords("size ৪২ ache?", ["42"])).toBe(true);
    expect(matchesKeywords("nice", ["price"])).toBe(false);
    expect(matchesKeywords("anything", [])).toBe(true);
  });

  it("scopes posts and renders templates", () => {
    expect(inPostScope("p1", { type: "all" })).toBe(true);
    expect(inPostScope("p1", { type: "posts", postIds: ["p2"] })).toBe(false);
    expect(renderTemplate("হ্যালো {{name}}, {{ business }}-এ স্বাগতম", { name: "Rahim", business: "ডেমো শপ" })).toBe("হ্যালো Rahim, ডেমো শপ-এ স্বাগতম");
    expect(pickVariation(["a", "b", "c"], () => 0.99)).toBe("c");
    expect(pickVariation([], () => 0)).toBeNull();
  });
});

describe("order postbacks", () => {
  const id = "0193b8a0-0000-7000-8000-000000000001";
  it("round-trips the quick-reply payloads", () => {
    const [confirm, cancel] = orderQuickReplies(id, "bn");
    expect(parseOrderPostback(confirm!.payload)).toEqual({ action: "confirm", orderId: id });
    expect(parseOrderPostback(cancel!.payload)).toEqual({ action: "cancel", orderId: id });
    for (const qr of orderQuickReplies(id, "en")) expect(qr.title.length).toBeLessThanOrEqual(20);
  });

  it("rejects anything else", () => {
    expect(parseOrderPostback("ORDER_CONFIRM:not-a-uuid")).toBeNull();
    expect(parseOrderPostback("PRODUCT:abc:")).toBeNull();
    expect(parseOrderPostback(null)).toBeNull();
  });
});

describe("misc", () => {
  it("normalizes BD WhatsApp ids", () => {
    expect(waIdToBdPhone("8801712345678")).toBe("01712345678");
    expect(waIdToBdPhone("919812345678")).toBeNull();
  });

  it("previews media without text", () => {
    expect(previewText({ type: "media", text: null, attachments: [{ kind: "audio", mediaAssetId: null, url: null, mimeType: null, fileName: null, sizeBytes: null, durationSec: null }] })).toBe("[audio]");
    expect(previewText({ type: "text", text: "  hello   world " })).toBe("hello world");
  });

  it("builds BullMQ-safe job ids (no ':' unless exactly 3 parts)", () => {
    for (const id of [jobIds.outbound("x"), jobIds.media("x"), jobIds.playbook("w", "comment:abc"), jobIds.embedItem("i", "1"), jobIds.embedDocument("d"), jobIds.inbound("e")]) {
      expect(id.includes(":")).toBe(false);
    }
  });
});
