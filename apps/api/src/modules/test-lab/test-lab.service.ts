import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import {
  TestSessionDetail,
  type CreateTestSessionBody,
  type TestLabMessageBody,
  type TestLabMessageResponse,
  type TestLabTurn,
  type TestSession,
} from "@ecom/contracts";
import { handoffReasonLabel, type AgentMessage, type AgentTurnResult, type AiEngine, type OrderDraft } from "@ecom/ai";
import { AppError, formatBDT, uuidv7, type ApiEnv, type Logger, type UiLocale } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import { REDIS } from "../../redis/redis.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { AI_ENGINE } from "./ai-engine.provider.js";

const SESSION_TTL_SEC = 24 * 3600;
const MAX_TURNS = 200;
const RATE_LIMIT_PER_MIN = 30;
const LOCK_TTL_MS = 90_000;
const ORDER_CONFIRM_PAYLOAD = "TESTLAB_ORDER_CONFIRM";

/** Stored session (Redis JSON). Validated on read with the contracts schema. */
type StoredSession = TestSessionDetail;

/**
 * Sandbox chat as a customer. Runs the real agent turn (tools, verifier, escalation) against the workspace's live
 * catalog/knowledge/settings, but never writes conversations/orders and never sends anything to Meta.
 * Sessions are per workspace in Redis for ~24h.
 */
@Injectable()
export class TestLabService {
  constructor(
    private readonly tenant: TenantContext,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(AI_ENGINE) private readonly ai: AiEngine,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  private key(sessionId: string): string {
    return `${this.env.REDIS_PREFIX}:testlab:${this.tenant.workspaceId}:${sessionId}`;
  }

  private locale(): UiLocale {
    return this.tenant.request.user?.locale === "en" ? "en" : "bn";
  }

  async create(body: CreateTestSessionBody): Promise<TestSession> {
    const session: StoredSession = { id: randomBytes(12).toString("base64url"), channel: body.channel, createdAt: new Date().toISOString(), turns: [] };
    await this.redis.set(this.key(session.id), JSON.stringify(session), "EX", SESSION_TTL_SEC);
    return { id: session.id, channel: session.channel, createdAt: session.createdAt };
  }

  async get(sessionId: string): Promise<TestSessionDetail> {
    return this.load(sessionId);
  }

  async remove(sessionId: string): Promise<{ ok: true }> {
    const deleted = await this.redis.del(this.key(sessionId));
    if (!deleted) throw AppError.notFound("Test session", sessionId);
    return { ok: true };
  }

  async send(sessionId: string, body: TestLabMessageBody): Promise<TestLabMessageResponse> {
    const text = body.text?.trim();
    const payload = body.postbackPayload?.trim();
    if (!text && !payload) throw AppError.validation({ text: ["Provide text or postbackPayload"] });

    await this.rateLimit();
    const lockKey = `${this.key(sessionId)}:lock`;
    const locked = await this.redis.set(lockKey, "1", "PX", LOCK_TTL_MS, "NX");
    if (!locked) throw AppError.conflict("A reply is already being generated for this session");
    try {
      const session = await this.load(sessionId);
      if (session.turns.length >= MAX_TURNS) throw new AppError("PRECONDITION_FAILED", "Test session is full; start a new session");

      const locale = this.locale();
      const now = () => new Date().toISOString();
      const customerTurn: TestLabTurn = {
        id: uuidv7(),
        role: "customer",
        text: text ?? this.postbackTitle(session, payload!) ?? payload!,
        quickReplies: [],
        products: [],
        debug: null,
        createdAt: now(),
      };
      const newTurns: TestLabTurn[] = [customerTurn];

      if (payload === ORDER_CONFIRM_PAYLOAD) {
        newTurns.push(
          this.systemTurn(
            locale === "bn"
              ? "✅ লাইভ চ্যাটে এখানে অর্ডারটি কনফার্ম হতো এবং অর্ডার লিস্টে যোগ হতো। টেস্ট ল্যাবে কোনো অর্ডার সেভ হয় না।"
              : "✅ In a live chat the order would be confirmed here and added to Orders. Test Lab never saves orders.",
          ),
        );
      } else {
        const history = [...session.turns, customerTurn];
        let result: AgentTurnResult;
        try {
          result = await this.ai.runAgentTurn({
            workspaceId: this.tenant.workspaceId,
            conversationId: null,
            channel: session.channel,
            messages: toAgentMessages(history),
            mode: "test_lab",
          });
        } catch (err) {
          this.log.error({ err: (err as Error).message, sessionId }, "test lab turn failed");
          throw new AppError("AI_UNAVAILABLE", "The AI could not answer right now", { cause: err });
        }
        newTurns.push(...this.resultTurns(result, locale));
      }

      session.turns.push(...newTurns);
      await this.redis.set(this.key(sessionId), JSON.stringify(session), "KEEPTTL");
      return { turns: newTurns };
    } finally {
      await this.redis.del(lockKey).catch(() => undefined);
    }
  }

  /* ---------------------------------------------------------------------------------------------------------- */

  private async load(sessionId: string): Promise<StoredSession> {
    const raw = await this.redis.get(this.key(sessionId));
    if (!raw) throw AppError.notFound("Test session", sessionId);
    const parsed = TestSessionDetail.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      this.log.warn({ sessionId }, "corrupt test lab session discarded");
      await this.redis.del(this.key(sessionId));
      throw AppError.notFound("Test session", sessionId);
    }
    return parsed.data;
  }

