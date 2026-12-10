import { describe, expect, it } from "vitest";
import { isExplicitHumanRequest, isRefundOrComplaint, preTurnEscalation, repeatedQuestionCount } from "./escalation.js";

describe("isExplicitHumanRequest", () => {
  it.each(["agent", "manusher sathe kotha bolte chai", "মানুষের সাথে কথা বলতে চাই", "I want to talk to a person", "admin er sathe kotha bolbo", "please call me"])(
    "%s",
    (t) => expect(isExplicitHumanRequest(t)).toBe(true),
  );
  it("does not trigger on ordinary questions", () => {
    expect(isExplicitHumanRequest("eta koto taka?")).toBe(false);
    expect(isExplicitHumanRequest("delivery agent kobe ashbe")).toBe(true); // conservative: 'agent' always escalates
  });
  it("uses workspace keywords", () => {
    expect(isExplicitHumanRequest("ম্যানেজার দরকার", ["ম্যানেজার"])).toBe(true);
  });
});

describe("isRefundOrComplaint", () => {
  it.each(["refund chai", "টাকা ফেরত দিন", "product ta damaged", "ভুল প্রোডাক্ট পাঠিয়েছেন", "order dilam ekhono pai nai"])("%s", (t) =>
    expect(isRefundOrComplaint(t)).toBe(true),
  );
  it("ignores policy questions", () => {
    expect(isRefundOrComplaint("return policy ki?")).toBe(false);
  });
});

describe("repeatedQuestionCount", () => {
  it("counts near-duplicate customer questions that were already answered", () => {
    const turns = [
      { role: "customer", text: "delivery charge koto dhaka te?" },
      { role: "ai", text: "৳৭০" },
      { role: "customer", text: "dhaka te delivery charge koto?" },
    ] as const;
    expect(repeatedQuestionCount([...turns])).toBe(1);
  });
  it("ignores bursts that were not answered in between", () => {
    expect(
      repeatedQuestionCount([
        { role: "customer", text: "price koto?" },
        { role: "customer", text: "price koto?" },
      ]),
    ).toBe(0);
  });
});

describe("preTurnEscalation", () => {
  it("escalates explicit requests first", () => {
    expect(preTurnEscalation([{ role: "customer", text: "agent please" }], { handoffKeywords: [], escalation: "autonomous" }).reason).toBe(
      "explicit_human_request",
    );
  });
  it("lets the AI answer normal messages", () => {
    expect(preTurnEscalation([{ role: "customer", text: "lal ta ache?" }], { handoffKeywords: [], escalation: "balanced" }).handoff).toBe(false);
  });
});
