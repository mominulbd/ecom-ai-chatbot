import { Injectable } from "@nestjs/common";
import type { HomeKpis, KpiRange, KpiValue, SetupChecklist, SetupStepKey } from "@ecom/contracts";
import { and, eq, inArray, sql, tutorials } from "@ecom/db";
import { dhakaDate } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { addDays, dateRange, dhakaDayStart, iso, toInt } from "../admin/admin.util.js";

const RANGE_DAYS: Record<KpiRange, number> = { today: 1, "7d": 7, "30d": 30 };
/** Sparklines always show at least a week, even for the "today" range. */
const MIN_SERIES_DAYS = 7;

/** Steps that are nice to have but not required for the AI to work. */
const OPTIONAL_STEPS = new Set<SetupStepKey>(["connect_instagram", "connect_whatsapp", "invite_team"]);

/** Checklist step -> tutorial slug ("▶ দেখুন কীভাবে"); only returned when that tutorial is published. */
const STEP_TUTORIAL: Partial<Record<SetupStepKey, string>> = {
  create_workspace: "intro-2-minutes",
  connect_facebook: "connect-facebook-page",
  connect_instagram: "connect-instagram",
  connect_whatsapp: "connect-whatsapp-coexistence",
  add_products: "add-products",
  set_delivery_zones: "delivery-zones",
  configure_ai: "ai-persona-test-lab",
  add_knowledge: "ai-persona-test-lab",
  test_in_lab: "ai-persona-test-lab",
  invite_team: "team-inbox",
};

const STEP_ORDER: SetupStepKey[] = [
  "create_workspace",
  "connect_facebook",
  "connect_instagram",
  "connect_whatsapp",
  "add_products",
  "set_delivery_zones",
  "configure_ai",
  "add_knowledge",
  "test_in_lab",
  "invite_team",
];

interface DayConv {
  day: string;
  conversationId: string;
  hasInbound: boolean;
  hasAi: boolean;
  hasAgent: boolean;
  aiMessages: number;
}

function changePct(cur: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function pct(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 1000) / 10;
}

/**
 * Home dashboard (L1): 4 KPI tiles + setup checklist. All queries are workspace-scoped (RLS + explicit filter).
 *
 * Definitions:
 * - conversations: distinct conversations with at least one inbound customer message in the period
 * - aiHandledPct: of those, the share with an AI reply and no human (agent) message in the period
 * - waitingOnHuman: open/pending conversations in human mode whose last message is from the customer
 * - orders: orders created in the period, excluding drafts and cancellations (value = sum of totals)
 */
@Injectable()
export class HomeService {
  constructor(private readonly tenant: TenantContext) {}

  async kpis(range: KpiRange): Promise<HomeKpis> {
    const ws = this.tenant.workspaceId;
    const n = RANGE_DAYS[range];
    const today = dhakaDate();
    const curFrom = addDays(today, -(n - 1));
    const prevFrom = addDays(today, -(2 * n - 1));
    const seriesFrom = addDays(today, -(Math.max(n, MIN_SERIES_DAYS) - 1));
    const windowFrom = prevFrom < seriesFrom ? prevFrom : seriesFrom;
    const windowStart = dhakaDayStart(windowFrom);
    const seriesDays = dateRange(seriesFrom, today);

    return this.tenant.run(async (tx) => {
      // Per (Dhaka day, conversation) activity flags. Goes through conversations (indexed by workspace and
      // last_message_at) to reach messages via msg_conv_sent_idx.
      const convRows = await tx.execute<Record<string, unknown>>(sql`
        select
          to_char((m.sent_at at time zone 'Asia/Dhaka')::date, 'YYYY-MM-DD') as day,
          m.conversation_id,
          bool_or(m.direction = 'inbound') as has_in,
          bool_or(m.sender_type = 'ai') as has_ai,
          bool_or(m.sender_type = 'agent') as has_agent,
          count(*) filter (where m.sender_type = 'ai' and m.direction = 'outbound')::int as ai_msgs
        from conversations c
        join messages m on m.conversation_id = c.id and m.workspace_id = c.workspace_id and m.sent_at >= ${windowStart}
        where c.workspace_id = ${ws} and c.last_message_at >= ${windowStart}
        group by 1, 2`);
      const rows: DayConv[] = convRows.map((r) => ({
        day: String(r.day),
        conversationId: String(r.conversation_id),
        hasInbound: r.has_in === true,
        hasAi: r.has_ai === true,
        hasAgent: r.has_agent === true,
        aiMessages: toInt(r.ai_msgs),
      }));

      const orderRows = await tx.execute<Record<string, unknown>>(sql`
        select
          to_char((o.created_at at time zone 'Asia/Dhaka')::date, 'YYYY-MM-DD') as day,
          count(*)::int as n,
          coalesce(sum(o.total_minor), 0)::bigint as value
        from orders o
        where o.workspace_id = ${ws} and o.created_at >= ${windowStart} and o.status not in ('draft', 'cancelled')
        group by 1`);
      const ordersByDay = new Map(orderRows.map((r) => [String(r.day), { n: toInt(r.n), value: toInt(r.value) }]));

      const [waiting] = await tx.execute<Record<string, unknown>>(sql`
        select count(*)::int as n, min(coalesce(c.last_customer_message_at, c.last_message_at)) as oldest
        from conversations c
        where c.workspace_id = ${ws} and c.status <> 'closed' and c.ai_mode = 'human' and c.last_message_direction = 'inbound'`);

      /* ---- aggregation ---- */
      const periodConv = (from: string, to: string) => {
        const agg = new Map<string, { inbound: boolean; ai: boolean; agent: boolean }>();
        for (const r of rows) {
          if (r.day < from || r.day > to) continue;
          const a = agg.get(r.conversationId) ?? { inbound: false, ai: false, agent: false };
          a.inbound ||= r.hasInbound;
          a.ai ||= r.hasAi;
          a.agent ||= r.hasAgent;
          agg.set(r.conversationId, a);
        }
        let total = 0;
        let aiOnly = 0;
        for (const a of agg.values()) {
          if (!a.inbound) continue;
          total++;
          if (a.ai && !a.agent) aiOnly++;
        }
        return { total, aiPct: pct(aiOnly, total) };
      };
      const periodOrders = (from: string, to: string) => {
        let count = 0;
        let value = 0;
        for (const [day, o] of ordersByDay) {
          if (day < from || day > to) continue;
          count += o.n;
          value += o.value;
        }
        return { count, value };
      };

      const prevTo = addDays(curFrom, -1);
      const cur = periodConv(curFrom, today);
      const prev = periodConv(prevFrom, prevTo);
      const curOrders = periodOrders(curFrom, today);
      const prevOrders = periodOrders(prevFrom, prevTo);
      const daily = seriesDays.map((d) => ({ date: d, conv: periodConv(d, d), orders: periodOrders(d, d) }));

      const conversations: KpiValue = {
        value: cur.total,
        changePct: changePct(cur.total, prev.total),
        series: daily.map((d) => ({ date: d.date, value: d.conv.total })),
      };
      const aiHandledPct: KpiValue = {
        value: cur.aiPct,
        changePct: prev.total === 0 ? null : changePct(cur.aiPct, prev.aiPct),
        series: daily.map((d) => ({ date: d.date, value: d.conv.aiPct })),
      };
      const orders = {
        value: curOrders.count,
        valueMinor: curOrders.value,
        changePct: changePct(curOrders.count, prevOrders.count),
        series: daily.map((d) => ({ date: d.date, value: d.orders.count })),
      };
      const aiRepliesToday = rows.filter((r) => r.day === today).reduce((s, r) => s + r.aiMessages, 0);

      return {
        range,
        conversations,
        aiHandledPct,
        waitingOnHuman: { value: toInt(waiting?.n), oldestWaitingSince: iso(waiting?.oldest) },
        orders,
        aiRepliesToday,
      };
    });
  }

