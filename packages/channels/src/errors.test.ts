import { describe, expect, it } from "vitest";
import { classifyMetaError, metaErrorFromResponse } from "./errors.js";
import { splitText, utf8Length } from "./format.js";

describe("classifyMetaError", () => {
  it("maps common Meta errors", () => {
    expect(classifyMetaError(400, { code: 190, error_subcode: 463 })).toBe("token_invalid");
    expect(classifyMetaError(400, { code: 10, error_subcode: 2018278 })).toBe("window_closed");
    expect(classifyMetaError(400, { code: 131047 })).toBe("window_closed");
    expect(classifyMetaError(400, { code: 613 })).toBe("rate_limited");
    expect(classifyMetaError(400, { code: 130429 })).toBe("rate_limited");
    expect(classifyMetaError(400, { code: 10, error_subcode: 2018300 })).toBe("thread_owned");
    expect(classifyMetaError(400, { code: 100, error_subcode: 2018001 })).toBe("recipient");
    expect(classifyMetaError(400, { code: 200 })).toBe("permission");
    expect(classifyMetaError(500, { code: 2, is_transient: true })).toBe("temporary");
    expect(classifyMetaError(400, { code: 100 })).toBe("invalid_request");
  });

  it("maps to AppError codes", () => {
    expect(metaErrorFromResponse(400, { error: { code: 190, message: "expired" } }).toAppError().code).toBe("CHANNEL_NEEDS_REAUTH");
    expect(metaErrorFromResponse(400, { error: { code: 10, error_subcode: 2018278 } }).toAppError().code).toBe("CHANNEL_WINDOW_CLOSED");
    const rl = metaErrorFromResponse(400, { error: { code: 4 } });
    expect(rl.retryable).toBe(true);
    expect(rl.retryAfterMs).toBeGreaterThan(0);
  });
});

describe("splitText", () => {
  it("splits on sentence boundaries within limits", () => {
    const sentence = "আমাদের এই পণ্যটি খুবই জনপ্রিয়। ";
    const text = sentence.repeat(60);
    const chunks = splitText(text, { maxBytes: 1000 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(utf8Length(c)).toBeLessThanOrEqual(1000);
      expect(c.endsWith("।")).toBe(true);
    }
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(text.trim().replace(/\s+/g, " "));
  });

  it("returns single chunk when it fits", () => {
    expect(splitText("hello", { maxChars: 2000 })).toEqual(["hello"]);
    expect(splitText("   ", { maxChars: 2000 })).toEqual([]);
  });
});
