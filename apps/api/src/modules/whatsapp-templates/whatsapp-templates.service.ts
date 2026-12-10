import { Inject, Injectable } from "@nestjs/common";
import {
  WA_TEMPLATE_LIMITS,
  type CreateWhatsAppTemplateBody,
  type SyncWhatsAppTemplatesBody,
  type SyncWhatsAppTemplatesResponse,
  type WaTemplateComponents,
  type WhatsAppTemplate,
  type WhatsAppTemplateListQuery,
  type WhatsAppTemplatesResponse,
} from "@ecom/contracts";
import { isMetaApiError, normalizeTemplateCategory, normalizeTemplateStatus, type MetaChannels } from "@ecom/channels";
import {
  and,
  asc,
  auditLogs,
  channelConnections,
  eq,
  ilike,
  isNull,
  loadWhatsAppTemplateDtos,
  mediaAssets,
  upsertSyncedTemplates,
  whatsappTemplates,
  type Tx,
} from "@ecom/db";
import { AppError, type KeyRing, type Logger } from "@ecom/shared";
import { APP_LOGGER, KEY_RING } from "../../config/config.module.js";
import { writeRealtimeOutbox, type RealtimeOutboxItem } from "../../realtime/outbox.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { StorageService } from "../catalog/storage.service.js";
import { decryptToken, type ChannelRow } from "../channels/channel-records.js";
import { META_CHANNELS, meta, rethrowMeta } from "../channels/meta.provider.js";

const MEDIA_KIND_FOR_FORMAT = { IMAGE: "image", VIDEO: "video", DOCUMENT: "file" } as const;

/**
 * WhatsApp message templates: list, create (validate -> Graph -> store PENDING), sync from Meta, delete.
 * Status/quality changes arrive by webhook (worker inbound) and by the scheduler's periodic sync.
 */
