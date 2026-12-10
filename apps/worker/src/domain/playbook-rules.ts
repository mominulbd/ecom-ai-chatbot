/** Pure helpers for playbooks (keyword matching, post scope, templating). */
import type { CommentReplyDmPlaybookConfig } from "@ecom/contracts";
import { toLatinDigits } from "@ecom/shared/format";

export function normalizeForMatch(text: string): string {
  return toLatinDigits(text).normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Empty keyword list = any comment. Case-insensitive, Bangla-digit tolerant substring match. */
export function matchesKeywords(text: string, keywords: string[]): boolean {
  const list = keywords.map(normalizeForMatch).filter(Boolean);
  if (list.length === 0) return true;
  const hay = normalizeForMatch(text);
  return list.some((k) => hay.includes(k));
}

export function inPostScope(postExternalId: string, scope: CommentReplyDmPlaybookConfig["postScope"]): boolean {
  if (scope.type === "all") return true;
  return scope.postIds.includes(postExternalId);
}

/** {{name}} / {{business}} placeholders (tenant content otherwise kept as written). */
export function renderTemplate(template: string, vars: { name?: string | null; business?: string | null }): string {
  return template
    .replace(/\{\{\s*name\s*\}\}/g, (vars.name ?? "").trim())
    .replace(/\{\{\s*business\s*\}\}/g, (vars.business ?? "").trim())
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function pickVariation<T>(items: readonly T[], rand: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(rand() * items.length)] ?? items[0] ?? null;
}
