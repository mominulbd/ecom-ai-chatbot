import { describe, expect, it } from "vitest";
import { addDays, dateRange } from "./usage.service.js";

describe("usage date helpers", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("builds inclusive ranges", () => {
    expect(dateRange("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(dateRange("2026-12-10", "2026-12-09")).toEqual([]);
  });
});
