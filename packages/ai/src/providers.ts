import { createAnthropic, type AnthropicProvider } from "@ai-sdk/anthropic";
import { createGoogle, type GoogleProvider } from "@ai-sdk/google";
import { createOpenAI, type OpenAIProvider } from "@ai-sdk/openai";
import type { EmbeddingModel, LanguageModel, TranscriptionModel } from "ai";
import { providerKey, type AiConfig, type ModelSpec, type ProviderId } from "./config.js";

/** Lazily-created provider clients keyed by provider id. Keys come from the validated env only. */
export class ProviderRegistry {
  private openai?: OpenAIProvider;
  private anthropic?: AnthropicProvider;
  private google?: GoogleProvider;

  constructor(private readonly cfg: AiConfig) {}

  hasKey(provider: ProviderId): boolean {
    return providerKey(this.cfg, provider).length > 0;
  }

  private openaiClient(): OpenAIProvider {
    this.openai ??= createOpenAI({ apiKey: this.cfg.OPENAI_API_KEY });
    return this.openai;
  }
  private anthropicClient(): AnthropicProvider {
    this.anthropic ??= createAnthropic({ apiKey: this.cfg.ANTHROPIC_API_KEY });
    return this.anthropic;
  }
  private googleClient(): GoogleProvider {
    this.google ??= createGoogle({ apiKey: this.cfg.GOOGLE_GENERATIVE_AI_API_KEY });
    return this.google;
  }

  languageModel(spec: ModelSpec): LanguageModel {
    switch (spec.provider) {
      case "openai":
        return this.openaiClient().languageModel(spec.model);
      case "anthropic":
        return this.anthropicClient().languageModel(spec.model);
      case "google":
        return this.googleClient().languageModel(spec.model);
    }
  }

  embeddingModel(spec: ModelSpec): EmbeddingModel {
    switch (spec.provider) {
      case "openai":
        return this.openaiClient().embeddingModel(spec.model);
      case "google":
        return this.googleClient().embeddingModel(spec.model);
      case "anthropic":
        throw new Error("Anthropic has no embedding models; set AI_EMBEDDING_MODEL to an openai: or google: model");
    }
  }

  transcriptionModel(spec: ModelSpec): TranscriptionModel {
    switch (spec.provider) {
      case "openai":
        return this.openaiClient().transcription(spec.model);
      case "google":
        return this.googleClient().transcription(spec.model);
      case "anthropic":
        throw new Error("Anthropic has no transcription models; set AI_TRANSCRIBE_MODEL to an openai: model");
    }
  }
}
