import { describe, expect, it } from "vitest";
import { auditDiff, redactAuditValue } from "./audit.service.js";

describe("redactAuditValue", () => {
  it("redacts secret-looking keys at any depth", () => {
    const out = redactAuditValue({ name: "Shop", accessToken: "abc", nested: { password: "x", ok: 1 }, list: [{ apiKey: "k" }] });
    expect(out).toEqual({ name: "Shop", accessToken: "[redacted]", nested: { password: "[redacted]", ok: 1 }, list: [{ apiKey: "[redacted]" }] });
  });
  it("serializes dates and truncates long strings", () => {
    const out = redactAuditValue({ at: new Date("2026-12-10T00:00:00Z"), s: "a".repeat(2100) }) as Record<string, string>;
    expect(out.at).toBe("2026-12-10T00:00:00.000Z");
    expect(out.s?.length).toBe(2001);
  });
});

describe("auditDiff", () => {
  it("returns only changed keys", () => {
    expect(auditDiff({ name: "A", phone: null }, { name: "B", phone: null }, ["name", "phone"])).toEqual({ name: { from: "A", to: "B" } });
  });
});
