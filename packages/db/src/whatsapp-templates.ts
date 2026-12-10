/**
 * WhatsApp template persistence shared by the API (create / sync button) and the worker (scheduled sync, webhooks).
 * Callers run these inside a tenant transaction (withWorkspace / TenantContext.run).
 */
import { and, eq, inArray, notInArray } from "drizzle-orm";
import {
  WaTemplateQuality,
  templateVariableCounts,
  type WaTemplateCategory,
  type WaTemplateComponents,
  type WaTemplateStatus,
  type WhatsAppTemplate,
} from "@ecom/contracts";
import type { Tx } from "./client.js";
import { channelConnections, users, whatsappTemplates } from "./schema/index.js";

export type WhatsAppTemplateRow = typeof whatsappTemplates.$inferSelect;

/** One template as returned by Meta, already converted to our shape (@ecom/channels fromMetaTemplate). */
export interface SyncedTemplate {
  metaTemplateId: string;
  name: string;
  language: string;
  category: WaTemplateCategory;
  status: WaTemplateStatus;
  rejectedReason: string | null;
  qualityRating: string;
  components: WaTemplateComponents;
}

export function qualityOf(value: string | null | undefined): WhatsAppTemplate["qualityRating"] {
  const parsed = WaTemplateQuality.safeParse(value);
  return parsed.success ? parsed.data : "UNKNOWN";
}

export function toWhatsAppTemplateDto(
  row: WhatsAppTemplateRow,
  channelName: string,
  createdBy: { id: string; name: string } | null = null,
): WhatsAppTemplate {
  const components = row.components;
  return {
    id: row.id,
    channelConnectionId: row.channelConnectionId,
    channelName,
    wabaId: row.wabaId,
    metaTemplateId: row.metaTemplateId,
    name: row.name,
    language: row.language,
    category: row.category,
    status: row.status,
    rejectedReason: row.rejectedReason,
    qualityRating: qualityOf(row.qualityRating),
    components,
    variables: templateVariableCounts(components),
    sendable: row.status === "APPROVED" && (components.unsupported ?? []).length === 0,
    createdBy,
    statusUpdatedAt: row.statusUpdatedAt?.toISOString() ?? null,
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Loads template DTOs (with channel name and creator) for the given ids of one workspace. */
export async function loadWhatsAppTemplateDtos(tx: Tx, workspaceId: string, ids: string[]): Promise<WhatsAppTemplate[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .select({ t: whatsappTemplates, channelName: channelConnections.name, byId: users.id, byName: users.name })
    .from(whatsappTemplates)
    .innerJoin(channelConnections, eq(channelConnections.id, whatsappTemplates.channelConnectionId))
    .leftJoin(users, eq(users.id, whatsappTemplates.createdBy))
    .where(and(eq(whatsappTemplates.workspaceId, workspaceId), inArray(whatsappTemplates.id, ids)));
  return rows.map((r) => toWhatsAppTemplateDto(r.t, r.channelName, r.byId && r.byName ? { id: r.byId, name: r.byName } : null));
}

/** Keeps our own sample media id when Meta returns the same header format (Meta only returns an expiring URL). */
function mergeComponents(local: WaTemplateComponents | null, remote: WaTemplateComponents): WaTemplateComponents {
  const lh = local?.header;
  const rh = remote.header;
  if (lh && rh && lh.format !== "TEXT" && rh.format === lh.format) {
    return { ...remote, header: { ...rh, exampleMediaId: lh.exampleMediaId } };
  }
  return remote;
}

export interface TemplateSyncResult {
  created: number;
  updated: number;
  removed: number;
  /** Rows inserted or changed (for realtime). */
  changedIds: string[];
  removedIds: string[];
}

/**
 * Reconciles one connection's rows with Meta's list for its WABA: upsert by (connection, name, language),
 * delete rows Meta no longer has. Only rows whose fields changed count as "updated".
 */
export async function upsertSyncedTemplates(
  tx: Tx,
  input: { workspaceId: string; channelConnectionId: string; wabaId: string; remote: SyncedTemplate[]; now?: Date },
): Promise<TemplateSyncResult> {
  const now = input.now ?? new Date();
  const ws = input.workspaceId;
  const existing = await tx
    .select()
    .from(whatsappTemplates)
    .where(and(eq(whatsappTemplates.workspaceId, ws), eq(whatsappTemplates.channelConnectionId, input.channelConnectionId)));
  const byKey = new Map(existing.map((r) => [`${r.name}|${r.language}`, r]));
  const result: TemplateSyncResult = { created: 0, updated: 0, removed: 0, changedIds: [], removedIds: [] };
  const seen = new Set<string>();

  for (const t of input.remote) {
    const key = `${t.name}|${t.language}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const row = byKey.get(key);
    const components = mergeComponents(row?.components ?? null, t.components);
    if (!row) {
      const [ins] = await tx
        .insert(whatsappTemplates)
        .values({
          workspaceId: ws,
          channelConnectionId: input.channelConnectionId,
          wabaId: input.wabaId,
          metaTemplateId: t.metaTemplateId,
          name: t.name,
          language: t.language,
          category: t.category,
          status: t.status,
          rejectedReason: t.rejectedReason,
          qualityRating: qualityOf(t.qualityRating),
          components,
          statusUpdatedAt: now,
          lastSyncedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: whatsappTemplates.id });
      if (ins) {
        result.created++;
        result.changedIds.push(ins.id);
      }
      continue;
    }
    const changed =
      row.metaTemplateId !== t.metaTemplateId ||
      row.category !== t.category ||
      row.status !== t.status ||
      (row.rejectedReason ?? null) !== (t.rejectedReason ?? null) ||
      row.qualityRating !== qualityOf(t.qualityRating) ||
      row.wabaId !== input.wabaId ||
      JSON.stringify(row.components) !== JSON.stringify(components);
    await tx
      .update(whatsappTemplates)
      .set({
        lastSyncedAt: now,
        ...(changed
          ? {
              wabaId: input.wabaId,
              metaTemplateId: t.metaTemplateId,
              category: t.category,
              status: t.status,
              rejectedReason: t.rejectedReason,
              qualityRating: qualityOf(t.qualityRating),
              components,
              updatedAt: now,
              ...(row.status !== t.status ? { statusUpdatedAt: now } : {}),
            }
          : {}),
      })
      .where(and(eq(whatsappTemplates.workspaceId, ws), eq(whatsappTemplates.id, row.id)));
    if (changed) {
      result.updated++;
      result.changedIds.push(row.id);
    }
  }

  const keepIds = existing.filter((r) => seen.has(`${r.name}|${r.language}`)).map((r) => r.id);
  const removed = await tx
    .delete(whatsappTemplates)
    .where(
      and(
        eq(whatsappTemplates.workspaceId, ws),
        eq(whatsappTemplates.channelConnectionId, input.channelConnectionId),
        ...(keepIds.length > 0 ? [notInArray(whatsappTemplates.id, keepIds)] : []),
      ),
    )
    .returning({ id: whatsappTemplates.id });
  result.removed = removed.length;
  result.removedIds = removed.map((r) => r.id);
  return result;
}