  private async rateLimit(): Promise<void> {
    const bucket = `${this.env.REDIS_PREFIX}:testlab:rl:${this.tenant.workspaceId}:${Math.floor(Date.now() / 60_000)}`;
    const count = await this.redis.incr(bucket);
    if (count === 1) await this.redis.expire(bucket, 70);
    if (count > RATE_LIMIT_PER_MIN) throw new AppError("RATE_LIMITED", "Too many Test Lab messages; wait a minute", { details: { limitPerMinute: RATE_LIMIT_PER_MIN } });
  }

  /** Shows the quick-reply title the tester tapped instead of its payload. */
  private postbackTitle(session: StoredSession, payload: string): string | null {
    for (let i = session.turns.length - 1; i >= 0; i--) {
      const qr = session.turns[i]!.quickReplies.find((q) => q.payload === payload);
      if (qr) return qr.title;
    }
    return null;
  }

  private systemTurn(text: string, quickReplies: TestLabTurn["quickReplies"] = []): TestLabTurn {
    return { id: uuidv7(), role: "system", text, quickReplies, products: [], debug: null, createdAt: new Date().toISOString() };
  }

  private resultTurns(r: AgentTurnResult, locale: UiLocale): TestLabTurn[] {
    const turns: TestLabTurn[] = [];
    if (r.status === "skipped") {
      turns.push(this.systemTurn(locale === "bn" ? `AI উত্তর দেয়নি (${r.skipReason}).` : `The AI did not reply (${r.skipReason}).`));
      return turns;
    }
    if (r.reply) {
      turns.push({
        id: uuidv7(),
        role: "ai",
        text: r.reply.text,
        quickReplies: r.reply.quickReplies,
        products: r.reply.products,
        debug: {
          model: r.debug.model ?? "none",
          confidence: r.debug.confidence,
          needsHuman: r.handoff !== null,
          handoffReason: r.handoff?.reason ?? null,
          toolCalls: r.debug.toolCalls.map((t) => ({ name: t.name, args: t.args, ok: t.ok, resultSummary: t.resultSummary, latencyMs: t.latencyMs })),
          sources: r.debug.sources.map((s) => ({ kind: s.kind, id: s.id, title: s.title })),
          verifier: r.debug.verifier,
          latencyMs: r.debug.latencyMs,
          inputTokens: r.debug.inputTokens,
          outputTokens: r.debug.outputTokens,
          detectedLanguage: r.debug.detectedLanguage,
          regenerated: r.debug.regenerated,
          escalatedToPro: r.debug.escalatedToPro,
          register: r.debug.register,
          attempts: r.debug.attempts,
        },
        createdAt: new Date().toISOString(),
      });
    }
    if (r.handoff?.reason === "ai_unavailable") {
      // No model was even attempted: the server has no AI provider key (OPENAI_API_KEY / ANTHROPIC_API_KEY / ...).
      const noProvider = r.debug.attempts.length === 0;
      turns.push(
        this.systemTurn(
          noProvider
            ? locale === "bn"
              ? "⚠️ সার্ভারে কোনো AI প্রোভাইডার কী সেট করা নেই (OPENAI_API_KEY)। প্ল্যাটফর্ম অ্যাডমিনকে জানান। লাইভ চ্যাটে কাস্টমার উপরের মেসেজটি পেতেন এবং চ্যাটটি টিমের কাছে যেত।"
              : "⚠️ No AI provider key is configured on the server (OPENAI_API_KEY). Ask the platform admin. In a live chat the customer would get the message above and the chat would go to your team."
            : locale === "bn"
              ? `⚠️ AI মডেলগুলো এই মুহূর্তে সাড়া দিচ্ছে না (${r.debug.attempts.map((a) => a.model).join(", ")})। একটু পরে আবার চেষ্টা করুন।`
              : `⚠️ The AI models did not respond (${r.debug.attempts.map((a) => a.model).join(", ")}). Try again in a moment.`,
        ),
      );
    }
    if (r.orderDraft) turns.push(this.orderDraftTurn(r.orderDraft, locale));
    if (r.handoff) {
      const label = handoffReasonLabel(r.handoff.reason);
      const head = locale === "bn" ? `🙋 মানুষের কাছে হ্যান্ডঅফ: ${label}` : `🙋 Handed over to a human: ${r.handoff.reason.replaceAll("_", " ")}`;
      const parts = [head, r.handoff.summary];
      if (r.handoff.suggestedReply) parts.push(`${locale === "bn" ? "প্রস্তাবিত উত্তর" : "Suggested reply"}: ${r.handoff.suggestedReply}`);
      turns.push(this.systemTurn(parts.join("\n\n")));
    }
    return turns;
  }

