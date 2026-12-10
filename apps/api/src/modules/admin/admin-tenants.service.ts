import { Inject, Injectable } from "@nestjs/common";
import {
  AdminTenantDetail,
  BusinessType,
  ChannelType,
  HealthLevel,
  type AdminOverview,
  type AdminTenantListItem,
  type AdminTenantListQuery,
  type AdminTenantPage,
} from "@ecom/contracts";
import {
  and,
  asc,
  channelConnections,
  eq,
  featureFlagOverrides,
  featureFlags,
  isNull,
  members,
  sql,
  users,
  workspaces,
  type Tx,
} from "@ecom/db";
import { AppError, dhakaDate, type ApiEnv } from "@ecom/shared";
import { API_ENV } from "../../config/config.module.js";
import type { RequestContext } from "../../common/request-context.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import {
  CHANNEL_LEVEL_SQL,
  channelHealthOf,
  decodeOffsetCursor,
  dhakaDayStart,
  encodeOffsetCursor,
  isoReq,
  iso,
  likePattern,
  microsToUsd,
  toInt,
  writeAdminAudit,
} from "./admin.util.js";


type TenantRow = {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  plan: string;
  last_active_at: Date | string | null;
  created_at: Date | string;
  member_count: number | string;
  owner: { id: string; name: string; email: string } | null;
  channels: { type: string; level: string }[] | null;
  ai_replies_30d: number | string;
  ai_cost_30d: number | string;
} & Record<string, unknown>;

