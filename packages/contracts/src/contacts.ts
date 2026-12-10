import { z } from "zod";
import { BdPhone, ChannelType, ConversationStatus, Id, IsoDateTime, MessagingChannel, OrderStatus, PageQuery, page } from "./common.js";
import { DistrictCode } from "./geo.js";
import { Tag } from "./inbox.js";

export const ContactIdentity = z.object({
  id: Id,
  channel: ChannelType,
  channelConnectionId: Id,
  channelName: z.string(),
  externalUserId: z.string(),
  username: z.string().nullable(),
  lastInboundAt: IsoDateTime.nullable(),
});
export type ContactIdentity = z.infer<typeof ContactIdentity>;

export const ContactListItem = z.object({
  id: Id,
  name: z.string(),
  avatarUrl: z.string().nullable(),
  phone: z.string().nullable(),
  district: z.string().nullable(),
  channels: z.array(MessagingChannel),
  ordersCount: z.number().int(),
  totalSpentMinor: z.number().int(),
  lastSeenAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type ContactListItem = z.infer<typeof ContactListItem>;

/** GET /contacts */
export const ContactListQuery = PageQuery.extend({
  q: z.string().trim().max(100).optional(),
  channel: MessagingChannel.optional(),
  hasOrders: z.stringbool().optional(),
  /** Contacts with this tag on any of their conversations. */
  tagId: Id.optional(),
});
export type ContactListQuery = z.infer<typeof ContactListQuery>;
export const ContactPage = page(ContactListItem);
export type ContactPage = z.infer<typeof ContactPage>;

export const ContactParams = z.object({ contactId: Id });

export const ContactDetail = ContactListItem.extend({
  email: z.string().nullable(),
  address: z.string().nullable(),
  notes: z.string().nullable(),
  identities: z.array(ContactIdentity),
  conversations: z.array(
    z.object({ id: Id, channel: MessagingChannel, status: ConversationStatus, lastMessageAt: IsoDateTime.nullable() }),
  ),
  recentOrders: z.array(
    z.object({ id: Id, number: z.number().int(), status: OrderStatus, totalMinor: z.number().int(), createdAt: IsoDateTime }),
  ),
  /** Union of the tags on the contact's conversations (read-only in L1). */
  tags: z.array(Tag),
});
export type ContactDetail = z.infer<typeof ContactDetail>;

/** PATCH /contacts/:contactId */
export const UpdateContactBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: BdPhone.nullable().optional(),
  email: z.email().nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  district: DistrictCode.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type UpdateContactBody = z.infer<typeof UpdateContactBody>;
