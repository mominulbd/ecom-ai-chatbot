/**
 * Escalation heuristics (research/09 §4.5). Pure functions so they are cheap to run before the LLM and easy to test.
 */
import type { EscalationLevel } from "@ecom/contracts";
import { normalizeNumerals } from "./verifier.js";

export type HandoffReason =
  | "explicit_human_request"
  | "refund_or_complaint"
  | "repeated_question"
  | "low_confidence"
  | "no_retrieval_hits"
  | "model_requested"
  | "verifier_failed"
  | "invalid_output"
  | "order_needs_approval"
  | "ai_unavailable";

/** Built-in phrases asking for a person (Bangla, Banglish, English). Workspace handoffKeywords are added on top. */
const HUMAN_REQUEST_PATTERNS: RegExp[] = [
  /\b(?:human|real person|live agent|representative|customer care|customer service|talk to (?:a |an )?(?:person|agent|someone))\b/i,
  /\bagent\b/i,
  /\bmanush\w*\b/i,
  /মানুষ/u,
  /প্রতিনিধি/u,
  /কাস্টমার\s*কেয়ার/u,
  /(?:admin|এডমিন|অ্যাডমিন)\s*(?:er|এর)?\s*(?:sathe|shathe|সাথে|ke|কে)/iu,
  /\b(?:call|phone)\s*(?:me|dao|den|diben|korun|koren)\b/i,
  /(?:কল|ফোন)\s*(?:দিন|দেন|করুন|করেন|দিবেন)/u,
  /\bbot\s*(?:na|noy)\b/i,
];

/** Refund / complaint intent. Policy questions ("return policy ki?") are deliberately not matched. */
const COMPLAINT_PATTERNS: RegExp[] = [
  /\brefund\b/i,
  /রিফান্ড/u,
  /(?:taka|টাকা)\s*(?:ferot|ফেরত)/iu,
  /(?:ferot|ফেরত|return)\s*(?:chai|চাই|dite chai|দিতে চাই|korte chai|করতে চাই|nite hobe|নিতে হবে)/iu,
  /\b(?:complain|complaint|scam|fraud|cheat(?:ed|ing)?|fake product|wrong product|damaged|broken|defective)\b/i,
  /(?:অভিযোগ|প্রতারণা|প্রতারক|ঠকা(?:ইছেন|লেন|নো)|ভুয়া|নকল|ভাঙা|ভাঙ্গা|ছেঁড়া|নষ্ট|ভুল\s*(?:প্রোডাক্ট|পণ্য|মাল))/u,
  /\b(?:nosto|vanga|bhanga|chera|thokaisen|thokailen|batpar|vua|bhua|faltu product|vul product|bhul product)\b/i,
  /(?:pai\s*nai|paini|পাইনি|পাই\s*নাই|এখনো\s*পাইনি|ekhono\s*pai\s*nai)/iu,
];

const STOP = new Set(["the", "a", "is", "ki", "ta", "ti", "na", "vai", "bhai", "apu", "plz", "please", "কি", "টা", "ভাই", "আপু"]);

function tokens(text: string): string[] {
  return normalizeNumerals(text.toLowerCase())
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
}

/** Jaccard similarity over content tokens. */
export function similarity(a: string, b: string): number {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

function containsKeyword(text: string, keyword: string): boolean {
  const k = keyword.trim().toLowerCase();
  if (!k) return false;
  const t = text.toLowerCase();
  if (/^[a-z0-9 ]+$/.test(k)) return new RegExp(`\\b${k.replace(/\s+/g, "\\s+")}\\b`, "i").test(t);
  return t.includes(k);
}

export function isExplicitHumanRequest(text: string, extraKeywords: string[] = []): boolean {
  return HUMAN_REQUEST_PATTERNS.some((re) => re.test(text)) || extraKeywords.some((k) => containsKeyword(text, k));
}

export function isRefundOrComplaint(text: string): boolean {
  return COMPLAINT_PATTERNS.some((re) => re.test(text));
}

export interface TranscriptTurn {
  role: "customer" | "ai" | "agent" | "system";
  text: string;
}

/**
 * How many earlier customer messages (each answered by the AI) are near-duplicates of the latest one.
 */
export function repeatedQuestionCount(turns: TranscriptTurn[], threshold = 0.75): number {
  const lastIdx = turns.map((t) => t.role).lastIndexOf("customer");
  if (lastIdx < 0) return 0;
  const last = turns[lastIdx]!.text;
  if (tokens(last).length < 2) return 0;
  let count = 0;
  let answeredSince = false;
  for (let i = lastIdx - 1; i >= 0 && i >= lastIdx - 12; i--) {
    const t = turns[i]!;
    if (t.role === "ai") answeredSince = true;
    if (t.role === "customer" && answeredSince && similarity(t.text, last) >= threshold) count++;
  }
  return count;
}

export interface PreTurnSignal {
  handoff: boolean;
  reason: HandoffReason | null;
}

/** Checks run before calling the model. */
export function preTurnEscalation(turns: TranscriptTurn[], opts: { handoffKeywords: string[]; escalation: EscalationLevel }): PreTurnSignal {
  const last = [...turns].reverse().find((t) => t.role === "customer")?.text ?? "";
  if (!last.trim()) return { handoff: false, reason: null };
  if (isExplicitHumanRequest(last, opts.handoffKeywords)) return { handoff: true, reason: "explicit_human_request" };
  if (isRefundOrComplaint(last)) return { handoff: true, reason: "refund_or_complaint" };
  const repeats = repeatedQuestionCount(turns);
  const repeatLimit = opts.escalation === "autonomous" ? 2 : 1;
  if (repeats >= repeatLimit) return { handoff: true, reason: "repeated_question" };
  return { handoff: false, reason: null };
}

/** Minimum self-reported confidence to send a reply without escalating. */
export function confidenceThreshold(level: EscalationLevel): number {
  switch (level) {
    case "cautious":
      return 0.75;
    case "balanced":
      return 0.6;
    case "autonomous":
      return 0.45;
  }
}
