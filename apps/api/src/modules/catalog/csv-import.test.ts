import { describe, expect, it } from "vitest";
import { parseProductCsv, productCsvTemplate } from "./csv-import.js";

const header = "name,description,category,sku,price,compare_at_price,stock,option1_name,option1_value,option2_name,option2_value,image_url,status";

describe("parseProductCsv", () => {
  it("parses the downloadable template without errors", () => {
    const r = parseProductCsv(productCsvTemplate());
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(3);
    expect(r.rows[0]).toMatchObject({ name: "সুতি থ্রি-পিস", priceMinor: 125_000, compareAtPriceMinor: 150_000, stock: 12, options: { সাইজ: "M", রং: "লাল" } });
    expect(r.rows[2]).toMatchObject({ priceMinor: 65_000, status: "draft" });
  });

  it("reports row errors with spreadsheet row numbers and keeps valid rows", () => {
    const csv = [header, "Shirt,,,S1,abc,,2,,,,,,", ",,,,100,,,,,,,,", "Cap,,,C1,250,,-1,,,,,ftp://x,unknown", 'Bag,,,B1,"৳১,২৫০",,৫,,,,,,'].join("\n");
    const r = parseProductCsv(csv);
    expect(r.rows.map((x) => x.name)).toEqual(["Bag"]);
    expect(r.rows[0]).toMatchObject({ priceMinor: 125_000, stock: 5, compareAtPriceMinor: undefined });
    const codes = r.errors.map((e) => `${e.row}:${e.column}:${e.code}`);
    expect(codes).toContain("2:price:invalid_price");
    expect(codes).toContain("3:name:required");
    expect(codes).toContain("4:stock:invalid_stock");
    expect(codes).toContain("4:image_url:invalid_url");
    expect(codes).toContain("4:status:invalid_status");
    expect(r.invalidRows).toEqual(new Set([2, 3, 4]));
  });

  it("accepts Bangla headers, semicolons and Bangla digits", () => {
    const csv = "﻿নাম;দাম;স্টক;এসকেইউ\nপাঞ্জাবি;৳১২৫০;১০;PJ-1\n";
    const r = parseProductCsv(csv);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ name: "পাঞ্জাবি", priceMinor: 125_000, stock: 10, sku: "PJ-1" });
  });

  it("requires name and price columns", () => {
    const r = parseProductCsv("title_x,sku\nA,B\n");
    expect(r.errors.map((e) => e.code)).toEqual(["missing_column", "missing_column"]);
  });

  it("detects duplicate SKUs, option mismatches and duplicate combinations", () => {
    const csv = [
      header,
      "Tee,,,T-M,500,,1,Size,M,,,,",
      "Tee,,,T-M,500,,1,Size,L,,,,",
      "Tee,,,T-L,500,,1,Color,Red,,,,",
      "Tee,,,T-X,500,,1,size,m,,,,",
      "Mug,,,M1,300,,1,,,,,,",
      "Mug,,,M2,300,,1,,,,,,",
    ].join("\n");
    const r = parseProductCsv(csv);
    const codes = r.errors.map((e) => `${e.row}:${e.code}`);
    expect(codes).toEqual(["3:duplicate_sku", "4:option_names_mismatch", "5:duplicate_combination", "7:options_required_for_multiple_variants"]);
    expect(r.rows.map((x) => x.row)).toEqual([2, 6]);
  });

  it("rejects options with a missing name or value", () => {
    const r = parseProductCsv([header, "Tee,,,,500,,1,Size,,,M,,"].join("\n"));
    expect(r.errors.map((e) => e.code).sort()).toEqual(["option_name_missing", "option_value_missing"]);
  });
});