  async setup(): Promise<SetupChecklist> {
    const ws = this.tenant.workspaceId;
    const facts = await this.tenant.run(async (tx) => {
      const [r] = await tx.execute<Record<string, unknown>>(sql`
        select
          exists (select 1 from channel_connections where workspace_id = ${ws} and type = 'messenger' and disconnected_at is null) as facebook,
          exists (select 1 from channel_connections where workspace_id = ${ws} and type = 'instagram' and disconnected_at is null) as instagram,
          exists (select 1 from channel_connections where workspace_id = ${ws} and type = 'whatsapp' and disconnected_at is null) as whatsapp,
          exists (select 1 from products where workspace_id = ${ws} and deleted_at is null) as products,
          exists (select 1 from delivery_zones where workspace_id = ${ws}
                    and (kind = 'district' or updated_at > created_at + interval '1 second')) as zones,
          exists (select 1 from ai_settings where workspace_id = ${ws} and updated_by is not null) as ai,
          (exists (select 1 from knowledge_items where workspace_id = ${ws})
            or exists (select 1 from knowledge_documents where workspace_id = ${ws})) as knowledge,
          exists (select 1 from llm_usage where workspace_id = ${ws} and purpose = 'test_lab') as test_lab,
          ((select count(*) from members where workspace_id = ${ws}) > 1
            or exists (select 1 from invitations where workspace_id = ${ws} and status in ('pending', 'accepted'))) as team`);
      return r ?? {};
    });

    const slugs = [...new Set(Object.values(STEP_TUTORIAL))];
    const published = await this.tenant.run((tx) =>
      tx
        .select({ slug: tutorials.slug })
        .from(tutorials)
        .where(and(eq(tutorials.status, "published"), inArray(tutorials.slug, slugs))),
    );
    const publishedSlugs = new Set(published.map((p) => p.slug));

    const done: Record<SetupStepKey, boolean> = {
      create_workspace: true,
      connect_facebook: facts.facebook === true,
      connect_instagram: facts.instagram === true,
      connect_whatsapp: facts.whatsapp === true,
      add_products: facts.products === true,
      set_delivery_zones: facts.zones === true,
      configure_ai: facts.ai === true,
      add_knowledge: facts.knowledge === true,
      test_in_lab: facts.test_lab === true,
      invite_team: facts.team === true,
    };

    const steps = STEP_ORDER.map((key) => {
      const slug = STEP_TUTORIAL[key];
      return { key, done: done[key], optional: OPTIONAL_STEPS.has(key), tutorialSlug: slug && publishedSlugs.has(slug) ? slug : null };
    });
    return { steps, completed: steps.filter((s) => s.done).length, total: steps.length };
  }
}
