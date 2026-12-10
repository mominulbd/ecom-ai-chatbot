import { transcribe } from "ai";
import { errorMessage } from "./errors.js";
import type { LLMGateway } from "./gateway.js";
import type { UsageSink } from "./usage.js";

export interface TranscribeInput {
  workspaceId: string;
  conversationId?: string | null;
  messageId?: string | null;
  /** Audio bytes (rehosted voice note) or a URL the provider can fetch. */
  audio: Uint8Array | URL;
  /** Known duration (seconds) for metering; falls back to the provider-reported duration. */
  durationSec?: number | null;
  sink: UsageSink;
  signal?: AbortSignal;
}

export interface TranscribeResult {
  text: string;
  language: string | null;
  durationSec: number | null;
  model: string;
}

/** Bangla voice-note transcription (AI_TRANSCRIBE_MODEL, default openai:gpt-4o-mini-transcribe). Metered per audio second. */
export async function transcribeVoiceNote(gateway: LLMGateway, input: TranscribeInput): Promise<TranscribeResult> {
  const spec = gateway.policy.transcribe;
  if (!gateway.providers.hasKey(spec.provider)) throw new Error(`No API key configured for transcription provider "${spec.provider}"`);
  const started = performance.now();
  try {
    const res = await transcribe({
      model: gateway.providers.transcriptionModel(spec),
      audio: input.audio,
      maxRetries: 2,
      providerOptions:
        spec.provider === "openai"
          ? {
              openai: {
                language: "bn",
                prompt: "Bangladeshi customer voice message to an online shop. Bangla, may include English product words and prices in taka.",
              },
            }
          : {},
      ...(input.signal ? { abortSignal: input.signal } : {}),
    });
    const durationSec = res.durationInSeconds ?? input.durationSec ?? null;
    await input.sink.record({
      workspaceId: input.workspaceId,
      conversationId: input.conversationId ?? null,
      messageId: input.messageId ?? null,
      purpose: "transcribe",
      provider: spec.provider,
      model: spec.model,
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      audioSeconds: Math.ceil(durationSec ?? 0),
      latencyMs: Math.round(performance.now() - started),
      success: true,
    });
    return { text: res.text.trim(), language: res.language ?? null, durationSec, model: `${spec.provider}:${spec.model}` };
  } catch (err) {
    await input.sink.record({
      workspaceId: input.workspaceId,
      conversationId: input.conversationId ?? null,
      messageId: input.messageId ?? null,
      purpose: "transcribe",
      provider: spec.provider,
      model: spec.model,
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      audioSeconds: 0,
      latencyMs: Math.round(performance.now() - started),
      success: false,
      error: errorMessage(err),
    });
    throw err;
  }
}
