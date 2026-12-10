import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { AiMessageMeta, AiSettings, ChannelType, ProductCard, QuickReply } from "@ecom/contracts";
import { withWorkspace, type Database } from "@ecom/db";
import type { Logger } from "@ecom/shared";
import { specKey, type ModelSpec, type Tier } from "./config.js";
import { loadConversationContext } from "./context.js";
import { embedTexts } from "./embeddings.js";
import { LlmOutputError, LlmUnavailableError } from "./errors.js";
import { confidenceThreshold, preTurnEscalation, type HandoffReason } from "./escalation.js";
import type { GenerateResult, LLMGateway } from "./gateway.js";
import { resolveReplyLanguage, type DetectedLanguage, type ReplyRegister } from "./language.js";
import { buildModelMessages, buildSystemPrompt, type AgentMessage } from "./prompt.js";
import { loadAiSettings } from "./settings.js";
import { fallbackHandoffSummary, generateHandoffSummary } from "./summary.js";
import { template } from "./templates.js";
import { buildAgentTools } from "./tools/index.js";
import { TurnState, type OrderDraft, type RetrievalSource, type ToolTraceEntry } from "./tools/types.js";
import { BufferedUsageSink, type UsageWriter } from "./usage.js";
import { verifyReply, type VerifierResult } from "./verifier.js";

/** Structured output requested from the model (research/09 §4.5). Constraints are enforced after parsing. */
export const AgentOutput = z.object({
  reply: z.string(),
  confidence: z.number(),
  needs_human: z.boolean(),
  reason: z.string(),
  product_ids: z.array(z.string()),
  quick_replies: z.array(z.string()),
});
export type AgentOutput = z.infer<typeof AgentOutput>;

export interface AgentTurnInput {
  workspaceId: string;
  /** null for the test lab sandbox. */
  conversationId: string | null;
  /** Transcript (oldest first). Loaded from the DB when omitted (conversationId required). */
  messages?: AgentMessage[];
  channel?: ChannelType;
  /** Settings override (defaults to the workspace's ai_settings row). */
  settings?: AiSettings;
  contact?: { name?: string | null; phone?: string | null; district?: string | null; address?: string | null } | null;
  conversationSummary?: string | null;
  /** Prepend the AI disclosure (first AI reply in the conversation). Detected from the DB / transcript when omitted. */
  isFirstAiReply?: boolean;
  /**
   * "test_lab" meters as test_lab, never counts as an AI reply, and runs even when the AI is disabled.
   * "suggest" drafts a reply for a human (comments "AI suggest"): metered by channel, never counted as an AI reply,
   * and runs even when the AI is disabled.
   */
  mode?: "live" | "test_lab" | "suggest";
  triggerMessageId?: string | null;
  signal?: AbortSignal;
  now?: Date;
}

export type AgentTurnStatus = "reply" | "handoff" | "skipped";
export type SkipReason = "ai_disabled" | "channel_disabled" | "comments_disabled" | "no_customer_message" | "conversation_not_found" | "settings_missing";

export interface AgentTurnResult {
  status: AgentTurnStatus;
  skipReason: SkipReason | null;
  /** Message to send to the customer (also set on handoff: the "a person will reply" notice). */
  reply: { text: string; quickReplies: QuickReply[]; products: ProductCard[] } | null;
  /** True when `reply.text` starts with the workspace's AI disclosure. */
  disclosureIncluded: boolean;
  /** Server-computed COD draft; the caller persists it and sends the confirmation card. */
  orderDraft: OrderDraft | null;
  handoff: { reason: HandoffReason; detail: string | null; summary: string; suggestedReply: string | null } | null;
  /** For messages.ai_meta. */
  meta: AiMessageMeta;
  debug: {
    model: string | null;
    tier: Tier;
    confidence: number | null;
    modelReason: string | null;
    toolCalls: ToolTraceEntry[];
    sources: RetrievalSource[];
    verifier: { passed: boolean; issues: string[] };
    latencyMs: number;
    inputTokens: number;
    outputTokens: number;
    detectedLanguage: DetectedLanguage | null;
    register: ReplyRegister;
    attempts: Array<{ model: string; error: string }>;
    regenerated: boolean;
    escalatedToPro: boolean;
  };
}

