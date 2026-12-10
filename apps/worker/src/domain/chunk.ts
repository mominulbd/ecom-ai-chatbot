/**
 * Text chunking for RAG (research/09 §2.3): paragraph- then sentence-aware splitting with overlap.
 * Bangla sentence enders (।, ॥) are treated like ". ! ?". Pure functions (unit tested).
 */

export interface Chunk {
  index: number;
  content: string;
  tokenCount: number;
  metadata: Record<string, unknown>;
}

export interface ChunkOptions {
  /** Target max characters per chunk. */
  maxChars?: number;
  /** Characters carried over from the previous chunk. */
  overlapChars?: number;
  /** Chunks shorter than this are merged into the previous one. */
  minChars?: number;
}

const DEFAULTS = { maxChars: 1_200, overlapChars: 150, minChars: 80 };

/** Rough token estimate: Bangla script tokenizes denser than Latin. */
export function estimateTokens(text: string): number {
  const bangla = (text.match(/[ঀ-৿]/g) ?? []).length;
  const other = text.length - bangla;
  return Math.max(1, Math.ceil(bangla / 2 + other / 4));
}

export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ {2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitSentences(paragraph: string): string[] {
  return paragraph
    .split(/(?<=[.!?।॥])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Hard-splits a piece longer than max at the last space (or exactly at max). */
function hardSplit(piece: string, max: number): string[] {
  const out: string[] = [];
  let rest = piece;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut < max * 0.5) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export function chunkText(text: string, opts: ChunkOptions = {}, baseMetadata: Record<string, unknown> = {}): Chunk[] {
  const { maxChars, overlapChars, minChars } = { ...DEFAULTS, ...opts };
  const clean = normalizeWhitespace(text);
  if (!clean) return [];

  const units: string[] = [];
  for (const para of clean.split(/\n\s*\n/)) {
    const p = para.replace(/\n/g, " ").trim();
    if (!p) continue;
    if (p.length <= maxChars) {
      units.push(p);
      continue;
    }
    for (const s of splitSentences(p)) units.push(...hardSplit(s, maxChars));
  }

  const chunks: string[] = [];
  let current = "";
  for (const u of units) {
    if (!current) {
      current = u;
      continue;
    }
    if (current.length + 1 + u.length <= maxChars) {
      current = `${current}\n${u}`;
    } else {
      chunks.push(current);
      const tail = overlapChars > 0 ? current.slice(-overlapChars) : "";
      const tailStart = tail.indexOf(" ");
      const overlap = tailStart >= 0 ? tail.slice(tailStart + 1) : "";
      current = overlap && overlap.length + 1 + u.length <= maxChars ? `${overlap} ${u}` : u;
    }
  }
  if (current) {
    const last = chunks[chunks.length - 1];
    if (last !== undefined && current.length < minChars && last.length + 1 + current.length <= maxChars) chunks[chunks.length - 1] = `${last}\n${current}`;
    else chunks.push(current);
  }

  return chunks.map((content, index) => ({ index, content, tokenCount: estimateTokens(content), metadata: { ...baseMetadata } }));
}

/** Chunks a multi-page document, keeping the page number in metadata and a global running index. */
export function chunkPages(pages: string[], opts: ChunkOptions = {}): Chunk[] {
  const out: Chunk[] = [];
  pages.forEach((page, i) => {
    for (const c of chunkText(page, opts, { page: i + 1 })) out.push({ ...c, index: out.length });
  });
  return out;
}

/** Q&A item -> one retrieval chunk. */
export function qaChunkContent(question: string, answer: string): string {
  return `প্রশ্ন / Q: ${question.trim()}\nউত্তর / A: ${answer.trim()}`;
}
