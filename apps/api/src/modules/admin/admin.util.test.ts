import { describe, expect, it } from "vitest";
import { addDays, channelHealthOf, dateRange, decodeKeysetCursor, decodeOffsetCursor, encodeKeysetCursor, encodeOffsetCursor, likePattern, microsToUsd, usdToBdtMinor } from "./admin.util.js";
import { evaluateFlag, rolloutBucket } from "./flag-eval.js";
import { explainMetaError } from "./meta-errors.js";
import { youtubeIdFromUrl, normalizeVideoUrl } from "./video-url.js";

describe("cursors", () => {
  it("round-trips offset cursors", () => {
    expect(decodeOffsetCursor(encodeOffsetCursor(75))).toBe(75);
    expect(decodeOffsetCursor(undefined)).toBe(0);
    expect(() => decodeOffsetCursor("garbage")).toThrow();
  });
  it("round-trips keyset cursors", () => {
    const at = new Date("2026-12-01T10:00:00.000Z");
    const id = "01939a4e-7c1a-7b2c-8d3e-0f1a2b3c4d5e";
    expect(decodeKeysetCursor(encodeKeysetCursor(at, id))).toEqual({ at, id });
    expect(decodeKeysetCursor(undefined)).toBeNull();
    expect(() => decodeKeysetCursor(encodeOffsetCursor(3))).toThrow();
  });
});

describe("money + dates", () => {
  it("converts micro-USD and BDT poisha without float drift", () => {
    expect(microsToUsd("1234567")).toBe(1.234567);
    expect(usdToBdtMinor(1.5, 122)).toBe(18300);
  });
  it("builds inclusive date ranges", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dateRange("2026-02-27", "2026-03-01")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
  });
  it("escapes LIKE wildcards", () => {
    expect(likePattern("50%_off")).toBe("%50\\%\\_off%");
  });
});

describe("channel health", () => {
  it("synthesizes health from status when no snapshot exists", () => {
    const h = channelHealthOf({ status: "needs_reauth", health: null, lastEventAt: null, lastError: "expired", lastErrorAt: null });
    expect(h.level).toBe("broken");
    expect(h.lastError).toBe("expired");
  });
});

describe("feature flag evaluation", () => {
  const ws = "01939a4e-7c1a-7b2c-8d3e-0f1a2b3c4d5e";
  it("kill switch off beats overrides", () => {
    expect(evaluateFlag({ key: "ai.replies.enabled", enabled: false, rolloutPercent: 100, isKillSwitch: true }, ws, true)).toBe(false);
  });
  it("override wins over global", () => {
    expect(evaluateFlag({ key: "x.y", enabled: false, rolloutPercent: 100, isKillSwitch: false }, ws, true)).toBe(true);
    expect(evaluateFlag({ key: "x.y", enabled: true, rolloutPercent: 100, isKillSwitch: false }, ws, false)).toBe(false);
  });
  it("rollout is deterministic and monotonic", () => {
    const b = rolloutBucket("x.y", ws);
    expect(b).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThan(100);
    expect(evaluateFlag({ key: "x.y", enabled: true, rolloutPercent: b + 1, isKillSwitch: false }, ws, null)).toBe(true);
    expect(evaluateFlag({ key: "x.y", enabled: true, rolloutPercent: b, isKillSwitch: false }, ws, null)).toBe(false);
  });
});

describe("meta error explanations", () => {
  it("matches code/subcode before code", () => {
    expect(explainMetaError("messenger", "10/2018300")).toMatch(/Business Agent/);
    expect(explainMetaError("whatsapp", "131049")).toMatch(/marketing/);
    expect(explainMetaError("instagram", "190")).toMatch(/token/);
    expect(explainMetaError("messenger", null)).toBeNull();
    expect(explainMetaError("messenger", "999999")).toBeNull();
  });
});

describe("video urls", () => {
  it("normalizes YouTube links to privacy-enhanced embeds", () => {
    expect(youtubeIdFromUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3")).toBe("dQw4w9WgXcQ");
    expect(normalizeVideoUrl("youtube", "dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(normalizeVideoUrl("url", "https://cdn.example.com/a.mp4")).toBe("https://cdn.example.com/a.mp4");
  });
});
