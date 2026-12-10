import { Injectable } from "@nestjs/common";
import type { SQL } from "drizzle-orm";
import type { ContactIdentity, ContactListItem, ContactPage, MessagingChannel, Tag, UpdateContactBody } from "@ecom/contracts";
import {
  and,
  asc,
  channelConnections,
  contactIdentities,
  contacts,
  conversations,
  conversationTags,
  desc,
  eq,
  ilike,
  isNull,
  ne,
  not,
  or,
  orders,
  sql,
  tags,
  type Tx,
} from "@ecom/db";
import { AppError } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeAudit } from "../inbox/lib/audit.js";
import { COUNTED_ORDER_STATUSES, iso } from "../inbox/lib/conversations.repo.js";
import { decodeCursor, keysetBefore, toPage } from "../inbox/lib/cursor.js";
import { emitConversationChanged } from "../inbox/lib/inbox-events.js";
import { searchPatterns } from "../inbox/lib/search.js";
import type { ContactDetail as ContactDetailExt, ContactListQuery as ContactListQueryExt } from "@ecom/contracts";

const MESSAGING: readonly MessagingChannel[] = ["messenger", "instagram", "whatsapp"];
const countedStatuses = sql.raw(COUNTED_ORDER_STATUSES.map((s) => `'${s}'`).join(","));

/** Sort key of the contacts list (recently active first). */
const contactSortExpr = sql`coalesce(${contacts.lastSeenAt}, ${contacts.createdAt})`;

function aggregates(ws: string) {
  return {
    channels: sql<string[]>`array(select distinct ci.channel_type::text from contact_identities ci where ci.workspace_id = ${ws} and ci.contact_id = ${contacts.id} and ci.channel_type <> 'fb_comments' order by 1)`,
    ordersCount: sql<number>`(select count(*)::int from orders o where o.workspace_id = ${ws} and o.contact_id = ${contacts.id} and o.status in (${countedStatuses}))`,
    totalSpentMinor: sql<string>`(select coalesce(sum(o.total_minor), 0)::bigint from orders o where o.workspace_id = ${ws} and o.contact_id = ${contacts.id} and o.status in (${countedStatuses}))`,
  };
}

type ContactRow = {
  id: string;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  district: string | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  channels: string[];
  ordersCount: number;
  totalSpentMinor: string | number;
  sortKey: string;
};

function toListItem(r: ContactRow): ContactListItem {
  return {
    id: r.id,
    name: r.name,
    avatarUrl: r.avatarUrl,
    phone: r.phone,
    district: r.district,
    channels: (r.channels ?? []).filter((c): c is MessagingChannel => (MESSAGING as readonly string[]).includes(c)),
    ordersCount: Number(r.ordersCount),
    totalSpentMinor: Number(r.totalSpentMinor),
    lastSeenAt: iso(r.lastSeenAt),
    createdAt: r.createdAt.toISOString(),
  };
}

@Injectable()
export class ContactsService {
  constructor(private readonly tenant: TenantContext) {}

  async list(q: ContactListQueryExt): Promise<ContactPage> {
    const ws = this.tenant.workspaceId;
    const where: SQL[] = [eq(contacts.workspaceId, ws), isNull(contacts.deletedAt)];
    const search = searchPatterns(q.q);
    if (search) {
      const ors: SQL[] = [ilike(contacts.displayName, search.text), ilike(contacts.email, search.text)];
      if (search.phone) ors.push(ilike(contacts.phone, search.phone));
      where.push(or(...ors)!);
    }
    if (q.channel) {
      where.push(
        sql`exists (select 1 from ${contactIdentities} where ${contactIdentities.workspaceId} = ${ws} and ${contactIdentities.contactId} = ${contacts.id} and ${contactIdentities.channelType} = ${q.channel})`,
      );
    }
    if (q.hasOrders !== undefined) {
      const hasOrders = sql`exists (select 1 from ${orders} where ${orders.workspaceId} = ${ws} and ${orders.contactId} = ${contacts.id} and ${orders.status} in (${countedStatuses}))`;
      where.push(q.hasOrders ? hasOrders : not(hasOrders));
    }
    if (q.tagId) {
      where.push(
        sql`exists (select 1 from ${conversations} join ${conversationTags} on ${conversationTags.conversationId} = ${conversations.id} where ${conversations.workspaceId} = ${ws} and ${conversations.contactId} = ${contacts.id} and ${conversationTags.tagId} = ${q.tagId})`,
      );
    }
    const pos = decodeCursor(q.cursor);
    if (pos) where.push(keysetBefore(contactSortExpr, contacts.id, pos));

    const rows = await this.tenant.run(
      (tx) =>
        tx
          .select({
            id: contacts.id,
            name: contacts.displayName,
            avatarUrl: contacts.avatarUrl,
            phone: contacts.phone,
            district: contacts.district,
            lastSeenAt: contacts.lastSeenAt,
            createdAt: contacts.createdAt,
            ...aggregates(ws),
            sortKey: sql<string>`(${contactSortExpr})::text`,
          })
          .from(contacts)
          .where(and(...where))
          .orderBy(desc(contactSortExpr), desc(contacts.id))
          .limit(q.limit + 1) as Promise<ContactRow[]>,
    );
    return toPage(rows, q.limit, toListItem);
  }

  async get(contactId: string): Promise<ContactDetailExt> {
    const detail = await this.tenant.run((tx) => this.load(tx, contactId));
    if (!detail) throw AppError.notFound("Contact", contactId);
    return detail;
  }

