import { Inject, Injectable } from "@nestjs/common";
import type { DataDeletionStatusResponse, MetaDataDeletionResponse } from "@ecom/contracts";
import { emptyHealth } from "@ecom/channels";
import { and, auditLogs, channelConnections, contactIdentities, dataDeletionRequests, eq, inArray, isNull, or, sql, withSystem, type Database, type Tx } from "@ecom/db";
import { AppError, parseMetaSignedRequest, randomCode, type ApiEnv, type Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import { DB } from "../../db/db.module.js";
import { RealtimeService } from "../../realtime/realtime.service.js";
import type { RequestContext } from "../../common/request-context.js";

interface SignedRequestPayload {
  user_id?: string | number;
  algorithm?: string;
  issued_at?: number;
  expires?: number;
}

type Source = "meta_callback" | "meta_deauthorize";

/**
 * Meta platform callbacks (App Review requirements), all public and verified by `signed_request`
 * (HMAC-SHA256 with the app secret; the Instagram app secret is accepted for Instagram Login apps):
 *   - Data deletion: wipe tokens of connections authorized by that Meta user, delete contact identities with
 *     that id, record the request, return a status URL + confirmation code.
 *   - Deauthorize: the user removed the app -> their connections need re-authorization.
 * Cross-tenant by nature (Meta user -> any workspace), so it runs with withSystem and writes audit rows per
 * affected workspace.
 */
@Injectable()
export class MetaCallbacksService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
    private readonly realtime: RealtimeService,
  ) {}

  private verify(signedRequest: string): { userId: string; payload: SignedRequestPayload } {
    const secrets = [this.env.META_APP_SECRET, this.env.META_APP_SECRET_PREVIOUS, this.env.INSTAGRAM_APP_SECRET].filter((s): s is string => Boolean(s));
    for (const secret of secrets) {
      const payload = parseMetaSignedRequest<SignedRequestPayload>(signedRequest, secret);
      if (payload) {
        if (payload.algorithm && payload.algorithm.toUpperCase() !== "HMAC-SHA256") break;
        if (payload.user_id === undefined || payload.user_id === null || String(payload.user_id) === "") {
          throw AppError.badRequest("signed_request has no user_id");
        }
        return { userId: String(payload.user_id), payload };
      }
    }
    throw AppError.badRequest("Invalid signed_request");
  }

  statusUrl(code: string): string {
    const url = new URL("/data-deletion", this.env.APP_URL);
    url.searchParams.set("code", code);
    return url.toString();
  }

  /** Connections authorized by this Meta user (Facebook ASID or Instagram user id). */
  private async affectedConnections(tx: Tx, metaUserId: string) {
    return tx
      .select({
        id: channelConnections.id,
        workspaceId: channelConnections.workspaceId,
        type: channelConnections.type,
        externalId: channelConnections.externalId,
        settings: channelConnections.settings,
      })
      .from(channelConnections)
      .where(
        and(
          isNull(channelConnections.disconnectedAt),
          or(
            sql`${channelConnections.settings}->>'metaUserId' = ${metaUserId}`,
            sql`${channelConnections.settings}->>'appScopedId' = ${metaUserId}`,
            and(eq(channelConnections.type, "instagram"), eq(channelConnections.externalId, metaUserId)),
          ),
        ),
      );
  }

  private async record(tx: Tx, source: Source, userId: string, payload: SignedRequestPayload): Promise<{ id: string; code: string }> {
    const code = randomCode(12, 4);
    const [row] = await tx
      .insert(dataDeletionRequests)
      .values({ source, providerUserId: userId, confirmationCode: code, status: "processing", payload: { ...payload, user_id: userId } })
      .returning({ id: dataDeletionRequests.id });
    if (!row) throw new AppError("INTERNAL", "Could not record the deletion request");
    return { id: row.id, code };
  }

  async dataDeletion(signedRequest: string, ctx: RequestContext): Promise<MetaDataDeletionResponse> {
    const { userId, payload } = this.verify(signedRequest);
    const { id, code } = await withSystem(this.db, async (tx) => {
      return this.record(tx, "meta_callback", userId, payload);
    });

    try {
      const result = await withSystem(this.db, async (tx) => {
        const now = new Date();
        const affected = await this.affectedConnections(tx, userId);
        if (affected.length > 0) {
          for (const c of affected) {
            const { encryptedPin: _pin, ...settings } = (c.settings ?? {}) as Record<string, unknown>;
            await tx
              .update(channelConnections)
              .set({
                status: "disconnected",
                disconnectedAt: now,
                encryptedToken: null,
                webhookSubscribed: false,
                settings: { ...settings, metaUserId: null, appScopedId: null },
                health: { ...emptyHealth("broken"), checkedAt: now.toISOString() },
                lastError: "Disconnected by a Meta data deletion request",
                lastErrorAt: now,
                updatedAt: now,
              })
              .where(eq(channelConnections.id, c.id));
          }
          await tx.insert(auditLogs).values(
            affected.map((c) => ({
              workspaceId: c.workspaceId,
              actorType: "system" as const,
              action: "channel.disconnected",
              targetType: "channel_connection",
              targetId: c.id,
              reason: "meta_data_deletion",
              diff: { type: c.type, externalId: c.externalId, confirmationCode: code },
              ip: ctx.ip,
              userAgent: ctx.userAgent,
              requestId: ctx.requestId,
            })),
          );
        }
        // Customer identities carrying this id (Instagram-scoped ids) and everything that cascades from them.
        const deletedIdentities = await tx
          .delete(contactIdentities)
          .where(eq(contactIdentities.externalUserId, userId))
          .returning({ id: contactIdentities.id, workspaceId: contactIdentities.workspaceId });
        const workspaceId = affected[0]?.workspaceId ?? deletedIdentities[0]?.workspaceId ?? null;
        await tx
          .update(dataDeletionRequests)
          .set({ status: "completed", completedAt: new Date(), workspaceId })
          .where(eq(dataDeletionRequests.id, id));
        return { connections: affected.length, identities: deletedIdentities.length };
      });
      this.log.info({ requestId: id, ...result }, "meta data deletion completed");
    } catch (err) {
      this.log.error({ err, requestId: id }, "meta data deletion failed");
      await withSystem(this.db, (tx) =>
        tx
          .update(dataDeletionRequests)
          .set({ status: "failed", error: (err as Error).message.slice(0, 500) })
          .where(eq(dataDeletionRequests.id, id)),
      ).catch(() => undefined);
    }
    return { url: this.statusUrl(code), confirmation_code: code };
  }

  async deauthorize(signedRequest: string, ctx: RequestContext): Promise<{ ok: true }> {
    const { userId, payload } = this.verify(signedRequest);
    const changed = await withSystem(this.db, async (tx) => {
      const { id } = await this.record(tx, "meta_deauthorize", userId, payload);
      const now = new Date();
      const affected = await this.affectedConnections(tx, userId);
      if (affected.length > 0) {
        const health = {
          ...emptyHealth("broken"),
          checks: [{ key: "token_valid" as const, status: "fail" as const, messageKey: "channels.health.app_removed", detail: null, checkedAt: now.toISOString() }],
          lastError: "The Meta app was removed by the user",
          lastErrorAt: now.toISOString(),
          checkedAt: now.toISOString(),
        };
        await tx
          .update(channelConnections)
          .set({ status: "needs_reauth", encryptedToken: null, webhookSubscribed: false, health, lastError: health.lastError, lastErrorAt: now, updatedAt: now })
          .where(inArray(channelConnections.id, affected.map((c) => c.id)));
        await tx.insert(auditLogs).values(
          affected.map((c) => ({
            workspaceId: c.workspaceId,
            actorType: "system" as const,
            action: "channel.deauthorized",
            targetType: "channel_connection",
            targetId: c.id,
            reason: "meta_deauthorize",
            diff: { type: c.type, externalId: c.externalId },
            ip: ctx.ip,
            userAgent: ctx.userAgent,
            requestId: ctx.requestId,
          })),
        );
        for (const c of affected) {
          await this.realtime.outbox(tx, c.workspaceId, [{ to: "inbox", event: { type: "channel.health_changed", payload: { channelId: c.id, health } } }]);
        }
      }
      await tx
        .update(dataDeletionRequests)
        .set({ status: "completed", completedAt: now, workspaceId: affected[0]?.workspaceId ?? null })
        .where(eq(dataDeletionRequests.id, id));
      return affected.length;
    });
    this.log.info({ connections: changed }, "meta deauthorize processed");
    return { ok: true };
  }

  async status(code: string): Promise<DataDeletionStatusResponse> {
    const [row] = await this.db
      .select({
        confirmationCode: dataDeletionRequests.confirmationCode,
        status: dataDeletionRequests.status,
        createdAt: dataDeletionRequests.createdAt,
        completedAt: dataDeletionRequests.completedAt,
      })
      .from(dataDeletionRequests)
      .where(eq(dataDeletionRequests.confirmationCode, code.trim().toUpperCase()))
      .limit(1);
    if (!row) throw AppError.notFound("Data deletion request");
    return {
      confirmationCode: row.confirmationCode,
      status: row.status,
      requestedAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }
}
