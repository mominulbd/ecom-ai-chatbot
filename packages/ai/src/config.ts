import type { z } from "zod";
import type { aiEnv } from "@ecom/shared";

/** The AI subset of the app environment (apiEnvSchema / workerEnvSchema both include it). */
export type AiConfig = z.infer<typeof aiEnv>;

export type ProviderId = "openai" | "anthropic" | "google";
const PROVIDERS: readonly ProviderId[] = ["openai", "anthropic", "google"];

/** A concrete model: "openai:gpt-5-mini" -> { provider: "openai", model: "gpt-5-mini" }. */
export interface ModelSpec {
  provider: ProviderId;
  model: string;
}

export const specKey = (s: ModelSpec): string => `${s.provider}:${s.model}`;

/**
 * Parses one "provider:model" id. A bare model id uses `defaultProvider`.
 * Throws on unknown providers so misconfiguration fails at startup, not mid-conversation.
 */
export function parseModelSpec(value: string, defaultProvider: ProviderId = "openai"): ModelSpec {
  const raw = value.trim();
  const idx = raw.indexOf(":");
  if (idx === -1) return { provider: defaultProvider, model: raw };
  const provider = raw.slice(0, idx).trim().toLowerCase();
  const model = raw.slice(idx + 1).trim();
  if (!PROVIDERS.includes(provider as ProviderId)) throw new Error(`Unknown AI provider "${provider}" in model id "${value}"`);
  if (!model) throw new Error(`Empty model name in model id "${value}"`);
  return { provider: provider as ProviderId, model };
}

/** Parses a comma-separated list of model ids ("openai:gpt-5-mini, anthropic:claude-haiku-4-5"). */
export function parseModelList(value: string, defaultProvider: ProviderId = "openai"): ModelSpec[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => parseModelSpec(s, defaultProvider));
}

/** What the call is for. Drives the model policy (task x tier). */
export type LlmTask = "reply" | "comment" | "classify" | "summarize";
export type Tier = "standard" | "pro";

export interface ModelPolicy {
  standard: ModelSpec[];
  pro: ModelSpec[];
  small: ModelSpec[];
  fallback: ModelSpec[];
  embedding: ModelSpec;
  transcribe: ModelSpec;
}

/**
 * Model ids are env driven (defaults in packages/shared/src/env.ts, per research/09 §1):
 *   AI_MODEL_STANDARD / AI_MODEL_PRO / AI_MODEL_SMALL / AI_MODEL_FALLBACK accept one id or a comma-separated
 *   ordered list. AI_MODEL_FALLBACK is appended to every chain (cross-provider fallback).
 */
export function buildModelPolicy(cfg: AiConfig): ModelPolicy {
  const dp = cfg.AI_DEFAULT_PROVIDER;
  return {
    standard: parseModelList(cfg.AI_MODEL_STANDARD, dp),
    pro: parseModelList(cfg.AI_MODEL_PRO, dp),
    small: parseModelList(cfg.AI_MODEL_SMALL, dp),
    fallback: parseModelList(cfg.AI_MODEL_FALLBACK, dp),
    embedding: parseModelSpec(cfg.AI_EMBEDDING_MODEL, dp),
    transcribe: parseModelSpec(cfg.AI_TRANSCRIBE_MODEL, dp),
  };
}

function dedupe(list: ModelSpec[]): ModelSpec[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = specKey(s);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Ordered candidate list for a task x tier:
 *   reply/comment, standard: STANDARD -> FALLBACK
 *   reply/comment, pro:      PRO -> STANDARD -> FALLBACK
 *   classify/summarize:      SMALL -> STANDARD -> FALLBACK
 * Providers without an API key are dropped by the gateway.
 */
export function candidatesFor(policy: ModelPolicy, task: LlmTask, tier: Tier): ModelSpec[] {
  if (task === "classify" || task === "summarize") return dedupe([...policy.small, ...policy.standard, ...policy.fallback]);
  if (tier === "pro") return dedupe([...policy.pro, ...policy.standard, ...policy.fallback]);
  return dedupe([...policy.standard, ...policy.fallback]);
}

export function providerKey(cfg: AiConfig, provider: ProviderId): string {
  switch (provider) {
    case "openai":
      return cfg.OPENAI_API_KEY;
    case "anthropic":
      return cfg.ANTHROPIC_API_KEY;
    case "google":
      return cfg.GOOGLE_GENERATIVE_AI_API_KEY;
  }
}
