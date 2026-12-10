/**
 * Channel text limits and splitting. Long AI/agent replies are split on natural boundaries
 * (paragraph > line > sentence (incl. Bangla dari "।") > word) and never inside a surrogate pair / grapheme.
 */
import type { ChannelType } from "@ecom/contracts";

export interface TextLimit {
  /** Max UTF-16 code units... measured as user-perceived characters (code points). */
  maxChars?: number;
  /** Max UTF-8 bytes (Instagram counts bytes: a Bangla letter is 3 bytes). */
  maxBytes?: number;
}

export const CHANNEL_TEXT_LIMITS: Record<ChannelType, TextLimit> = {
  messenger: { maxChars: 2000 },
  instagram: { maxBytes: 1000 },
  whatsapp: { maxChars: 4096 },
  fb_comments: { maxChars: 8000 },
};

/** Quick reply / button title limits. */
export const QUICK_REPLY_LIMITS = {
  messenger: { max: 13, titleChars: 20 },
  instagram: { max: 13, titleChars: 20 },
  /** WA reply buttons (<=3, 20 chars) or list rows (<=10, 24 chars). */
  whatsappButtons: { max: 3, titleChars: 20 },
  whatsappList: { max: 10, titleChars: 24 },
} as const;

const encoder = new TextEncoder();

export function utf8Length(s: string): number {
  return encoder.encode(s).length;
}

function codePoints(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

function fits(s: string, limit: TextLimit): boolean {
  if (limit.maxBytes !== undefined && utf8Length(s) > limit.maxBytes) return false;
  if (limit.maxChars !== undefined && codePoints(s) > limit.maxChars) return false;
  return true;
}

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

function graphemes(s: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(s), (x) => x.segment);
  return Array.from(s);
}

/** Truncates to the limit on a grapheme boundary, appending an ellipsis when cut. */
export function truncateText(text: string, limit: TextLimit, ellipsis = "…"): string {
  if (fits(text, limit)) return text;
  const parts = graphemes(text);
  let out = "";
  for (const g of parts) {
    if (!fits(out + g + ellipsis, limit)) break;
    out += g;
  }
  return out.trimEnd() + ellipsis;
}

const SEPARATORS: RegExp[] = [/\n{2,}/, /\n/, /(?<=[.!?।॥])\s+/, /\s+/];

function splitBy(text: string, limit: TextLimit, level: number): string[] {
  if (fits(text, limit)) return [text];
  const sep = SEPARATORS[level];
  if (!sep) {
    // Hard split on graphemes.
    const chunks: string[] = [];
    let cur = "";
    for (const g of graphemes(text)) {
      if (!fits(cur + g, limit) && cur) {
        chunks.push(cur);
        cur = "";
      }
      cur += g;
    }
    if (cur) chunks.push(cur);
    return chunks;
  }
  const pieces = text.split(sep).filter((p) => p.length > 0);
  if (pieces.length <= 1) return splitBy(text, limit, level + 1);
  const joiner = level === 0 ? "\n\n" : level === 1 ? "\n" : " ";
  const chunks: string[] = [];
  let cur = "";
  for (const piece of pieces) {
    const candidate = cur ? cur + joiner + piece : piece;
    if (fits(candidate, limit)) {
      cur = candidate;
      continue;
    }
    if (cur) chunks.push(cur);
    if (fits(piece, limit)) {
      cur = piece;
    } else {
      const sub = splitBy(piece, limit, level + 1);
      chunks.push(...sub.slice(0, -1));
      cur = sub[sub.length - 1] ?? "";
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** Splits text into chunks that each fit the channel limit. Empty input -> []. */
export function splitText(text: string, limit: TextLimit): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return splitBy(trimmed, limit, 0).map((c) => c.trim()).filter(Boolean);
}

export function splitForChannel(channel: ChannelType, text: string): string[] {
  return splitText(text, CHANNEL_TEXT_LIMITS[channel]);
}

/** Clamps a quick-reply / button title. */
export function clampTitle(title: string, maxChars: number): string {
  return truncateText(title.trim(), { maxChars }, "…");
}
