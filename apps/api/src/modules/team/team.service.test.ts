import { describe, expect, it } from "vitest";
import { assertCanManage } from "./team.service.js";

describe("assertCanManage", () => {
  it("never allows touching the owner", () => {
    expect(() => assertCanManage("owner", "owner")).toThrow();
    expect(() => assertCanManage("admin", "owner")).toThrow();
  });
  it("owner manages admins and agents", () => {
    expect(() => assertCanManage("owner", "admin")).not.toThrow();
    expect(() => assertCanManage("owner", "agent")).not.toThrow();
  });
  it("admin manages agents only", () => {
    expect(() => assertCanManage("admin", "agent")).not.toThrow();
    expect(() => assertCanManage("admin", "admin")).toThrow();
  });
  it("agents manage nobody", () => {
    expect(() => assertCanManage("agent", "agent")).toThrow();
  });
});
