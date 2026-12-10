import { Inject, Injectable } from "@nestjs/common";
import { SignJWT } from "jose";
import { RT_CHANNELS, type AdminEvent, type ConversationEvent, type InboxEvent, type UserEvent } from "@ecom/contracts";
import type { ApiEnv, Logger } from "@ecom/shared";
import type { Tx } from "@ecom/db";
import { API_ENV, APP_LOGGER } from "../config/config.module.js";
import { writeRealtimeOutbox, type RealtimeOutboxItem } from "./outbox.js";

type Distribute<E> = E extends { type: infer T; payload: infer P } ? { type: T; payload: P } : never;
type Input<E> = Distribute<E>;

/**
 * Centrifugo integration:
 * - publish via the server HTTP API (POST {CENTRIFUGO_API_URL}/publish, X-API-Key)
 * - connection + subscription JWTs (HS256, CENTRIFUGO_TOKEN_HMAC_SECRET)
 *
 * Prefer the transactional outbox (outbox_events, relayed by the worker) for events tied to DB writes;
 * direct publish is fine for ephemeral events (typing) and best-effort notifications.
 */
@Injectable()
export class RealtimeService {
  private readonly secret: Uint8Array;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {
    this.secret = new TextEncoder().encode(env.CENTRIFUGO_TOKEN_HMAC_SECRET);
  }

  /** Low-level publish. Never throws (realtime is best effort); returns false on failure. */
  async publish(channel: string, data: unknown): Promise<boolean> {
    try {
      const res = await fetch(`${this.env.CENTRIFUGO_API_URL.replace(/\/$/, "")}/publish`, {
        method: "POST",
        headers: { "content-type": "application/json", "X-API-Key": this.env.CENTRIFUGO_API_KEY },
        body: JSON.stringify({ channel, data }),
        signal: AbortSignal.timeout(3_000),
      });
      if (!res.ok) {
        this.log.warn({ channel, status: res.status }, "centrifugo publish failed");
        return false;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: { code: number; message: string } };
      if (body.error) {
        this.log.warn({ channel, error: body.error }, "centrifugo publish error");
        return false;
      }
      return true;
    } catch (err) {
      this.log.warn({ channel, err: (err as Error).message }, "centrifugo unreachable");
      return false;
    }
  }

  private envelope<E extends { type: string; payload: unknown }>(e: E) {
    return { type: e.type, at: new Date().toISOString(), payload: e.payload };
  }

  publishInbox(workspaceId: string, event: Input<InboxEvent>): Promise<boolean> {
    return this.publish(RT_CHANNELS.inbox(workspaceId), this.envelope(event));
  }
  publishConversation(conversationId: string, event: Input<ConversationEvent>): Promise<boolean> {
    return this.publish(RT_CHANNELS.conversation(conversationId), this.envelope(event));
  }
  publishUser(userId: string, event: Input<UserEvent>): Promise<boolean> {
    return this.publish(RT_CHANNELS.user(userId), this.envelope(event));
  }
  publishAdmin(event: Input<AdminEvent>): Promise<boolean> {
    return this.publish(RT_CHANNELS.admin(), this.envelope(event));
  }

  /**
   * Transactional publish: writes the events to outbox_events inside `tx` (the caller's tenant transaction);
   * the worker "outbox" role relays them to Centrifugo after commit. Use this for every event tied to a DB write.
   */
  outbox(tx: Tx, workspaceId: string, items: RealtimeOutboxItem[]): Promise<void> {
    return writeRealtimeOutbox(tx, workspaceId, items);
  }

  /** Connection token (sub = user id). */
  async connectionToken(userId: string, extra: Record<string, unknown> = {}): Promise<{ token: string; expiresAt: Date }> {
    const expiresAt = new Date(Date.now() + this.env.CENTRIFUGO_TOKEN_TTL_SEC * 1000);
    const token = await new SignJWT({ ...extra })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.secret);
    return { token, expiresAt };
  }

  /** Subscription token for a private channel. Caller must have checked access first. */
  async subscriptionToken(userId: string, channel: string): Promise<{ token: string; expiresAt: Date }> {
    const expiresAt = new Date(Date.now() + this.env.CENTRIFUGO_TOKEN_TTL_SEC * 1000);
    const token = await new SignJWT({ channel })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.secret);
    return { token, expiresAt };
  }
}
