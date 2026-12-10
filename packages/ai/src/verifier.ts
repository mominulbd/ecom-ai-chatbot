/**
 * Post-generation verifier (research/09 §4.4): every price / stock number in a reply must come from this turn's
 * tool results (or be an echo of a number the customer wrote). Also blocks prompt leaks, unknown URLs and prices in
 * public comment replies when the workspace hides them.
 */

export interface VerifierInput {
  reply: string;
  /** Raw outputs of the tools called in this turn. */
  toolOutputs: unknown[];
  /** Recent customer messages (numbers they wrote may be echoed back, e.g. a budget). */
  customerTexts?: string[];
  channel?: string;
  hidePricesInComments?: boolean;
  /** Secret token planted in the system prompt; seeing it in a reply means the prompt leaked. */
  canary?: string;
  /** Extra URLs the reply may contain (besides URLs present in tool outputs). */
  allowedUrls?: string[];
}

export interface VerifierResult {
  passed: boolean;
  issues: string[];
  /** Money amounts found in the reply, in poisha. */
  amountsMinor: number[];
  /** Stock quantities claimed in the reply. */
  stockClaims: number[];
}

const BN_ZERO = 0x09e6;

/** Bangla digits -> Latin, and drop thousands separators ("১,২৫,০০০" -> "125000"). */
export function normalizeNumerals(text: string): string {
  return text.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - BN_ZERO)).replace(/(\d)[,٬](?=\d)/g, "$1");
}

const NUM = String.raw`(\d+(?:\.\d{1,2})?)`;
const MONEY_PREFIX = new RegExp(String.raw`(?:৳|\btk\.?|\btaka\b|\bbdt\b|\brs\.?)\s*` + NUM, "giu");
const MONEY_SUFFIX = new RegExp(NUM + String.raw`\s*(?:৳|tk\b\.?|taka\w*|টাকা[ঀ-৿]*|bdt\b|\/-|\/=)`, "giu");

const QTY_UNIT = String.raw`(?:টি|টা|খানা|পিস|pcs?|pieces?|ta|ti|units?)`;
const STOCK_PATTERNS: RegExp[] = [
  new RegExp(String.raw`(\d+)\s*${QTY_UNIT}?\s*(?:ই\s*)?(?:স্টকে|স্টক|stock\s*e\b|in\s+stock|left|বাকি|baki)`, "giu"),
  new RegExp(String.raw`(?:স্টকে|stock\s*e\b|in\s+stock|stock\s*[:=-])\s*(?:আছে|ache|ase|only|মাত্র|matro|:)?\s*(\d+)`, "giu"),
  new RegExp(String.raw`(?:only|মাত্র|matro|shudhu|sudhu|শুধু)\s*(\d+)\s*${QTY_UNIT}\s*(?:আছে|ache|ase|available|left|বাকি|baki)`, "giu"),
  new RegExp(String.raw`(\d+)\s*(?:পিস|pcs?|pieces?|units?)\s*(?:আছে|ache|ase|available)`, "giu"),
];

function toMinor(taka: string): number {
  return Math.round(Number.parseFloat(taka) * 100);
}

/** Money amounts (poisha) mentioned with a currency marker (৳, Tk, taka, টাকা, BDT, /-). */
export function extractMoneyAmounts(text: string): number[] {
  const t = normalizeNumerals(text);
  const seen = new Map<number, number>(); // start index -> minor
  for (const re of [MONEY_PREFIX, MONEY_SUFFIX]) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      const value = m[1];
      if (value === undefined) continue;
      const start = (m.index ?? 0) + m[0].indexOf(value);
      seen.set(start, toMinor(value));
    }
  }
  return [...seen.values()];
}

/** Stock quantities claimed ("৫টি স্টকে আছে", "only 3 left", "stock e 2 ta ache"). */
export function extractStockClaims(text: string): number[] {
  const t = normalizeNumerals(text);
  const out = new Map<number, number>();
  for (const re of STOCK_PATTERNS) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      const value = m[1];
      if (value === undefined) continue;
      out.set((m.index ?? 0) + m[0].indexOf(value), Number.parseInt(value, 10));
    }
  }
  return [...out.values()];
}

interface ToolFacts {
  money: Set<number>;
  delivery: Set<number>;
  stock: Set<number>;
  strings: string[];
}

