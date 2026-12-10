import { generateText, Output, stepCountIs, type ModelMessage, type ToolSet } from "ai";
import type { z } from "zod";
import type { Logger } from "@ecom/shared";
import { CircuitBreaker } from "./circuit-breaker.js";
import { buildModelPolicy, candidatesFor, specKey, type AiConfig, type LlmTask, type ModelPolicy, type ModelSpec, type Tier } from "./config.js";
import { errorMessage, isFallbackError, isOutputError, LlmOutputError, LlmUnavailableError } from "./errors.js";
import { ProviderRegistry } from "./providers.js";
import type { UsagePurpose, UsageRecord, UsageSink } from "./usage.js";

export interface ToolStepTrace {
  toolName: string;
  input: unknown;
  output: unknown;
}

export interface GenerateParams<S extends z.ZodType> {
  workspaceId: string;
  conversationId?: string | null;
  messageId?: string | null;
  task: LlmTask;
  tier: Tier;
  purpose: UsagePurpose;
  system: string;
  messages: ModelMessage[];
  /** Built per attempt so per-attempt tool state can be reset on provider fallback. */
  tools?: (attempt: ModelSpec) => ToolSet;
  /** Max model steps (tool round-trips + final answer). */
  maxSteps?: number;
  /** Structured output schema (validated again after the SDK parse). */
  schema?: S;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  sink: UsageSink;
  signal?: AbortSignal;
  /** Skip these models (e.g. retrying on Pro should not reuse the same model). */
  exclude?: string[];
}

export interface GenerateResult<T> {
  output: T | null;
  text: string;
  model: ModelSpec;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  latencyMs: number;
  steps: number;
  toolCalls: ToolStepTrace[];
  /** Index of this call's usage record in the sink (BufferedUsageSink). */
  usageIndex: number;
  attempts: Array<{ model: string; error: string }>;
}

/**
 * LLMGateway (research/09 §1.3): model policy by task x tier, ordered cross-provider fallback on 429/5xx/timeout,
 * per-model circuit breaker, usage metering (llm_usage with cost from model_prices).
 */
export class LLMGateway {
  readonly policy: ModelPolicy;
  readonly providers: ProviderRegistry;
  readonly breaker: CircuitBreaker;

  constructor(
    readonly cfg: AiConfig,
    private readonly log?: Logger,
    breaker?: CircuitBreaker,
  ) {
    this.policy = buildModelPolicy(cfg);
    this.providers = new ProviderRegistry(cfg);
    this.breaker = breaker ?? new CircuitBreaker();
  }

  /** Candidates for a task/tier, limited to providers with a configured key. */
  candidates(task: LlmTask, tier: Tier, exclude: string[] = []): ModelSpec[] {
    return candidatesFor(this.policy, task, tier).filter((s) => this.providers.hasKey(s.provider) && !exclude.includes(specKey(s)));
  }

  /** The model the given tier would use first (for display/debug). */
  primaryModel(task: LlmTask, tier: Tier): ModelSpec | null {
    return this.candidates(task, tier)[0] ?? null;
  }

