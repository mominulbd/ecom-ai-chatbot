/**
 * @ecom/ai — AI engine for Ecom AI Chat.
 *
 *   import { createAiEngine } from "@ecom/ai";
 *   const ai = createAiEngine({ db, config: env, logger });
 *   const turn = await ai.runAgentTurn({ workspaceId, conversationId });     // worker: ai.reply
 *   const turn = await ai.runAgentTurn({ workspaceId, conversationId: null, messages, channel, mode: "test_lab" });
 *
 * Exports the LLMGateway (Vercel AI SDK; OpenAI default with Anthropic/Google fallback, circuit breaker, metering),
 * the agent turn loop, tools, prompt builder, verifier, escalation heuristics, language detection, embeddings and
 * voice-note transcription.
 */
export { AiEngine, createAiEngine, type CreateAiEngineOptions } from "./engine.js";
export { runAgentTurn, AgentOutput, type AgentDeps, type AgentTurnInput, type AgentTurnResult, type AgentTurnStatus, type SkipReason } from "./agent.js";
export { LLMGateway, type GenerateParams, type GenerateResult, type ToolStepTrace } from "./gateway.js";
export {
  buildModelPolicy,
  candidatesFor,
  parseModelList,
  parseModelSpec,
  specKey,
  type AiConfig,
  type LlmTask,
  type ModelPolicy,
  type ModelSpec,
  type ProviderId,
  type Tier,
} from "./config.js";
export { CircuitBreaker, type CircuitBreakerOptions } from "./circuit-breaker.js";
export { LlmOutputError, LlmUnavailableError, isFallbackError } from "./errors.js";
export { BufferedUsageSink, PriceBook, UsageWriter, computeCostMicros, type UsagePurpose, type UsageRecord, type UsageSink } from "./usage.js";
export { buildModelMessages, buildSystemPrompt, escapeUntrusted, type AgentMessage, type PromptContext } from "./prompt.js";
export { detectLanguage, resolveReplyLanguage, type DetectedLanguage, type LanguageDetection, type ReplyRegister } from "./language.js";
export { verifyReply, extractMoneyAmounts, extractStockClaims, normalizeNumerals, type VerifierInput, type VerifierResult } from "./verifier.js";
export {
  confidenceThreshold,
  isExplicitHumanRequest,
  isRefundOrComplaint,
  preTurnEscalation,
  repeatedQuestionCount,
  type HandoffReason,
  type TranscriptTurn,
} from "./escalation.js";
export { generateHandoffSummary, summarizeConversation, fallbackHandoffSummary, handoffReasonLabel, type HandoffSummary } from "./summary.js";
export { transcribeVoiceNote, type TranscribeInput, type TranscribeResult } from "./transcribe.js";
export { embedTexts, toVectorLiteral, type EmbedResult } from "./embeddings.js";
export { loadAiSettings, toAiSettings } from "./settings.js";
export { loadConversationContext, contentToText, type ConversationContext } from "./context.js";
export { template } from "./templates.js";
export * from "./tools/index.js";