  async update(contactId: string, body: UpdateContactBody): Promise<ContactDetailExt> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    return this.tenant.run(async (tx) => {
      const [before] = await tx
        .select()
        .from(contacts)
        .where(and(eq(contacts.workspaceId, ws), eq(contacts.id, contactId), isNull(contacts.deletedAt)))
        .limit(1)
        .for("update");
      if (!before) throw AppError.notFound("Contact", contactId);

      const patch: Partial<typeof contacts.$inferInsert> = {};
      if (body.name !== undefined) patch.displayName = body.name;
      if (body.phone !== undefined) patch.phone = body.phone;
      if (body.email !== undefined) patch.email = body.email;
      if (body.address !== undefined) patch.address = body.address || null;
      if (body.district !== undefined) patch.district = body.district;
      if (body.notes !== undefined) patch.notes = body.notes || null;
      const changed = Object.keys(patch).filter((k) => (patch as Record<string, unknown>)[k] !== (before as Record<string, unknown>)[k]);

      if (changed.length > 0) {
        await tx
          .update(contacts)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(contacts.workspaceId, ws), eq(contacts.id, contactId)));
        // PII is not copied into the audit diff; only which fields changed.
        await writeAudit(tx, ws, ctx, { action: "contact.updated", targetType: "contact", targetId: contactId, diff: { fields: changed } });

        // Name / phone / avatar are shown on inbox rows: refresh the contact's active conversations.
        if (changed.includes("displayName") || changed.includes("phone")) {
          const convs = await tx
            .select({ id: conversations.id })
            .from(conversations)
            .where(and(eq(conversations.workspaceId, ws), eq(conversations.contactId, contactId), ne(conversations.status, "closed")))
            .orderBy(desc(conversations.lastMessageAt))
            .limit(20);
          for (const c of convs) await emitConversationChanged(tx, ws, c.id);
        }
      }
      return (await this.load(tx, contactId))!;
    });
  }

  private async load(tx: Tx, contactId: string): Promise<ContactDetailExt | null> {
    const ws = this.tenant.workspaceId;
    const [row] = await tx
      .select({
        id: contacts.id,
        name: contacts.displayName,
        avatarUrl: contacts.avatarUrl,
        phone: contacts.phone,
        district: contacts.district,
        email: contacts.email,
        address: contacts.address,
        notes: contacts.notes,
        lastSeenAt: contacts.lastSeenAt,
        createdAt: contacts.createdAt,
        ...aggregates(ws),
        sortKey: sql<string>`(${contactSortExpr})::text`,
      })
      .from(contacts)
      .where(and(eq(contacts.workspaceId, ws), eq(contacts.id, contactId), isNull(contacts.deletedAt)))
      .limit(1);
    if (!row) return null;

    const [identityRows, convRows, orderRows, tagRows] = await Promise.all([
      tx
        .select({
          id: contactIdentities.id,
          channel: contactIdentities.channelType,
          channelConnectionId: contactIdentities.channelConnectionId,
          channelName: channelConnections.name,
          externalUserId: contactIdentities.externalUserId,
          username: contactIdentities.username,
          lastInboundAt: contactIdentities.lastInboundAt,
        })
        .from(contactIdentities)
        .innerJoin(channelConnections, eq(channelConnections.id, contactIdentities.channelConnectionId))
        .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.contactId, contactId)))
        .orderBy(asc(contactIdentities.createdAt)),
      tx
        .select({ id: conversations.id, channel: conversations.channel, status: conversations.status, lastMessageAt: conversations.lastMessageAt })
        .from(conversations)
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.contactId, contactId)))
        .orderBy(sql`${conversations.lastMessageAt} desc nulls last`, desc(conversations.id))
        .limit(20),
      tx
        .select({ id: orders.id, number: orders.number, status: orders.status, totalMinor: orders.totalMinor, createdAt: orders.createdAt })
        .from(orders)
        .where(and(eq(orders.workspaceId, ws), eq(orders.contactId, contactId)))
        .orderBy(desc(orders.createdAt), desc(orders.id))
        .limit(20),
      tx
        .selectDistinct({ id: tags.id, name: tags.name, color: tags.color, createdAt: tags.createdAt })
        .from(conversationTags)
        .innerJoin(conversations, eq(conversations.id, conversationTags.conversationId))
        .innerJoin(tags, eq(tags.id, conversationTags.tagId))
        .where(and(eq(conversationTags.workspaceId, ws), eq(conversations.workspaceId, ws), eq(conversations.contactId, contactId)))
        .orderBy(asc(tags.name), asc(tags.id), asc(tags.color), asc(tags.createdAt)),
    ]);

    const identities: ContactIdentity[] = identityRows.map((i) => ({
      id: i.id,
      channel: i.channel,
      channelConnectionId: i.channelConnectionId,
      channelName: i.channelName,
      externalUserId: i.externalUserId,
      username: i.username,
      lastInboundAt: iso(i.lastInboundAt),
    }));
    const tagList: Tag[] = tagRows.map((t) => ({ id: t.id, name: t.name, color: t.color, createdAt: t.createdAt.toISOString() }));

    return {
      ...toListItem(row as ContactRow),
      email: row.email,
      address: row.address,
      notes: row.notes,
      identities,
      conversations: convRows
        .filter((c) => (MESSAGING as readonly string[]).includes(c.channel))
        .map((c) => ({ id: c.id, channel: c.channel as MessagingChannel, status: c.status, lastMessageAt: iso(c.lastMessageAt) })),
      recentOrders: orderRows.map((o) => ({ id: o.id, number: o.number, status: o.status, totalMinor: Number(o.totalMinor), createdAt: o.createdAt.toISOString() })),
      tags: tagList,
    };
  }
}
