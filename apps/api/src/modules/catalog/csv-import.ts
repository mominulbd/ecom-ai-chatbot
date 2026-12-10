/**
 * Pure CSV import parsing + validation (no DB). The service (csv-import.service.ts) applies the result.
 *
 * Accepts English headers (CSV_IMPORT_COLUMNS) and common Bangla aliases, comma or semicolon delimiters,
 * UTF-8 with or without BOM, Bangla digits in numbers and ৳/tk/টাকা in prices.
 * Row numbers in errors are 1-based spreadsheet rows (the header is row 1).
 */
import { CSV_IMPORT_COLUMNS, type CsvImportRowError, type ProductStatus } from "@ecom/contracts";
import { parseTakaToMinor, toLatinDigits } from "@ecom/shared";
import { parse } from "csv-parse/sync";
import { optionsKey } from "./product-rules.js";

export type CsvColumn = (typeof CSV_IMPORT_COLUMNS)[number];

export const MAX_IMPORT_ROWS = 5_000;

const ALIASES: Record<CsvColumn, string[]> = {
  name: ["name", "product_name", "product", "title", "নাম", "পণ্যের_নাম", "প্রোডাক্টের_নাম", "প্রোডাক্ট"],
  description: ["description", "details", "বিবরণ", "বর্ণনা"],
  category: ["category", "ক্যাটাগরি", "ক্যাটেগরি", "বিভাগ"],
  sku: ["sku", "code", "product_code", "এসকেইউ", "কোড"],
  price: ["price", "sale_price", "দাম", "মূল্য"],
  compare_at_price: ["compare_at_price", "regular_price", "old_price", "আগের_দাম", "আসল_দাম"],
  stock: ["stock", "quantity", "qty", "স্টক", "পরিমাণ"],
  option1_name: ["option1_name", "অপশন1_নাম", "অপশন_1_নাম"],
  option1_value: ["option1_value", "অপশন1_মান", "অপশন_1_মান"],
  option2_name: ["option2_name", "অপশন2_নাম", "অপশন_2_নাম"],
  option2_value: ["option2_value", "অপশন2_মান", "অপশন_2_মান"],
  image_url: ["image_url", "image", "image_link", "ছবি", "ছবির_লিংক"],
  status: ["status", "স্ট্যাটাস", "অবস্থা"],
};

const STATUS_ALIASES: Record<string, ProductStatus> = {
  active: "active",
  draft: "draft",
  archived: "archived",
  সক্রিয়: "active",
  চালু: "active",
  ড্রাফট: "draft",
  খসড়া: "draft",
  আর্কাইভ: "archived",
  বন্ধ: "archived",
};

function normalizeHeader(h: string): string {
  return toLatinDigits(h)
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s\-.]+/g, "_");
}

const HEADER_LOOKUP = new Map<string, CsvColumn>();
for (const [col, aliases] of Object.entries(ALIASES) as Array<[CsvColumn, string[]]>) {
  for (const a of aliases) HEADER_LOOKUP.set(normalizeHeader(a), col);
}

export interface ParsedRow {
  row: number;
  name: string;
  /** Grouping key: rows with the same key are variants of one product. */
  groupKey: string;
  description: string | null;
  category: string | null;
  sku: string | null;
  priceMinor: number;
  /** undefined = column empty (keep existing on update). */
  compareAtPriceMinor: number | null | undefined;
  stock: number | undefined;
  optionNames: string[];
  options: Record<string, string>;
  imageUrl: string | null;
  status: ProductStatus | undefined;
}

export interface CsvParseResult {
  totalRows: number;
  rows: ParsedRow[];
  errors: CsvImportRowError[];
  /** Row numbers that failed validation (skipped). */
  invalidRows: Set<number>;
}

function err(row: number, column: string | null, code: string, message: string): CsvImportRowError {
  return { row, column, code, message };
}

export function productGroupKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function detectDelimiter(text: string): "," | ";" | "\t" {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = { ",": firstLine.split(",").length, ";": firstLine.split(";").length, "\t": firstLine.split("\t").length };
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ",") as "," | ";" | "\t";
}