export interface AgentDeps {
  db: Database;
  gateway: LLMGateway;
  usage: UsageWriter;
  log?: Logger;
}

interface Generation {
  result: GenerateResult<AgentOutput>;
  output: AgentOutput;
  state: TurnState;
  verification: VerifierResult;
}

const MAX_REPLY_CHARS = 1_800;

function cleanReply(text: string, channel: ChannelType): string {
  let t = text.trim().replace(/^(assistant|ai|bot)\s*:\s*/i, "");
  t = channel === "whatsapp" ? t.replace(/\*\*(.+?)\*\*/g, "*$1*") : t.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
  t = t.replace(/^#{1,6}\s+/gm, "");
  if (t.length > MAX_REPLY_CHARS) {
    const cut = t.slice(0, MAX_REPLY_CHARS);
    const lastBreak = Math.max(cut.lastIndexOf("।"), cut.lastIndexOf(". "), cut.lastIndexOf("\n"));
    t = lastBreak > MAX_REPLY_CHARS * 0.6 ? cut.slice(0, lastBreak + 1) : cut;
  }
  return t;
}

function quickReplies(list: string[], channel: ChannelType): QuickReply[] {
  if (channel === "fb_comments") return [];
  const seen = new Set<string>();
  const out: QuickReply[] = [];
  for (const raw of list) {
    const title = raw.trim().slice(0, 20);
    if (!title || seen.has(title)) continue;
    seen.add(title);
    out.push({ title, payload: title });
    if (out.length >= 3) break;
  }
  return out;
}

function lastCustomerTexts(messages: AgentMessage[], n = 5): string[] {
  return messages.filter((m) => m.role === "customer").slice(-n).map((m) => m.text);
}

function emptyMeta(model: string | null): AiMessageMeta {
  return { model: model ?? "none", confidence: null, toolCalls: [], sources: [], verifier: null, latencyMs: null };
}

/**
 * One AI turn: language detection, pre-checks (explicit human / complaint / repeated question), tool-using
 * generation with structured output, post-generation verifier (regenerate once, then safe template + handoff),
 * low-confidence retry on the Pro tier, and handoff summary. Never sends anything: the caller (worker or test lab)
 * persists and delivers the result.
 */
export async function runAgentTurn(deps: AgentDeps, input: AgentTurnInput): Promise<AgentTurnResult> {
  const started = performance.now();
  const now = input.now ?? new Date();
  const mode = input.mode ?? "live";
  const { db, gateway, log } = deps;
  const sink = new BufferedUsageSink(deps.usage);

  // ---- Context ----------------------------------------------------------------------------------------------
  let settings = input.settings ?? null;
  let messages = input.messages ?? null;
  let channel: ChannelType = input.channel ?? "messenger";
  let contact = input.contact ?? null;
  let summary = input.conversationSummary ?? null;
  let isFirstAiReply = input.isFirstAiReply;

  if (!settings || !messages) {
    const loaded = await withWorkspace(db, input.workspaceId, async (tx) => ({
      settings: settings ?? (await loadAiSettings(tx, input.workspaceId)),
      conv: !messages && input.conversationId ? await loadConversationContext(tx, input.workspaceId, input.conversationId) : null,
    }));
    settings = loaded.settings;
    if (!messages) {
      if (!loaded.conv) return skipped(input, "conversation_not_found", channel);
      messages = loaded.conv.messages;
      channel = input.channel ?? loaded.conv.channel;
      contact ??= loaded.conv.contact;
      summary ??= loaded.conv.summary;
      isFirstAiReply ??= loaded.conv.isFirstAiReply;
    }
  }
  if (!settings) return skipped(input, "settings_missing", channel);
  isFirstAiReply ??= !messages.some((m) => m.role === "ai");

  if (mode === "live") {
    if (!settings.enabled) return skipped(input, "ai_disabled", channel);
    if (channel === "fb_comments" ? !settings.commentsEnabled : settings.channels[channel] === false) {
      return skipped(input, channel === "fb_comments" ? "comments_disabled" : "channel_disabled", channel);
    }
  }
  if (!messages.some((m) => m.role === "customer" && m.text.trim())) return skipped(input, "no_customer_message", channel);

  const s = settings;
  const customerTexts = lastCustomerTexts(messages);
  const { register, detected } = resolveReplyLanguage(s.replyLanguage, customerTexts);
  const purpose = mode === "test_lab" ? "test_lab" : channel === "fb_comments" ? "comment" : "reply";
  const task = channel === "fb_comments" ? "comment" : "reply";
  const allowOrders = channel !== "fb_comments";
  const canary = `cnry-${randomBytes(6).toString("hex")}`;
  const attempts: Array<{ model: string; error: string }> = [];
  let regenerated = false;
  let escalatedToPro = false;
  const disclosure = isFirstAiReply && channel !== "fb_comments" ? s.disclosureText.trim() : "";

  const embedQuery = async (text: string) => {
    try {
      const r = await embedTexts(gateway, [text], { workspaceId: input.workspaceId, conversationId: input.conversationId, sink, ...(input.signal ? { signal: input.signal } : {}) });
      const e = r.embeddings[0];
      return e ? { embedding: e, embeddingModel: r.embeddingModel } : null;
    } catch (err) {
      log?.debug({ err: (err as Error).message }, "query embedding unavailable; lexical search only");
      return null;
    }
  };

  // ---- Result builders --------------------------------------------------------------------------------------
  const totals = () => {
    let inputTokens = 0;
    let outputTokens = 0;
    for (const r of sink.records) {
      inputTokens += r.inputTokens;
      outputTokens += r.outputTokens;
    }
    return { inputTokens, outputTokens };
  };

  const finish = async (
    r: Omit<AgentTurnResult, "meta" | "debug" | "disclosureIncluded" | "skipReason">,
    g: Generation | null,
    markReply: boolean,
  ): Promise<AgentTurnResult> => {
    const latencyMs = Math.round(performance.now() - started);
    const { inputTokens, outputTokens } = totals();
    const model = g ? specKey(g.result.model) : null;
    const state = g?.state ?? new TurnState();
    const verifier = g ? { passed: g.verification.passed, issues: g.verification.issues } : { passed: true, issues: [] };
    let reply = r.reply;
    let disclosureIncluded = false;
    if (reply && disclosure && !reply.text.includes(disclosure)) {
      reply = { ...reply, text: `${disclosure}\n\n${reply.text}` };
      disclosureIncluded = true;
    }
    const replyIndex = markReply && mode === "live" && g ? g.result.usageIndex : null;
    await sink.flush(replyIndex !== null && replyIndex >= 0 ? replyIndex : null);
    return {
      ...r,
      reply,
      skipReason: null,
      disclosureIncluded,
      meta: {
        model: model ?? "none",
        confidence: g ? g.output.confidence : null,
        toolCalls: state.trace.map((t) => ({ name: t.name, ok: t.ok })),
        sources: state.sources,
        verifier: g ? verifier : null,
        latencyMs,
      },
      debug: {
        model,
        tier: s.modelTier,
        confidence: g ? g.output.confidence : null,
        modelReason: g ? g.output.reason : null,
        toolCalls: state.trace,
        sources: state.sources,
        verifier,
        latencyMs,
        inputTokens,
        outputTokens,
        detectedLanguage: detected,
        register,
        attempts,
        regenerated,
        escalatedToPro,
      },
    };
  };

  const handoff = async (
    reason: HandoffReason,
    g: Generation | null,
    opts: { detail?: string | null; customerText?: string; keepOrderDraft?: boolean; useLlmSummary?: boolean } = {},
  ): Promise<AgentTurnResult> => {
    const brief =
      opts.useLlmSummary === false
        ? fallbackHandoffSummary(messages!, reason, opts.detail)
        : await generateHandoffSummary(gateway, {
            workspaceId: input.workspaceId,
            conversationId: input.conversationId,
            messages: messages!,
            reason,
            detail: opts.detail ?? null,
            sink,
            ...(log ? { log } : {}),
          });
    const text = opts.customerText ?? template("handoff", register, s.honorific);
    return finish(
      {
        status: "handoff",
        reply: { text, quickReplies: [], products: [] },
        orderDraft: opts.keepOrderDraft ? (g?.state.orderDraft ?? null) : null,
        handoff: { reason, detail: opts.detail ?? null, summary: brief.summary, suggestedReply: brief.suggestedReply },
      },
      g,
      false,
    );
  };

  // ---- Pre-checks ---------------------------------------------------------------------------------------------
  const pre = preTurnEscalation(messages, { handoffKeywords: s.guardrails.handoffKeywords, escalation: s.guardrails.escalation });
  if (pre.handoff && pre.reason) return handoff(pre.reason, null);

  // ---- Generation -----------------------------------------------------------------------------------------------
  const modelMessages = buildModelMessages(messages);

  const generate = async (tier: Tier, correction: string | null, exclude: string[]): Promise<Generation> => {
    const state = new TurnState();
    const system = buildSystemPrompt({
      settings: s,
      channel,
      register,
      now,
      canary,
      allowOrders,
      contact,
      conversationSummary: summary,
      correction,
    });
    const result = await gateway.generate({
      workspaceId: input.workspaceId,
      conversationId: input.conversationId,
      messageId: input.triggerMessageId ?? null,
      task,
      tier,
      purpose,
      system,
      messages: modelMessages,
      tools: () => {
        state.reset();
        return buildAgentTools(
          { db, workspaceId: input.workspaceId, settings: s, channel, state, embedQuery, ...(log ? { log } : {}) },
          { allowOrders },
        );
      },
      maxSteps: 6,
      schema: AgentOutput,
      temperature: 0.3,
      maxOutputTokens: 1_200,
      sink,
      exclude,
      ...(input.signal ? { signal: input.signal } : {}),
    });
    attempts.push(...result.attempts);
    const output = result.output!;
    output.confidence = Math.min(1, Math.max(0, Number.isFinite(output.confidence) ? output.confidence : 0));
    output.reply = cleanReply(output.reply, channel);
    const verification = verifyReply({
      reply: output.reply,
      toolOutputs: state.outputs,
      customerTexts,
      channel,
      hidePricesInComments: s.guardrails.hidePricesInComments,
      canary,
    });
    return { result: result, output, state, verification };
  };

  /** Generate, verify, and regenerate once on verifier failure. Returns the last generation. */
  const generateVerified = async (tier: Tier, exclude: string[]): Promise<Generation> => {
    const first = await generate(tier, null, exclude);
    if (first.verification.passed) return first;
    regenerated = true;
    const correction = [
      "Your previous draft reply failed verification:",
      ...first.verification.issues.map((i) => `- ${i}`),
      "Rewrite it. State prices, delivery charges and stock ONLY exactly as returned by tools in this turn (call them again if needed).",
      "Do not include links that were not returned by tools. In public comment replies do not write prices if told not to.",
      `Previous draft (do not repeat its mistakes):\n"""${first.output.reply.slice(0, 1200)}"""`,
    ].join("\n");
    return generate(tier, correction, exclude);
  };

  let g: Generation;
  const tier: Tier = s.modelTier;
  try {
    try {
      g = await generateVerified(tier, []);
    } catch (err) {
      if (err instanceof LlmOutputError && tier === "standard") {
        escalatedToPro = true;
        g = await generateVerified("pro", [err.model]);
      } else throw err;
    }

    // Low confidence -> one retry on Pro (research/09 §1.5) before handing off.
    const threshold = confidenceThreshold(s.guardrails.escalation);
    if (g.verification.passed && !g.output.needs_human && !g.state.humanRequest && g.output.confidence < threshold && tier === "standard" && !escalatedToPro) {
      escalatedToPro = true;
      try {
        const pro = await generateVerified("pro", [specKey(g.result.model)]);
        if (pro.verification.passed) g = pro;
      } catch (err) {
        log?.warn({ err: (err as Error).message }, "pro-tier retry failed; keeping standard answer");
      }
    }
  } catch (err) {
    if (err instanceof LlmOutputError) return handoff("invalid_output", null, { detail: err.message.slice(0, 200), customerText: template("unavailable", register, s.honorific) });
    if (err instanceof LlmUnavailableError) {
      attempts.push(...err.attempts);
      log?.error({ attempts: err.attempts }, "all AI models unavailable");
      return handoff("ai_unavailable", null, { useLlmSummary: false, customerText: template("unavailable", register, s.honorific) });
    }
    throw err;
  }

  // ---- Decide ---------------------------------------------------------------------------------------------------
  if (!g.verification.passed) {
    return handoff("verifier_failed", g, { detail: g.verification.issues.join("; ").slice(0, 300), customerText: template("priceCheck", register, s.honorific) });
  }

  const modelWantsHuman = g.output.needs_human || !!g.state.humanRequest;
  if (modelWantsHuman) {
    const detail = g.state.humanRequest?.reason ?? g.output.reason ?? null;
    return handoff("model_requested", g, { detail, customerText: g.output.reply.trim() || template("handoff", register, s.honorific), keepOrderDraft: true });
  }

  const threshold = confidenceThreshold(s.guardrails.escalation);
  if (g.output.confidence < threshold) {
    return handoff("low_confidence", g, { detail: `confidence ${g.output.confidence.toFixed(2)}: ${g.output.reason}`.slice(0, 300) });
  }

  const noHits = g.state.retrievalCalls > 0 && g.state.retrievalHits === 0;
  if (noHits && (s.guardrails.escalation === "cautious" || (s.guardrails.escalation === "balanced" && g.output.confidence < 0.7))) {
    return handoff("no_retrieval_hits", g, { detail: g.output.reason.slice(0, 300) });
  }

  const products =
    channel === "fb_comments"
      ? []
      : [...new Set(g.output.product_ids)]
          .map((id) => g.state.products.get(id))
          .filter((p): p is ProductCard => !!p)
          .slice(0, 5);

  const reply = { text: g.output.reply, quickReplies: quickReplies(g.output.quick_replies, channel), products };
  const draft = g.state.orderDraft;

  if (draft?.requiresHumanApproval) {
    // Send the AI's summary, and also bring a human in to approve the large order.
    const brief = await generateHandoffSummary(gateway, {
      workspaceId: input.workspaceId,
      conversationId: input.conversationId,
      messages,
      reason: "order_needs_approval",
      detail: `total ${draft.totalMinor / 100} BDT`,
      sink,
      ...(log ? { log } : {}),
    });
    return finish(
      {
        status: "reply",
        reply,
        orderDraft: draft,
        handoff: { reason: "order_needs_approval", detail: `total ${draft.totalMinor / 100} BDT`, summary: brief.summary, suggestedReply: brief.suggestedReply },
      },
      g,
      true,
    );
  }

  return finish({ status: "reply", reply, orderDraft: draft, handoff: null }, g, true);
}

function skipped(input: AgentTurnInput, reason: SkipReason, channel: ChannelType): AgentTurnResult {
  void channel;
  return {
    status: "skipped",
    skipReason: reason,
    reply: null,
    disclosureIncluded: false,
    orderDraft: null,
    handoff: null,
    meta: emptyMeta(null),
    debug: {
      model: null,
      tier: input.settings?.modelTier ?? "standard",
      confidence: null,
      modelReason: null,
      toolCalls: [],
      sources: [],
      verifier: { passed: true, issues: [] },
      latencyMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      detectedLanguage: null,
      register: "bn",
      attempts: [],
      regenerated: false,
      escalatedToPro: false,
    },
  };
}

export type { ModelSpec };
