import { describe, expect, it } from "vitest";
import { evaluateWindow, HOUR_MS, isWindowOpen, windowExpiresAt } from "./window.js";

const now = new Date("2026-12-10T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * HOUR_MS);

describe("evaluateWindow: direct messages", () => {
  it("allows any sender within 24h of the customer's last message", () => {
    for (const senderType of ["ai", "agent", "system"] as const) {
      for (const channel of ["messenger", "instagram", "whatsapp"] as const) {
        const d = evaluateWindow({ channel, kind: "dm", senderType, lastCustomerMessageAt: hoursAgo(23.9), now });
        expect(d).toMatchObject({ allowed: true, tag: null });
      }
    }
  });

  it("denies when the customer never wrote", () => {
    expect(evaluateWindow({ channel: "messenger", kind: "dm", senderType: "agent", lastCustomerMessageAt: null, now })).toMatchObject({
      allowed: false,
      reason: "no_customer_message",
    });
  });

  it("closes exactly at 24h", () => {
    const d = evaluateWindow({ channel: "messenger", kind: "dm", senderType: "ai", lastCustomerMessageAt: hoursAgo(24), now });
    expect(d).toMatchObject({ allowed: false, reason: "window_closed" });
  });

  it("lets a human agent reply on Messenger/Instagram up to 7 days with the HUMAN_AGENT tag", () => {
    for (const channel of ["messenger", "instagram"] as const) {
      const d = evaluateWindow({ channel, kind: "dm", senderType: "agent", lastCustomerMessageAt: hoursAgo(72), now });
      expect(d).toMatchObject({ allowed: true, tag: "HUMAN_AGENT" });
    }
    expect(evaluateWindow({ channel: "messenger", kind: "dm", senderType: "agent", lastCustomerMessageAt: hoursAgo(7 * 24 + 1), now })).toMatchObject({
      allowed: false,
      reason: "window_closed",
    });
  });

  it("never gives AI or automation the human-agent tag", () => {
    for (const senderType of ["ai", "system"] as const) {
      const d = evaluateWindow({ channel: "messenger", kind: "dm", senderType, lastCustomerMessageAt: hoursAgo(30), now });
      expect(d.allowed).toBe(false);
    }
  });

  it("requires a template on WhatsApp after 24h, even for agents", () => {
    const d = evaluateWindow({ channel: "whatsapp", kind: "dm", senderType: "agent", lastCustomerMessageAt: hoursAgo(25), now });
    expect(d).toMatchObject({ allowed: false, reason: "template_required" });
  });

  it("allows approved WhatsApp templates outside (and before) the window, never on Messenger/Instagram", () => {
    for (const last of [hoursAgo(25), hoursAgo(24 * 30), null]) {
      expect(evaluateWindow({ channel: "whatsapp", kind: "dm", senderType: "agent", lastCustomerMessageAt: last, now, template: true })).toMatchObject({
        allowed: true,
        tag: null,
      });
    }
    expect(evaluateWindow({ channel: "messenger", kind: "dm", senderType: "agent", lastCustomerMessageAt: hoursAgo(1), now, template: true })).toMatchObject({
      allowed: false,
      reason: "unsupported_channel",
    });
  });

  it("rejects DMs on the comments channel", () => {
    expect(evaluateWindow({ channel: "fb_comments", kind: "dm", senderType: "ai", lastCustomerMessageAt: hoursAgo(1), now })).toMatchObject({
      allowed: false,
      reason: "unsupported_channel",
    });
  });
});

describe("evaluateWindow: comments", () => {
  it("always allows public replies on comment channels", () => {
    expect(evaluateWindow({ channel: "fb_comments", kind: "comment_public_reply", senderType: "ai", lastCustomerMessageAt: null, now }).allowed).toBe(true);
    expect(evaluateWindow({ channel: "instagram", kind: "comment_public_reply", senderType: "agent", lastCustomerMessageAt: null, now }).allowed).toBe(true);
    expect(evaluateWindow({ channel: "whatsapp", kind: "comment_public_reply", senderType: "agent", lastCustomerMessageAt: null, now }).allowed).toBe(false);
  });

  it("allows one private reply within 7 days of the comment", () => {
    const base = { channel: "fb_comments" as const, kind: "comment_private_reply" as const, senderType: "ai" as const, lastCustomerMessageAt: null, now };
    expect(evaluateWindow({ ...base, commentedAt: hoursAgo(6 * 24) })).toMatchObject({ allowed: true });
    expect(evaluateWindow({ ...base, commentedAt: hoursAgo(7 * 24) })).toMatchObject({ allowed: false, reason: "private_reply_expired" });
    expect(evaluateWindow({ ...base, commentedAt: hoursAgo(1), privateReplyAlreadySent: true })).toMatchObject({
      allowed: false,
      reason: "private_reply_already_sent",
    });
    expect(evaluateWindow({ ...base, commentedAt: null })).toMatchObject({ allowed: false, reason: "private_reply_expired" });
  });
});

describe("window helpers", () => {
  it("computes expiry and open state", () => {
    expect(windowExpiresAt(null)).toBeNull();
    expect(windowExpiresAt(hoursAgo(1))?.toISOString()).toBe(new Date(now.getTime() + 23 * HOUR_MS).toISOString());
    expect(isWindowOpen(hoursAgo(1), now)).toBe(true);
    expect(isWindowOpen(hoursAgo(25), now)).toBe(false);
    expect(isWindowOpen(null, now)).toBe(false);
  });
});