@Injectable()
export class WhatsAppTemplatesService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly storage: StorageService,
    @Inject(META_CHANNELS) private readonly metaChannels: MetaChannels,
    @Inject(KEY_RING) private readonly keys: KeyRing,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  async list(q: WhatsAppTemplateListQuery): Promise<WhatsAppTemplatesResponse> {
    const ws = this.tenant.workspaceId;
    const ids = await this.tenant.run(async (tx) => {
      const where = [eq(whatsappTemplates.workspaceId, ws), isNull(channelConnections.disconnectedAt)];
      if (q.channelConnectionId) where.push(eq(whatsappTemplates.channelConnectionId, q.channelConnectionId));
      if (q.status) where.push(eq(whatsappTemplates.status, q.status));
      if (q.sendable) where.push(eq(whatsappTemplates.status, "APPROVED"));
      if (q.category) where.push(eq(whatsappTemplates.category, q.category));
      if (q.q) where.push(ilike(whatsappTemplates.name, `%${q.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`));
      const rows = await tx
        .select({ id: whatsappTemplates.id })
        .from(whatsappTemplates)
        .innerJoin(channelConnections, eq(channelConnections.id, whatsappTemplates.channelConnectionId))
        .where(and(...where))
        .orderBy(asc(whatsappTemplates.name), asc(whatsappTemplates.language))
        .limit(1000);
      return rows.map((r) => r.id);
    });
    const items = await this.tenant.run((tx) => loadWhatsAppTemplateDtos(tx, ws, ids));
    const order = new Map(ids.map((id, i) => [id, i]));
    items.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    return { items: q.sendable ? items.filter((t) => t.sendable) : items };
  }

  async get(templateId: string): Promise<WhatsAppTemplate> {
    const ws = this.tenant.workspaceId;
    const [dto] = await this.tenant.run((tx) => loadWhatsAppTemplateDtos(tx, ws, [templateId]));
    if (!dto) throw AppError.notFound("WhatsAppTemplate", templateId);
    return dto;
  }

  async create(body: CreateWhatsAppTemplateBody): Promise<WhatsAppTemplate> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const conn = await this.loadWhatsAppConnection(body.channelConnectionId);
    const wabaId = conn.externalParentId!;
    const token = this.tokenOf(conn);

    const [dup] = await this.tenant.run((tx) =>
      tx
        .select({ id: whatsappTemplates.id })
        .from(whatsappTemplates)
        .where(
          and(
            eq(whatsappTemplates.workspaceId, ws),
            eq(whatsappTemplates.channelConnectionId, conn.id),
            eq(whatsappTemplates.name, body.name),
            eq(whatsappTemplates.language, body.language),
          ),
        )
        .limit(1),
    );
    if (dup) throw AppError.conflict("A template with this name and language already exists", { reason: "template_exists", templateId: dup.id });

    const components: WaTemplateComponents = body.components;
    let headerHandle: string | null = null;
    if (components.header && components.header.format !== "TEXT") {
      headerHandle = await this.uploadSample(token, conn, components.header.format, components.header.exampleMediaId!);
    }

    const cred = { accessToken: token, externalId: conn.externalId, externalParentId: wabaId };
    const created = await meta(() =>
      this.metaChannels.whatsapp.createTemplate(cred, {
        name: body.name,
        language: body.language,
        category: body.category,
        allowCategoryChange: body.allowCategoryChange,
        components,
        headerHandle,
      }),
    );

    const now = new Date();
    const id = await this.tenant.run(async (tx) => {
      const [row] = await tx
        .insert(whatsappTemplates)
        .values({
          workspaceId: ws,
          channelConnectionId: conn.id,
          wabaId,
          metaTemplateId: created.id,
          name: body.name,
          language: body.language,
          category: created.category ? normalizeTemplateCategory(created.category) : body.category,
          status: normalizeTemplateStatus(created.status) ?? "PENDING",
          components,
          createdBy: ctx.user?.id ?? null,
          statusUpdatedAt: now,
          lastSyncedAt: now,
        })
        .onConflictDoUpdate({
          // A concurrent sync may have inserted the row Meta just created.
          target: [whatsappTemplates.channelConnectionId, whatsappTemplates.name, whatsappTemplates.language],
          set: { metaTemplateId: created.id, components, createdBy: ctx.user?.id ?? null, updatedAt: now },
        })
        .returning({ id: whatsappTemplates.id });
      await this.audit(tx, "whatsapp_template.created", row!.id, {
        channelConnectionId: conn.id,
        name: body.name,
        language: body.language,
        category: body.category,
        metaTemplateId: created.id,
      });
      const [dto] = await loadWhatsAppTemplateDtos(tx, ws, [row!.id]);
      if (dto) await writeRealtimeOutbox(tx, ws, [{ to: "inbox", event: { type: "whatsapp_template.updated", payload: dto } }]);
      return row!.id;
    });
    this.log.info({ templateId: id, metaTemplateId: created.id, channelConnectionId: conn.id }, "whatsapp template submitted");
    return this.get(id);
  }

  async sync(body: SyncWhatsAppTemplatesBody): Promise<SyncWhatsAppTemplatesResponse> {
    const ws = this.tenant.workspaceId;
    const conns = body.channelConnectionId ? [await this.loadWhatsAppConnection(body.channelConnectionId)] : await this.liveWhatsAppConnections();
    const result: SyncWhatsAppTemplatesResponse = { created: 0, updated: 0, removed: 0, failed: [], items: [] };

    for (const conn of conns) {
      let remote;
      try {
        const token = this.tokenOf(conn);
        remote = await this.metaChannels.whatsapp.listAllTemplates({ accessToken: token, externalId: conn.externalId, externalParentId: conn.externalParentId });
      } catch (err) {
        const appErr = isMetaApiError(err) ? err.toAppError() : err instanceof AppError ? err : null;
        if (!appErr) throw err;
        if (body.channelConnectionId) throw appErr;
        result.failed.push({ channelConnectionId: conn.id, code: appErr.code, message: appErr.message });
        continue;
      }
      await this.tenant.run(async (tx) => {
        const r = await upsertSyncedTemplates(tx, { workspaceId: ws, channelConnectionId: conn.id, wabaId: conn.externalParentId!, remote });
        result.created += r.created;
        result.updated += r.updated;
        result.removed += r.removed;
        const changed = await loadWhatsAppTemplateDtos(tx, ws, r.changedIds);
        const events: RealtimeOutboxItem[] = [
          ...changed.map((dto): RealtimeOutboxItem => ({ to: "inbox", event: { type: "whatsapp_template.updated", payload: dto } })),
          ...r.removedIds.map((templateId): RealtimeOutboxItem => ({
            to: "inbox",
            event: { type: "whatsapp_template.removed", payload: { templateId, channelConnectionId: conn.id } },
          })),
        ];
        await writeRealtimeOutbox(tx, ws, events);
      });
    }
    result.items = (await this.list({ channelConnectionId: body.channelConnectionId })).items;
    return result;
  }

  async remove(templateId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    const [row] = await this.tenant.run((tx) =>
      tx
        .select()
        .from(whatsappTemplates)
        .where(and(eq(whatsappTemplates.workspaceId, ws), eq(whatsappTemplates.id, templateId)))
        .limit(1),
    );
    if (!row) throw AppError.notFound("WhatsAppTemplate", templateId);
    const conn = await this.loadWhatsAppConnection(row.channelConnectionId);
    const token = this.tokenOf(conn);
    try {
      await this.metaChannels.whatsapp.deleteTemplate(
        { accessToken: token, externalId: conn.externalId, externalParentId: row.wabaId },
        { name: row.name, metaTemplateId: row.metaTemplateId },
      );
    } catch (err) {
      // Already gone on Meta's side: still remove our row.
      const gone = isMetaApiError(err) && err.kind === "invalid_request" && /not\s*(be\s*)?found|does not exist|no template/i.test(err.message);
      if (!gone) rethrowMeta(err);
    }
    await this.tenant.run(async (tx) => {
      await tx.delete(whatsappTemplates).where(and(eq(whatsappTemplates.workspaceId, ws), eq(whatsappTemplates.id, templateId)));
      await this.audit(tx, "whatsapp_template.deleted", templateId, {
        channelConnectionId: row.channelConnectionId,
        name: row.name,
        language: row.language,
        metaTemplateId: row.metaTemplateId,
      });
      await writeRealtimeOutbox(tx, ws, [
        { to: "inbox", event: { type: "whatsapp_template.removed", payload: { templateId, channelConnectionId: row.channelConnectionId } } },
      ]);
    });
    return { ok: true };
  }

  /* -------------------------------- helpers -------------------------------- */

  private async liveWhatsAppConnections(): Promise<ChannelRow[]> {
    const ws = this.tenant.workspaceId;
    const rows = await this.tenant.run((tx) =>
      tx
        .select()
        .from(channelConnections)
        .where(and(eq(channelConnections.workspaceId, ws), eq(channelConnections.type, "whatsapp"), isNull(channelConnections.disconnectedAt))),
    );
    return rows.filter((r) => r.externalParentId && r.encryptedToken);
  }

  private async loadWhatsAppConnection(channelConnectionId: string): Promise<ChannelRow> {
    const ws = this.tenant.workspaceId;
    const [row] = await this.tenant.run((tx) =>
      tx
        .select()
        .from(channelConnections)
        .where(and(eq(channelConnections.workspaceId, ws), eq(channelConnections.id, channelConnectionId), isNull(channelConnections.disconnectedAt)))
        .limit(1),
    );
    if (!row) throw AppError.notFound("Channel", channelConnectionId);
    if (row.type !== "whatsapp") {
      throw new AppError("PRECONDITION_FAILED", "Templates are only available for WhatsApp connections", { details: { reason: "not_whatsapp" } });
    }
    if (!row.externalParentId) {
      throw new AppError("PRECONDITION_FAILED", "The WhatsApp connection has no WhatsApp Business Account id", { details: { reason: "missing_waba" } });
    }
    if (row.status === "needs_reauth") throw new AppError("CHANNEL_NEEDS_REAUTH", "The channel must be reconnected", { details: { channelConnectionId } });
    return row;
  }

  private tokenOf(row: ChannelRow): string {
    let token: string | null = null;
    try {
      token = decryptToken(this.keys, row);
    } catch {
      token = null;
    }
    if (!token) throw new AppError("CHANNEL_NEEDS_REAUTH", "The channel has no usable access token", { details: { channelConnectionId: row.id } });
    return token;
  }

  /** Uploads our media asset to Meta as the header sample and returns the handle. */
  private async uploadSample(token: string, conn: ChannelRow, format: "IMAGE" | "VIDEO" | "DOCUMENT", mediaId: string): Promise<string> {
    const ws = this.tenant.workspaceId;
    const [asset] = await this.tenant.run((tx) =>
      tx
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, mediaId)))
        .limit(1),
    );
    const field = "components.header.exampleMediaId";
    if (!asset || asset.status !== "ready") throw AppError.validation({ [field]: ["media_not_ready"] }, "The header sample is not uploaded");
    if (asset.kind !== MEDIA_KIND_FOR_FORMAT[format] || (format === "DOCUMENT" && asset.mimeType !== "application/pdf")) {
      throw AppError.validation({ [field]: ["media_format_mismatch"] }, `The header sample must be a ${format.toLowerCase()}`);
    }
    const max = WA_TEMPLATE_LIMITS.headerMediaMaxBytes[format];
    if (asset.sizeBytes > max) throw AppError.validation({ [field]: ["media_too_large"] }, "The header sample is too large");
    let file: { body: Uint8Array; contentType: string | null };
    try {
      file = await this.storage.getBytes(asset.storageKey, max);
    } catch (err) {
      this.log.warn({ mediaId, err: (err as Error).message }, "template sample read failed");
      throw new AppError("SERVICE_UNAVAILABLE", "Could not read the header sample from storage");
    }
    return meta(() =>
      this.metaChannels.whatsapp.uploadTemplateSample(
        { accessToken: token, externalId: conn.externalId, externalParentId: conn.externalParentId },
        { body: file.body, mimeType: asset.mimeType, fileName: asset.fileName ?? `sample-${asset.id}` },
      ),
    );
  }

  private async audit(tx: Tx, action: string, targetId: string, diff: Record<string, unknown>): Promise<void> {
    const ctx = this.tenant.request;
    const impersonationId = ctx.impersonation?.id ?? null;
    await tx.insert(auditLogs).values({
      workspaceId: this.tenant.workspaceId,
      actorType: impersonationId ? "platform_admin" : "user",
      actorUserId: ctx.user?.id ?? null,
      impersonationId,
      action,
      targetType: "whatsapp_template",
      targetId,
      diff,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });
  }
}
