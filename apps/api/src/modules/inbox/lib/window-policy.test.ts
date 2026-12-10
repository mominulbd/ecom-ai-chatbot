import { describe, expect, it } from "vitest";
import { AppError } from "@ecom/shared";
import {
  PRIVATE_REPLY_WINDOW_MS,
  STANDARD_WINDOW_MS,
  assertAgentCanSend,
  evaluateAgentSend,
  evaluatePrivateReply,
  messagingWindow,
} from "./window-policy.js";

const NOW = new Date("2026-12-10T12:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const HOUR = 60 * 60 * 1000;

describe("messagingWindow", () => {
  it("is closed with null timestamps when the customer never wrote", () => {
    expect(messagingWindow(null, NOW)).toEqual({ lastCustomerMessageAt: null, expiresAt: null, isOpen: false });
    expect(messagingWindow(undefined, NOW).isOpen).toBe(false);
  });

  it("is open for 24h after the last customer message", () => {
    const w = messagingWindow(ago(23 * HOUR), NOW);
    expect(w.isOpen).toBe(true);
    expect(w.lastCustomerMessageAt).toBe(ago(23 * HOUR).toISOString());
    expect(w.expiresAt).toBe(new Date(NOW.getTime() + HOUR).toISOString());
  });

  it("closes exactly at +24h (boundary is exclusive)", () => {
    expect(messagingWindow(ago(STANDARD_WINDOW_MS - 1), NOW).isOpen).toBe(true);
    expect(messagingWindow(ago(STANDARD_WINDOW_MS), NOW).isOpen).toBe(false);
    expect(messagingWindow(ago(STANDARD_WINDOW_MS + 1), NOW).isOpen).toBe(false);
  });

  it("accepts ISO strings and ignores invalid dates", () => {
    expect(messagingWindow(ago(HOUR).toISOString(), NOW).isOpen).toBe(true);
    expect(messagingWindow("not-a-date", NOW).isOpen).toBe(false);
  });
});

describe("evaluateAgentSend", () => {
  for (const channel of ["messenger", "instagram", "whatsapp"] as const) {
    it(`allows ${channel} inside the window`, () => {
      const d = evaluateAgentSend(channel, ago(2 * HOUR), NOW);
      expect(d.allowed).toBe(true);
    });
  }

  it("rejects Messenger outside the window: wait for the customer (no HUMAN_AGENT tag in L1)", () => {
    const d = evaluateAgentSend("messenger", ago(25 * HOUR), NOW);
    expect(d).toMatchObject({ allowed: false, code: "CHANNEL_WINDOW_CLOSED", reason: "window_expired", requiredAction: "wait_for_customer" });
  });

  it("rejects Instagram outside the window", () => {
    const d = evaluateAgentSend("instagram", ago(3 * 24 * HOUR), NOW);
    expect(d).toMatchObject({ allowed: false, reason: "window_expired", requiredAction: "wait_for_customer" });
  });

  it("requires a template on WhatsApp outside the window", () => {
    const d = evaluateAgentSend("whatsapp", ago(25 * HOUR), NOW);
    expect(d).toMatchObject({ allowed: false, code: "CHANNEL_WINDOW_CLOSED", reason: "window_expired", requiredAction: "whatsapp_template" });
  });

  it("reports no_customer_message when the customer never wrote", () => {
    expect(evaluateAgentSend("messenger", null, NOW)).toMatchObject({ allowed: false, reason: "no_customer_message", requiredAction: "wait_for_customer" });
    expect(evaluateAgentSend("whatsapp", null, NOW)).toMatchObject({ allowed: false, reason: "no_customer_message", requiredAction: "whatsapp_template" });
  });
});

describe("assertAgentCanSend", () => {
  it("returns the window when allowed", () => {
    expect(assertAgentCanSend("messenger", ago(HOUR), NOW).isOpen).toBe(true);
  });

  it("throws CHANNEL_WINDOW_CLOSED (409) with machine-readable details", () => {
    let caught: unknown;
    try {
      assertAgentCanSend("whatsapp", ago(30 * HOUR), NOW);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(AppError);
    const e = caught as AppError;
    expect(e.code).toBe("CHANNEL_WINDOW_CLOSED");
    expect(e.status).toBe(409);
    expect(e.details).toMatchObject({
      channel: "whatsapp",
      reason: "window_expired",
      requiredAction: "whatsapp_template",
      lastCustomerMessageAt: ago(30 * HOUR).toISOString(),
      expiredAt: ago(6 * HOUR).toISOString(),
    });
  });
});

describe("evaluatePrivateReply", () => {
  it("allows one private reply within 7 days", () => {
    expect(evaluatePrivateReply(ago(6 * 24 * HOUR), false, NOW)).toMatchObject({ allowed: true });
  });

  it("rejects after 7 days", () => {
    expect(evaluatePrivateReply(ago(PRIVATE_REPLY_WINDOW_MS), false, NOW)).toMatchObject({ allowed: false, reason: "expired" });
  });

  it("rejects a second private reply even inside the window", () => {
    expect(evaluatePrivateReply(ago(HOUR), true, NOW)).toMatchObject({ allowed: false, reason: "already_sent" });
  });

  it("reports when the private-reply allowance expires", () => {
    const d = evaluatePrivateReply(ago(HOUR), false, NOW);
    expect(d.expiresAt).toBe(new Date(ago(HOUR).getTime() + PRIVATE_REPLY_WINDOW_MS).toISOString());
  });
});
