import { describe, expect, it } from "vitest";
import { AI_DEBOUNCE_MS } from "../lib/queues.js";
import { commentAction, nextDeliveryStatus, planInboundMessage, WELCOME_AI_EXTRA_DELAY_MS, type InboundPlanInput } from "./inbound-plan.js";

const t0 = new Date("2026-12-10T10:00:00Z");

function input(overrides: Partial<InboundPlanInput> = {}): InboundPlanInput {
  return {
    inserted: true,
    isEcho: false,
    echoIsOwnApp: false,
    timestamp: t0,
    hasText: true,
    hasAudio: false,
    hasRemoteMedia: false,
    conversation: { isNew: false, status: "open", aiMode: "ai", lastCustomerMessageAt: new Date(t0.getTime() - 60_000) },
    identityIsNew: false,
    ai: { workspaceActive: true, settingsEnabled: true, channelEnabled: true, voiceNotesEnabled: true },
    welcome: { enabled: false, channelIncluded: false, aiContinues: true },
    ...overrides,
  };
}

/** Side effects a plan would trigger (anything that must not happen twice). */
function sideEffects(plan: ReturnType<typeof planInboundMessage>): string[] {
  const out: string[] = [];
  if (plan.bumpUnread) out.push("unread");
  if (plan.lastCustomerMessageAt) out.push("window");
  if (plan.pauseAi) out.push("pause");
  if (plan.runWelcome) out.push("welcome");
  if (plan.aiReply) out.push("ai");
  if (plan.aiAfterTranscription) out.push("ai_after_stt");
  if (plan.rehostMedia) out.push("media");
  if (plan.countMessageIn) out.push("count_in");
  if (plan.countMessageOut) out.push("count_out");
  if (plan.reopen) out.push("reopen");
  return out;
}

describe("planInboundMessage: idempotency", () => {
  it("runs side effects for the first delivery", () => {
    const plan = planInboundMessage(input());
    expect(plan.duplicate).toBe(false);
    expect(sideEffects(plan)).toEqual(["unread", "window", "ai", "count_in"]);
  });

  it("a redelivered message (insert hit the unique key) triggers nothing", () => {
    const plan = planInboundMessage(input({ inserted: false }));
    expect(plan.duplicate).toBe(true);
    expect(sideEffects(plan)).toEqual([]);
  });

  it("replaying the same event N times yields exactly one set of side effects", () => {
    // Simulates the DB guard: only the first insert of a provider message id succeeds.
    const seen = new Set<string>();
    const effects: string[] = [];
    for (let i = 0; i < 5; i++) {
      const mid = "m_123";
      const inserted = !seen.has(mid);
      seen.add(mid);
      effects.push(...sideEffects(planInboundMessage(input({ inserted, identityIsNew: true, welcome: { enabled: true, channelIncluded: true, aiContinues: true } }))));
    }
    expect(effects.filter((e) => e === "unread")).toHaveLength(1);
    expect(effects.filter((e) => e === "welcome")).toHaveLength(1);
    expect(effects.filter((e) => e === "ai")).toHaveLength(1);
    expect(effects.filter((e) => e === "count_in")).toHaveLength(1);
  });

  it("our own echo only reconciles, even if it was never inserted", () => {
    const plan = planInboundMessage(input({ isEcho: true, echoIsOwnApp: true, inserted: false }));
    expect(plan.reconcileOwnEcho).toBe(true);
    expect(plan.duplicate).toBe(false);
    expect(sideEffects(plan)).toEqual([]);
  });
});

describe("planInboundMessage: echoes from Meta tools", () => {
  it("an admin reply from Page Inbox pauses the AI and is counted as outbound", () => {
    const plan = planInboundMessage(input({ isEcho: true }));
    expect(plan.pauseAi).toEqual({ reason: "echo" });
    expect(plan.aiReply).toBeNull();
    expect(plan.bumpUnread).toBe(false);
    expect(plan.lastCustomerMessageAt).toBeNull();
    expect(plan.countMessageOut).toBe(true);
  });

  it("doesn't re-pause a conversation already in human mode", () => {
    const plan = planInboundMessage(input({ isEcho: true, conversation: { isNew: false, status: "open", aiMode: "human", lastCustomerMessageAt: null } }));
    expect(plan.pauseAi).toBeNull();
  });

  it("duplicate echoes do nothing", () => {
    expect(sideEffects(planInboundMessage(input({ isEcho: true, inserted: false })))).toEqual([]);
  });
});