@Injectable()
export class AdminTenantsService {
  constructor(
    private readonly tenant: TenantContext,
    /** Meta's rolling 7-day cap on WhatsApp Embedded Signups for a Tech Provider (product plan §6.3 #11). */
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  /* --------------------------------- overview -------------------------------- */

  async overview(): Promise<AdminOverview> {
    const today = dhakaDate();
    const todayStart = dhakaDayStart(today);
    const monthStart = dhakaDayStart(`${today.slice(0, 7)}-01`);
    return this.tenant.system(async (tx) => {
      const [t] = await tx.execute<Record<string, unknown>>(sql`
        select
          count(*)::int as total,
          count(*) filter (where w.status = 'active' and w.last_active_at >= now() - interval '7 days')::int as active7d,
          count(*) filter (where w.status = 'suspended')::int as suspended,
          count(*) filter (where w.created_at >= ${todayStart})::int as new_today
        from workspaces w where w.deleted_at is null`);
      const [c] = await tx.execute<Record<string, unknown>>(sql.raw(`
        select
          count(*) filter (where c.disconnected_at is null)::int as total,
          count(*) filter (where c.disconnected_at is null and ${CHANNEL_LEVEL_SQL} = 'broken')::int as broken,
          count(*) filter (where c.disconnected_at is null and ${CHANNEL_LEVEL_SQL} = 'at_risk')::int as at_risk,
          count(*) filter (where c.disconnected_at >= now() - interval '24 hours'
                             or (c.disconnected_at is null and c.status = 'needs_reauth' and c.last_error_at >= now() - interval '24 hours'))::int as disconnects24h,
          count(*) filter (where c.type = 'whatsapp' and c.connected_at >= now() - interval '7 days')::int as wa_signups7d
        from channel_connections c`));
      const [wh] = await tx.execute<Record<string, unknown>>(sql`
        select
          count(*) filter (where status = 'failed' and received_at >= now() - interval '24 hours')::int as failed24h,
          extract(epoch from (now() - min(received_at) filter (where status in ('received', 'processing'))))::float8 as lag_sec
        from webhook_events
        where received_at >= now() - interval '7 days'`);
      const [ai] = await tx.execute<Record<string, unknown>>(sql`
        select
          count(*) filter (where is_reply and created_at >= ${todayStart})::int as replies_today,
          coalesce(sum(cost_usd_micros) filter (where created_at >= ${todayStart}), 0)::bigint as cost_today,
          coalesce(sum(cost_usd_micros), 0)::bigint as cost_month
        from llm_usage where created_at >= ${monthStart}`);
      const lag = wh?.lag_sec;
      return {
        tenants: { total: toInt(t?.total), active7d: toInt(t?.active7d), suspended: toInt(t?.suspended), newToday: toInt(t?.new_today) },
        channels: { total: toInt(c?.total), broken: toInt(c?.broken), atRisk: toInt(c?.at_risk), disconnects24h: toInt(c?.disconnects24h) },
        webhooks: { failed24h: toInt(wh?.failed24h), lagSec: lag === null || lag === undefined ? null : Math.max(0, Number(lag)) },
        ai: { repliesToday: toInt(ai?.replies_today), costTodayUsd: microsToUsd(ai?.cost_today), costMonthUsd: microsToUsd(ai?.cost_month) },
        whatsappSignups7d: { used: toInt(c?.wa_signups7d), cap: this.env.WHATSAPP_SIGNUP_WEEKLY_CAP },
      };
    });
  }

  /* ---------------------------------- list ----------------------------------- */

  async list(q: AdminTenantListQuery): Promise<AdminTenantPage> {
    const offset = decodeOffsetCursor(q.cursor);
    const conds = [sql`w.deleted_at is null`];
    if (q.status) conds.push(sql`w.status = ${q.status}`);
    if (q.q) {
      const pattern = likePattern(q.q);
      const digits = q.q.replace(/[^\d]/g, "");
      conds.push(sql`(
        w.name ilike ${pattern} or w.slug ilike ${pattern}
        or (${digits.length >= 5} and w.phone like ${`%${digits}%`})
        or exists (select 1 from members m join users u on u.id = m.user_id where m.workspace_id = w.id and u.email ilike ${pattern})
        or exists (select 1 from channel_connections c where c.workspace_id = w.id and (c.external_id = ${q.q} or c.external_parent_id = ${q.q} or c.username ilike ${pattern}))
      )`);
    }
    if (q.health) {
      conds.push(
        sql`exists (select 1 from channel_connections c where c.workspace_id = w.id and c.disconnected_at is null and ${sql.raw(CHANNEL_LEVEL_SQL)} = ${q.health})`,
      );
    }
    if (q.hasWhatsapp !== undefined) {
      const ex = sql`exists (select 1 from channel_connections c where c.workspace_id = w.id and c.type = 'whatsapp' and c.disconnected_at is null)`;
      conds.push(q.hasWhatsapp ? ex : sql`not ${ex}`);
    }
    const where = sql.join(conds, sql` and `);
    const order =
      q.sort === "last_active_desc"
        ? sql`w.last_active_at desc nulls last, w.id desc`
        : q.sort === "ai_cost_desc"
          ? sql`ai_cost_30d desc, w.id desc`
          : sql`w.created_at desc, w.id desc`;

    const rows = await this.tenant.system((tx) =>
      tx.execute<TenantRow>(sql`
        select
          w.id, w.name, w.slug, w.status, w.plan, w.last_active_at, w.created_at,
          (select count(*)::int from members m where m.workspace_id = w.id) as member_count,
          (select json_build_object('id', u.id, 'name', u.name, 'email', u.email)
             from members m join users u on u.id = m.user_id
            where m.workspace_id = w.id and m.role = 'owner'
            order by m.created_at asc limit 1) as owner,
          (select coalesce(json_agg(json_build_object('type', c.type, 'level', ${sql.raw(CHANNEL_LEVEL_SQL)}) order by c.type), '[]'::json)
             from channel_connections c where c.workspace_id = w.id and c.disconnected_at is null) as channels,
          coalesce(u30.replies, 0) as ai_replies_30d,
          coalesce(u30.cost, 0) as ai_cost_30d
        from workspaces w
        left join lateral (
          select count(*) filter (where l.is_reply)::int as replies, sum(l.cost_usd_micros)::bigint as cost
            from llm_usage l
           where l.workspace_id = w.id and l.created_at >= now() - interval '30 days'
        ) u30 on true
        where ${where}
        order by ${order}
        limit ${q.limit + 1} offset ${offset}`),
    );

    const items = rows.slice(0, q.limit).map((r) => this.toListItem(r));
    return { items, nextCursor: rows.length > q.limit ? encodeOffsetCursor(offset + q.limit) : null };
  }

  private toListItem(r: TenantRow): AdminTenantListItem {
    return {
      workspaceId: r.id,
      name: r.name,
      slug: r.slug,
      status: r.status,
      plan: r.plan,
      owner: r.owner,
      memberCount: toInt(r.member_count),
      channels: (r.channels ?? []).flatMap((c) => {
        const type = ChannelType.safeParse(c.type);
        const level = HealthLevel.safeParse(c.level);
        return type.success ? [{ type: type.data, level: level.success ? level.data : "at_risk" }] : [];
      }),
      aiReplies30d: toInt(r.ai_replies_30d),
      aiCost30dUsd: microsToUsd(r.ai_cost_30d),
      lastActiveAt: iso(r.last_active_at),
      createdAt: isoReq(r.created_at),
    };
  }

  /* --------------------------------- detail ---------------------------------- */

  /** Tenant detail. Audited (admin read of tenant data). */
  async detail(workspaceId: string, ctx: RequestContext): Promise<AdminTenantDetail> {
    return this.tenant.system(async (tx) => {
      const detail = await this.loadDetail(tx, workspaceId);
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.tenant_viewed",
        targetType: "workspace",
        targetId: workspaceId,
      });
      return detail;
    });
  }

  private async loadDetail(tx: Tx, workspaceId: string): Promise<AdminTenantDetail> {
    const [ws] = await tx.select().from(workspaces).where(and(eq(workspaces.id, workspaceId), isNull(workspaces.deletedAt))).limit(1);
    if (!ws) throw AppError.notFound("Workspace", workspaceId);

    const memberRows = await tx
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        role: members.role,
        lastLoginAt: users.lastLoginAt,
        joinedAt: members.createdAt,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.workspaceId, workspaceId))
      .orderBy(asc(members.createdAt));

    const channelRows = await tx
      .select()
      .from(channelConnections)
      .where(and(eq(channelConnections.workspaceId, workspaceId), isNull(channelConnections.disconnectedAt)))
      .orderBy(asc(channelConnections.type), asc(channelConnections.connectedAt));

    const [usage] = await tx.execute<Record<string, unknown>>(sql`
      select
        (select count(*) filter (where is_reply)::int from llm_usage where workspace_id = ${workspaceId} and created_at >= now() - interval '30 days') as ai_replies,
        (select coalesce(sum(cost_usd_micros), 0)::bigint from llm_usage where workspace_id = ${workspaceId} and created_at >= now() - interval '30 days') as ai_cost,
        (select count(*)::int from conversations where workspace_id = ${workspaceId} and last_message_at >= now() - interval '30 days') as conversations,
        (select count(*)::int from orders where workspace_id = ${workspaceId} and created_at >= now() - interval '30 days' and status <> 'draft') as orders,
        (select count(*)::int from products where workspace_id = ${workspaceId} and deleted_at is null) as products,
        (select count(*)::int from knowledge_items where workspace_id = ${workspaceId})
          + (select count(*)::int from knowledge_documents where workspace_id = ${workspaceId}) as knowledge`);

    const flagRows = await tx
      .select({ key: featureFlags.key, enabled: featureFlags.enabled, override: featureFlagOverrides.enabled })
      .from(featureFlags)
      .leftJoin(featureFlagOverrides, and(eq(featureFlagOverrides.flagKey, featureFlags.key), eq(featureFlagOverrides.workspaceId, workspaceId)))
      .orderBy(asc(featureFlags.key));

    const businessType = BusinessType.safeParse(ws.businessType);
    return AdminTenantDetail.parse({
      workspace: {
        id: ws.id,
        name: ws.name,
        slug: ws.slug,
        status: ws.status,
        plan: ws.plan,
        businessType: businessType.success ? businessType.data : null,
        phone: ws.phone,
        createdAt: ws.createdAt.toISOString(),
        suspendedReason: ws.suspendedReason,
      },
      members: memberRows.map((m) => ({
        ...m,
        lastLoginAt: m.lastLoginAt?.toISOString() ?? null,
        joinedAt: m.joinedAt.toISOString(),
      })),
      channels: channelRows.map((c) => ({
        id: c.id,
        type: c.type,
        status: c.status,
        name: c.name,
        externalId: c.externalId,
        health: channelHealthOf(c),
      })),
      usage: {
        aiReplies30d: toInt(usage?.ai_replies),
        aiCost30dUsd: microsToUsd(usage?.ai_cost),
        conversations30d: toInt(usage?.conversations),
        orders30d: toInt(usage?.orders),
        products: toInt(usage?.products),
        knowledgeItems: toInt(usage?.knowledge),
      },
      flags: flagRows.map((f) => ({ key: f.key, enabled: f.override ?? f.enabled, overridden: f.override !== null })),
    });
  }

  /* ---------------------------- suspend / reactivate --------------------------- */

  async setStatus(workspaceId: string, status: "active" | "suspended", reason: string, ctx: RequestContext): Promise<AdminTenantDetail> {
    return this.tenant.system(async (tx) => {
      const [ws] = await tx
        .select({ id: workspaces.id, status: workspaces.status })
        .from(workspaces)
        .where(and(eq(workspaces.id, workspaceId), isNull(workspaces.deletedAt)))
        .limit(1)
        .for("update");
      if (!ws) throw AppError.notFound("Workspace", workspaceId);
      if (ws.status === status) {
        throw AppError.conflict(status === "suspended" ? "Workspace is already suspended" : "Workspace is already active");
      }
      await tx
        .update(workspaces)
        .set({ status, suspendedReason: status === "suspended" ? reason : null })
        .where(eq(workspaces.id, workspaceId));
      // Tenant-visible: the merchant sees why their workspace was suspended / reactivated.
      await writeAdminAudit(tx, ctx, {
        workspaceId,
        action: status === "suspended" ? "admin.tenant_suspended" : "admin.tenant_reactivated",
        targetType: "workspace",
        targetId: workspaceId,
        reason,
        diff: { before: { status: ws.status }, after: { status } },
      });
      return this.loadDetail(tx, workspaceId);
    });
  }
}