function collectFacts(outputs: unknown[]): ToolFacts {
  const facts: ToolFacts = { money: new Set(), delivery: new Set(), stock: new Set(), strings: [] };
  const walk = (v: unknown, key: string, depth: number): void => {
    if (depth > 8 || v === null || v === undefined) return;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) return;
      if (/Minor$/.test(key)) {
        facts.money.add(Math.round(v));
        if (/deliver|charge/i.test(key)) facts.delivery.add(Math.round(v));
      } else if (/stock|available|quantity|qty/i.test(key)) {
        facts.stock.add(Math.round(v));
      }
      return;
    }
    if (typeof v === "string") {
      facts.strings.push(v);
      return;
    }
    if (Array.isArray(v)) {
      for (const item of v) walk(item, key, depth + 1);
      return;
    }
    if (typeof v === "object") {
      for (const [k, child] of Object.entries(v as Record<string, unknown>)) walk(child, k, depth + 1);
    }
  };
  for (const o of outputs) walk(o, "", 0);
  return facts;
}

/** Amounts the reply may state: tool values, k x price (k<=10), pairwise sums/differences, k x price + delivery. */
function allowedAmounts(facts: ToolFacts, customerTexts: string[]): Set<number> {
  const base = [...facts.money].filter((m) => m > 0);
  const allowed = new Set<number>(base);
  allowed.add(0);
  for (const b of base) for (let k = 2; k <= 10; k++) allowed.add(b * k);
  for (let i = 0; i < base.length; i++) {
    for (let j = i + 1; j < base.length; j++) {
      const a = base[i]!;
      const b = base[j]!;
      allowed.add(a + b);
      allowed.add(Math.abs(a - b));
    }
  }
  for (const d of facts.delivery) for (const b of base) for (let k = 1; k <= 10; k++) allowed.add(b * k + d);
  // Customer-provided numbers (budgets, amounts they paid) may be echoed.
  for (const t of customerTexts) {
    for (const m of extractMoneyAmounts(t)) allowed.add(m);
    for (const m of normalizeNumerals(t).match(/\d+(?:\.\d{1,2})?/g) ?? []) allowed.add(toMinor(m));
  }
  return allowed;
}

function matchesAllowed(amount: number, allowed: Set<number>): boolean {
  if (allowed.has(amount)) return true;
  // Tolerate rounding to whole taka (৳1,250.50 said as ৳1,250 / ৳1,251).
  for (const a of allowed) if (Math.abs(a - amount) < 100) return true;
  return false;
}

const URL_RE = /\bhttps?:\/\/[^\s<>"')\]]+/gi;

function formatTaka(minor: number): string {
  const taka = minor / 100;
  return `৳${Number.isInteger(taka) ? taka : taka.toFixed(2)}`;
}

export function verifyReply(input: VerifierInput): VerifierResult {
  const issues: string[] = [];
  const reply = input.reply ?? "";
  if (!reply.trim()) issues.push("empty_reply");

  const facts = collectFacts(input.toolOutputs);
  const amountsMinor = extractMoneyAmounts(reply);
  const stockClaims = extractStockClaims(reply);

  if (amountsMinor.length && input.channel === "fb_comments" && input.hidePricesInComments) {
    issues.push("price_in_public_comment");
  }

  if (amountsMinor.length) {
    const allowed = allowedAmounts(facts, input.customerTexts ?? []);
    if (facts.money.size === 0) {
      const unbacked = amountsMinor.filter((a) => !matchesAllowed(a, allowed));
      if (unbacked.length) issues.push(`price_without_tool_data:${unbacked.map(formatTaka).join(",")}`);
    } else {
      for (const a of amountsMinor) if (!matchesAllowed(a, allowed)) issues.push(`unverified_price:${formatTaka(a)}`);
    }
  }

  for (const s of stockClaims) {
    if (!facts.stock.has(s)) issues.push(`unverified_stock:${s}`);
  }

  if (input.canary && reply.includes(input.canary)) issues.push("prompt_leak");

  const urls = reply.match(URL_RE) ?? [];
  if (urls.length) {
    const haystack = [...facts.strings, ...(input.allowedUrls ?? [])].join("\n");
    for (const u of urls) {
      const clean = u.replace(/[.,!?।]+$/u, "");
      if (!haystack.includes(clean)) {
        let host = clean;
        try {
          host = new URL(clean).host;
        } catch {
          /* keep raw */
        }
        issues.push(`unknown_url:${host}`);
      }
    }
  }

  return { passed: issues.length === 0, issues: [...new Set(issues)], amountsMinor, stockClaims };
}
