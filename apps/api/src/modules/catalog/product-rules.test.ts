import { describe, expect, it } from "vitest";
import { stockState, validateOptionNames, validateVariantSet, variantTitle } from "./product-rules.js";

describe("variantTitle", () => {
  it("joins option values in option order", () => {
    expect(variantTitle(["সাইজ", "রং"], { রং: "লাল", সাইজ: "M" })).toBe("M / লাল");
    expect(variantTitle([], {})).toBe("Default");
  });
});

describe("validateVariantSet", () => {
  const names = ["Size", "Color"];
  it("accepts a full matrix", () => {
    expect(
      validateVariantSet(names, [
        { options: { Size: "M", Color: "Red" }, sku: "A" },
        { options: { Size: "L", Color: "Red" }, sku: "B" },
      ]),
    ).toEqual({});
  });
  it("flags missing values, unknown keys, duplicate combos and SKUs", () => {
    const errors = validateVariantSet(names, [
      { options: { Size: "M", Color: "Red" }, sku: "A" },
      { options: { Size: "m", Color: "red" }, sku: "A" },
      { options: { Size: "L", Fabric: "Silk" } },
    ]);
    expect(errors["variants.1.options"]).toContain("duplicate_combination");
    expect(errors["variants.1.sku"]).toContain("duplicate_sku");
    expect(errors["variants.2.options"]).toContain("unknown_option");
    expect(errors["variants.2.options.Color"]).toContain("required");
  });
  it("requires options for more than one variant", () => {
    expect(validateVariantSet([], [{ options: {} }, { options: {} }]).variants).toContain("options_required_for_multiple_variants");
  });
  it("rejects duplicate option names", () => {
    expect(validateOptionNames(["Size", "size"])["optionNames.1"]).toContain("duplicate_option_name");
  });
});

describe("stockState", () => {
  it("is out of stock only when every variant is tracked and empty", () => {
    expect(stockState([{ stockQty: 0, trackStock: true }]).outOfStock).toBe(true);
    expect(stockState([{ stockQty: 0, trackStock: true }, { stockQty: 0, trackStock: false }]).outOfStock).toBe(false);
  });
  it("flags low stock at or below the threshold", () => {
    expect(stockState([{ stockQty: 5, trackStock: true }, { stockQty: 40, trackStock: true }])).toEqual({ totalStock: 45, outOfStock: false, lowStock: true });
    expect(stockState([{ stockQty: 6, trackStock: true }]).lowStock).toBe(false);
  });
});
