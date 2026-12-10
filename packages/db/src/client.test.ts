import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { createDb } from "./client.js";

describe("createDb date serialization", () => {
  it("serializes raw Date params as ISO 8601 (drizzle installs identity serializers)", () => {
    const db = createDb({ url: "postgres://u:p@127.0.0.1:1/x" });
    const client = db.$client as postgres.Sql;
    const ser = (client.options.serializers as Record<string, (v: unknown) => unknown>)["1184"]!;
    const d = new Date("2026-12-10T17:36:43.440Z");
    expect(ser(d)).toBe("2026-12-10T17:36:43.440Z");
    expect(ser("2026-12-10T00:00:00Z")).toBe("2026-12-10T00:00:00Z");
  });
});