  async generate<S extends z.ZodType>(p: GenerateParams<S>): Promise<GenerateResult<z.infer<S>>> {
    const all = this.candidates(p.task, p.tier, p.exclude);
    if (!all.length) throw new LlmUnavailableError("No AI provider is configured (set OPENAI_API_KEY or another provider key)", []);
    // Prefer models whose circuit is closed; if every circuit is open, still try them in order.
    const allowed = all.filter((s) => this.breaker.tryAcquire(specKey(s)));
    const order = allowed.length ? allowed : all;

    const attempts: Array<{ model: string; error: string }> = [];
    for (const spec of order) {
      const key = specKey(spec);
      const started = performance.now();
      const toolCalls: ToolStepTrace[] = [];
      try {
        const tools = p.tools?.(spec);
        const result = await generateText({
          model: this.providers.languageModel(spec),
          system: p.system,
          messages: p.messages,
          ...(tools && Object.keys(tools).length ? { tools, stopWhen: stepCountIs(p.maxSteps ?? 6) } : {}),
          ...(p.schema ? { output: Output.object({ schema: p.schema }) } : {}),
          ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
          ...(p.maxOutputTokens ? { maxOutputTokens: p.maxOutputTokens } : {}),
          maxRetries: 1,
          timeout: p.timeoutMs ?? this.cfg.AI_REQUEST_TIMEOUT_MS,
          ...(p.signal ? { abortSignal: p.signal } : {}),
        });
        const latencyMs = Math.round(performance.now() - started);
        for (const step of result.steps) {
          for (const tr of step.toolResults) toolCalls.push({ toolName: tr.toolName, input: tr.input, output: tr.output });
        }
        const usage = result.totalUsage;
        const rec: UsageRecord = {
          workspaceId: p.workspaceId,
          conversationId: p.conversationId ?? null,
          messageId: p.messageId ?? null,
          purpose: p.purpose,
          provider: spec.provider,
          model: spec.model,
          inputTokens: usage.inputTokens ?? 0,
          outputTokens: usage.outputTokens ?? 0,
          cachedInputTokens: usage.inputTokenDetails?.cacheReadTokens ?? 0,
          audioSeconds: 0,
          latencyMs,
          success: true,
        };
        const usageIndex = await this.pushUsage(p.sink, rec);
        this.breaker.recordSuccess(key);

        let output: z.infer<S> | null = null;
        if (p.schema) {
          let raw: unknown;
          try {
            raw = result.output;
          } catch (outErr) {
            throw new LlmOutputError(errorMessage(outErr), key);
          }
          const parsed = p.schema.safeParse(raw);
          if (!parsed.success) throw new LlmOutputError(`Structured output failed validation: ${parsed.error.message.slice(0, 300)}`, key);
          output = parsed.data;
        }
        return {
          output,
          text: result.text,
          model: spec,
          inputTokens: rec.inputTokens,
          outputTokens: rec.outputTokens,
          cachedInputTokens: rec.cachedInputTokens,
          latencyMs,
          steps: result.steps.length,
          toolCalls,
          usageIndex,
          attempts,
        };
      } catch (err) {
        if (err instanceof LlmOutputError) throw err;
        const latencyMs = Math.round(performance.now() - started);
        const message = errorMessage(err);
        if (isOutputError(err)) {
          // Provider worked; the answer was unusable. Meter the call and let the caller escalate.
          this.breaker.recordSuccess(key);
          await this.pushUsage(p.sink, this.failureRecord(p, spec, latencyMs, message));
          throw new LlmOutputError(message, key);
        }
        await this.pushUsage(p.sink, this.failureRecord(p, spec, latencyMs, message));
        attempts.push({ model: key, error: message });
        if (!isFallbackError(err)) throw err;
        this.breaker.recordFailure(key);
        this.log?.warn({ model: key, err: message, task: p.task }, "LLM call failed; trying next candidate");
      }
    }
    throw new LlmUnavailableError(`All AI models failed (${attempts.map((a) => a.model).join(", ")})`, attempts);
  }

  private failureRecord(p: GenerateParams<z.ZodType>, spec: ModelSpec, latencyMs: number, error: string): UsageRecord {
    return {
      workspaceId: p.workspaceId,
      conversationId: p.conversationId ?? null,
      messageId: p.messageId ?? null,
      purpose: p.purpose,
      provider: spec.provider,
      model: spec.model,
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      audioSeconds: 0,
      latencyMs,
      success: false,
      error,
    };
  }

  private async pushUsage(sink: UsageSink, rec: UsageRecord): Promise<number> {
    const before = "records" in sink && Array.isArray((sink as { records: unknown[] }).records) ? (sink as { records: unknown[] }).records.length : -1;
    await sink.record(rec);
    return before;
  }
}