  private orderDraftTurn(d: OrderDraft, locale: UiLocale): TestLabTurn {
    const bn = locale === "bn";
    const lines = [bn ? "🧾 অর্ডার ড্রাফট (টেস্ট ল্যাব, সেভ হয়নি)" : "🧾 Order draft (Test Lab, not saved)"];
    for (const i of d.items) {
      lines.push(`• ${i.productName}${i.variantTitle ? ` (${i.variantTitle})` : ""} × ${bn ? toBn(i.quantity) : i.quantity} = ${formatBDT(i.lineTotalMinor, locale)}`);
    }
    lines.push(`${bn ? "ডেলিভারি" : "Delivery"}: ${formatBDT(d.deliveryChargeMinor, locale)}${d.deliveryZone ? ` (${d.deliveryZone.name})` : ""}`);
    lines.push(`${bn ? "মোট (ক্যাশ অন ডেলিভারি)" : "Total (cash on delivery)"}: ${formatBDT(d.totalMinor, locale)}`);
    if (d.missingFields.length) lines.push(`${bn ? "বাকি তথ্য" : "Missing"}: ${d.missingFields.join(", ")}`);
    if (d.stockIssues.length) lines.push(bn ? "⚠️ কিছু আইটেমের স্টক কম" : "⚠️ Some items are short on stock");
    if (d.requiresHumanApproval) lines.push(bn ? "⚠️ বড় অর্ডার: মানুষের অনুমোদন লাগবে" : "⚠️ Large order: needs human approval");
    const quickReplies = d.readyForConfirmation ? [{ title: bn ? "✅ কনফার্ম" : "✅ Confirm", payload: ORDER_CONFIRM_PAYLOAD }] : [];
    return this.systemTurn(lines.join("\n"), quickReplies);
  }
}

function toBn(n: number): string {
  return String(n).replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d)));
}

/** Customer and AI turns become the agent transcript; system (debug) turns are not shown to the model. */
function toAgentMessages(turns: TestLabTurn[]): AgentMessage[] {
  return turns
    .filter((t) => t.role !== "system")
    .map((t) => ({ role: t.role === "customer" ? "customer" : "ai", text: t.text, at: t.createdAt }));
}