function parseIntCell(raw: string): number | null {
  const s = toLatinDigits(raw).replace(/[,\s]/g, "");
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** Parses CSV text into validated rows + a row-level error report. Never throws on bad data. */
export function parseProductCsv(text: string): CsvParseResult {
  const errors: CsvImportRowError[] = [];
  const invalidRows = new Set<number>();
  let records: string[][];
  try {
    records = parse(text, {
      bom: true,
      delimiter: detectDelimiter(text.replace(/^﻿/, "")),
      skip_empty_lines: true,
      relax_column_count: true,
      relax_quotes: true,
      trim: true,
    }) as string[][];
  } catch (e) {
    return { totalRows: 0, rows: [], errors: [err(0, null, "invalid_csv", (e as Error).message)], invalidRows };
  }

  const [header, ...data] = records;
  if (!header) return { totalRows: 0, rows: [], errors: [err(1, null, "empty_file", "The file has no header row")], invalidRows };

  const colIndex = new Map<CsvColumn, number>();
  header.forEach((h, i) => {
    const col = HEADER_LOOKUP.get(normalizeHeader(h));
    if (col && !colIndex.has(col)) colIndex.set(col, i);
  });
  for (const required of ["name", "price"] as const) {
    if (!colIndex.has(required)) errors.push(err(1, required, "missing_column", `Missing required column "${required}"`));
  }
  if (errors.length) return { totalRows: data.length, rows: [], errors, invalidRows };
  if (data.length > MAX_IMPORT_ROWS) {
    return { totalRows: data.length, rows: [], errors: [err(0, null, "too_many_rows", `At most ${MAX_IMPORT_ROWS} rows per import`)], invalidRows };
  }

  const cell = (rec: string[], col: CsvColumn): string => {
    const i = colIndex.get(col);
    return i === undefined ? "" : (rec[i] ?? "").trim();
  };

  const rows: ParsedRow[] = [];
  data.forEach((rec, idx) => {
    const rowNo = idx + 2;
    const rowErrors: CsvImportRowError[] = [];
    if (rec.every((c) => !c.trim())) return;

    const name = cell(rec, "name").replace(/\s+/g, " ");
    if (!name) rowErrors.push(err(rowNo, "name", "required", "Product name is required"));
    else if (name.length > 200) rowErrors.push(err(rowNo, "name", "too_long", "Name is longer than 200 characters"));

    const priceRaw = cell(rec, "price");
    const priceMinor = priceRaw ? parseTakaToMinor(priceRaw) : null;
    if (!priceRaw) rowErrors.push(err(rowNo, "price", "required", "Price is required"));
    else if (priceMinor === null) rowErrors.push(err(rowNo, "price", "invalid_price", `"${priceRaw}" is not a valid price`));

    const compareRaw = cell(rec, "compare_at_price");
    let compareAtPriceMinor: number | null | undefined;
    if (compareRaw) {
      const v = parseTakaToMinor(compareRaw);
      if (v === null) rowErrors.push(err(rowNo, "compare_at_price", "invalid_price", `"${compareRaw}" is not a valid price`));
      else compareAtPriceMinor = v;
    }

    const stockRaw = cell(rec, "stock");
    let stock: number | undefined;
    if (stockRaw) {
      const v = parseIntCell(stockRaw);
      if (v === null) rowErrors.push(err(rowNo, "stock", "invalid_stock", `"${stockRaw}" is not a whole number of 0 or more`));
      else stock = v;
    }

    const sku = cell(rec, "sku") || null;
    if (sku && sku.length > 64) rowErrors.push(err(rowNo, "sku", "too_long", "SKU is longer than 64 characters"));

    const optionNames: string[] = [];
    const options: Record<string, string> = {};
    for (const n of [1, 2] as const) {
      const oName = cell(rec, `option${n}_name`);
      const oValue = cell(rec, `option${n}_value`);
      if (oName && !oValue) rowErrors.push(err(rowNo, `option${n}_value`, "option_value_missing", `Option ${n} has a name but no value`));
      else if (!oName && oValue) rowErrors.push(err(rowNo, `option${n}_name`, "option_name_missing", `Option ${n} has a value but no name`));
      else if (oName && oValue) {
        if (optionNames.some((x) => x.toLowerCase() === oName.toLowerCase())) {
          rowErrors.push(err(rowNo, `option${n}_name`, "duplicate_option_name", `Option name "${oName}" is used twice`));
        } else {
          optionNames.push(oName);
          options[oName] = oValue;
        }
      }
    }

    const imageRaw = cell(rec, "image_url");
    if (imageRaw && !isHttpUrl(imageRaw)) rowErrors.push(err(rowNo, "image_url", "invalid_url", "Image URL must start with http:// or https://"));

    const statusRaw = cell(rec, "status");
    let status: ProductStatus | undefined;
    if (statusRaw) {
      status = STATUS_ALIASES[statusRaw.toLowerCase()];
      if (!status) rowErrors.push(err(rowNo, "status", "invalid_status", `Status must be active, draft or archived`));
    }

    if (rowErrors.length) {
      errors.push(...rowErrors);
      invalidRows.add(rowNo);
      return;
    }
    rows.push({
      row: rowNo,
      name,
      groupKey: productGroupKey(name),
      description: cell(rec, "description") || null,
      category: cell(rec, "category") || null,
      sku,
      priceMinor: priceMinor!,
      compareAtPriceMinor,
      stock,
      optionNames,
      options,
      imageUrl: imageRaw || null,
      status,
    });
  });

  // Cross-row rules: unique SKUs, consistent option names per product, unique combinations.
  const valid: ParsedRow[] = [];
  const seenSku = new Map<string, number>();
  const groups = new Map<string, { optionNames: string[]; combos: Set<string>; count: number }>();
  for (const r of rows) {
    if (r.sku) {
      const first = seenSku.get(r.sku);
      if (first !== undefined) {
        errors.push(err(r.row, "sku", "duplicate_sku", `SKU "${r.sku}" already appears on row ${first}`));
        invalidRows.add(r.row);
        continue;
      }
    }
    const g = groups.get(r.groupKey);
    if (g) {
      const sameNames =
        g.optionNames.length === r.optionNames.length && g.optionNames.every((n) => r.optionNames.some((x) => x.toLowerCase() === n.toLowerCase()));
      if (!sameNames) {
        errors.push(err(r.row, "option1_name", "option_names_mismatch", `Option names must match the first row of "${r.name}"`));
        invalidRows.add(r.row);
        continue;
      }
      // Use the first row's spelling of option names.
      const remapped: Record<string, string> = {};
      for (const n of g.optionNames) {
        const k = r.optionNames.find((x) => x.toLowerCase() === n.toLowerCase())!;
        remapped[n] = r.options[k]!;
      }
      r.optionNames = [...g.optionNames];
      r.options = remapped;
      if (g.optionNames.length === 0) {
        errors.push(err(r.row, "option1_name", "options_required_for_multiple_variants", `"${r.name}" appears on several rows; add options (e.g. size) to tell variants apart`));
        invalidRows.add(r.row);
        continue;
      }
      const key = optionsKey(g.optionNames, r.options);
      if (g.combos.has(key)) {
        errors.push(err(r.row, "option1_value", "duplicate_combination", `This option combination already appears for "${r.name}"`));
        invalidRows.add(r.row);
        continue;
      }
      g.combos.add(key);
      g.count++;
    } else {
      groups.set(r.groupKey, { optionNames: [...r.optionNames], combos: new Set([optionsKey(r.optionNames, r.options)]), count: 1 });
    }
    if (r.sku) seenSku.set(r.sku, r.row);
    valid.push(r);
  }

  errors.sort((a, b) => a.row - b.row);
  return { totalRows: data.filter((rec) => rec.some((c) => c.trim())).length, rows: valid, errors, invalidRows };
}

/** Downloadable template: header row + example rows (BOM so Excel opens Bangla correctly). */
export function productCsvTemplate(): string {
  const rows: string[][] = [
    [...CSV_IMPORT_COLUMNS],
    ["সুতি থ্রি-পিস", "আরামদায়ক সুতি কাপড়, ঈদ কালেকশন", "থ্রি-পিস", "TP-101-M-RED", "1250", "1500", "12", "সাইজ", "M", "রং", "লাল", "", "active"],
    ["সুতি থ্রি-পিস", "", "", "TP-101-L-RED", "1250", "1500", "8", "সাইজ", "L", "রং", "লাল", "", "active"],
    ["Leather Wallet", "Genuine leather, 6 card slots", "Accessories", "LW-01", "৳৬৫০", "", "25", "", "", "", "", "", "draft"],
  ];
  const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `﻿${rows.map((r) => r.map(esc).join(",")).join("\r\n")}\r\n`;
}
