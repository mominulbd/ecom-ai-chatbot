import { describe, expect, it } from "vitest";
import { isBlockedAuthPath } from "./auth.handler.js";

describe("isBlockedAuthPath", () => {
  it("blocks Better Auth organization endpoints", () => {
    expect(isBlockedAuthPath("/api/auth/organization/invite-member")).toBe(true);
    expect(isBlockedAuthPath("/api/auth/organization/update-member-role?x=1")).toBe(true);
    expect(isBlockedAuthPath("/api/auth/organization")).toBe(true);
  });
  it("allows sign-in, sign-up, sessions and OAuth", () => {
    expect(isBlockedAuthPath("/api/auth/sign-in/email")).toBe(false);
    expect(isBlockedAuthPath("/api/auth/sign-up/email")).toBe(false);
    expect(isBlockedAuthPath("/api/auth/get-session")).toBe(false);
    expect(isBlockedAuthPath("/api/auth/callback/google")).toBe(false);
  });
});