describe("planInboundMessage: AI decision", () => {
  it("debounces the AI turn", () => {
    expect(planInboundMessage(input()).aiReply).toEqual({ delayMs: AI_DEBOUNCE_MS });
  });

  it.each([
    ["human mode", { conversation: { isNew: false, status: "open" as const, aiMode: "human" as const, lastCustomerMessageAt: null } }],
    ["workspace suspended", { ai: { workspaceActive: false, settingsEnabled: true, channelEnabled: true, voiceNotesEnabled: true } }],
    ["AI disabled", { ai: { workspaceActive: true, settingsEnabled: false, channelEnabled: true, voiceNotesEnabled: true } }],
    ["channel AI off", { ai: { workspaceActive: true, settingsEnabled: true, channelEnabled: false, voiceNotesEnabled: true } }],
    ["order postback handled deterministically", { handledPostback: true }],
  ])("no AI turn when %s", (_label, overrides) => {
    expect(planInboundMessage(input(overrides as Partial<InboundPlanInput>)).aiReply).toBeNull();
  });

  it("welcome first, then the AI (delayed a bit more)", () => {
    const plan = planInboundMessage(input({ identityIsNew: true, welcome: { enabled: true, channelIncluded: true, aiContinues: true } }));
    expect(plan.runWelcome).toBe(true);
    expect(plan.aiReply).toEqual({ delayMs: AI_DEBOUNCE_MS + WELCOME_AI_EXTRA_DELAY_MS });
  });

  it("welcome only when the playbook says the AI should not continue", () => {
    const plan = planInboundMessage(input({ identityIsNew: true, welcome: { enabled: true, channelIncluded: true, aiContinues: false } }));
    expect(plan.runWelcome).toBe(true);
    expect(plan.aiReply).toBeNull();
  });

  it("no welcome for a returning contact or an excluded channel", () => {
    expect(planInboundMessage(input({ identityIsNew: false, welcome: { enabled: true, channelIncluded: true, aiContinues: true } })).runWelcome).toBe(false);
    expect(planInboundMessage(input({ identityIsNew: true, welcome: { enabled: true, channelIncluded: false, aiContinues: true } })).runWelcome).toBe(false);
  });

  it("a voice note without text waits for the transcript", () => {
    const plan = planInboundMessage(input({ hasText: false, hasAudio: true, hasRemoteMedia: true }));
    expect(plan.aiReply).toBeNull();
    expect(plan.aiAfterTranscription).toBe(true);
    expect(plan.transcribe).toBe(true);
    expect(plan.rehostMedia).toBe(true);
  });

  it("voice notes disabled: the AI answers right away", () => {
    const plan = planInboundMessage(input({ hasText: false, hasAudio: true, hasRemoteMedia: true, ai: { workspaceActive: true, settingsEnabled: true, channelEnabled: true, voiceNotesEnabled: false } }));
    expect(plan.transcribe).toBe(false);
    expect(plan.aiReply).not.toBeNull();
  });

  it("standby / history-sync messages are stored but never automated", () => {
    const plan = planInboundMessage(input({ suppressAutomation: true, identityIsNew: true, welcome: { enabled: true, channelIncluded: true, aiContinues: true } }));
    expect(plan.aiReply).toBeNull();
    expect(plan.runWelcome).toBe(false);
    expect(plan.bumpUnread).toBe(false);
    expect(plan.countMessageIn).toBe(true);
  });
});

describe("planInboundMessage: window and ordering", () => {
  it("an out-of-order (older) message doesn't move the 24h window back", () => {
    const plan = planInboundMessage(
      input({ timestamp: new Date(t0.getTime() - 10 * 60_000), conversation: { isNew: false, status: "open", aiMode: "ai", lastCustomerMessageAt: t0 } }),
    );
    expect(plan.lastCustomerMessageAt).toBeNull();
    expect(plan.bumpUnread).toBe(true);
  });

  it("reopens a pending conversation", () => {
    expect(planInboundMessage(input({ conversation: { isNew: false, status: "pending", aiMode: "ai", lastCustomerMessageAt: null } })).reopen).toBe(true);
  });
});

describe("nextDeliveryStatus (monotonic)", () => {
  it("moves forward only", () => {
    expect(nextDeliveryStatus("sent", "delivered")).toBe("delivered");
    expect(nextDeliveryStatus("delivered", "read")).toBe("read");
    expect(nextDeliveryStatus("read", "delivered")).toBeNull();
    expect(nextDeliveryStatus("delivered", "sent")).toBeNull();
    expect(nextDeliveryStatus("read", "read")).toBeNull();
  });

  it("an unknown (timed-out) send is reconciled by a status webhook", () => {
    expect(nextDeliveryStatus("unknown", "sent")).toBe("sent");
    expect(nextDeliveryStatus("unknown", "delivered")).toBe("delivered");
  });

  it("failures apply only before delivery, and later successes win", () => {
    expect(nextDeliveryStatus("sent", "failed")).toBe("failed");
    expect(nextDeliveryStatus("delivered", "failed")).toBeNull();
    expect(nextDeliveryStatus("failed", "failed")).toBeNull();
    expect(nextDeliveryStatus("failed", "delivered")).toBe("delivered");
    expect(nextDeliveryStatus("failed", "sent")).toBeNull();
  });
});

describe("commentAction", () => {
  it("maps verbs", () => {
    expect(commentAction("add", false)).toBe("upsert");
    expect(commentAction("add", true)).toBe("own_reply");
    expect(commentAction("edited", false)).toBe("update_text");
    expect(commentAction("edited", true)).toBe("ignore");
    expect(commentAction("remove", false)).toBe("delete");
    expect(commentAction("hide", false)).toBe("hide");
    expect(commentAction("unhide", true)).toBe("unhide");
  });
});
