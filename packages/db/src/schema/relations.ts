import { relations } from "drizzle-orm";
import { accounts, sessions, users } from "./auth.js";
import { auditLogs, impersonationSessions, invitations, members, platformAdmins, workspaces } from "./tenancy.js";
import { channelConnections } from "./channels.js";
import { comments, contactIdentities, contacts, conversationTags, conversations, messages, notes, tags } from "./inbox.js";
import { deliveryZones, mediaAssets, orderEvents, orderItems, orders, productImages, productVariants, products } from "./commerce.js";
import { aiSettings, knowledgeChunks, knowledgeDocuments, knowledgeItems, playbooks } from "./ai.js";
import { featureFlagOverrides, featureFlags } from "./platform.js";

export const usersRelations = relations(users, ({ many, one }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  memberships: many(members),
  platformAdmin: one(platformAdmins, { fields: [users.id], references: [platformAdmins.userId] }),
}));
export const sessionsRelations = relations(sessions, ({ one }) => ({ user: one(users, { fields: [sessions.userId], references: [users.id] }) }));
export const accountsRelations = relations(accounts, ({ one }) => ({ user: one(users, { fields: [accounts.userId], references: [users.id] }) }));
export const platformAdminsRelations = relations(platformAdmins, ({ one }) => ({
  user: one(users, { fields: [platformAdmins.userId], references: [users.id] }),
}));

export const workspacesRelations = relations(workspaces, ({ many, one }) => ({
  members: many(members),
  invitations: many(invitations),
  channels: many(channelConnections),
  aiSettings: one(aiSettings, { fields: [workspaces.id], references: [aiSettings.workspaceId] }),
  playbooks: many(playbooks),
  deliveryZones: many(deliveryZones),
}));
export const membersRelations = relations(members, ({ one }) => ({
  workspace: one(workspaces, { fields: [members.workspaceId], references: [workspaces.id] }),
  user: one(users, { fields: [members.userId], references: [users.id] }),
}));
export const invitationsRelations = relations(invitations, ({ one }) => ({
  workspace: one(workspaces, { fields: [invitations.workspaceId], references: [workspaces.id] }),
  inviter: one(users, { fields: [invitations.inviterId], references: [users.id] }),
}));
export const impersonationRelations = relations(impersonationSessions, ({ one }) => ({
  admin: one(users, { fields: [impersonationSessions.adminUserId], references: [users.id] }),
  workspace: one(workspaces, { fields: [impersonationSessions.workspaceId], references: [workspaces.id] }),
}));
export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorUserId], references: [users.id] }),
  workspace: one(workspaces, { fields: [auditLogs.workspaceId], references: [workspaces.id] }),
}));

export const channelConnectionsRelations = relations(channelConnections, ({ one }) => ({
  workspace: one(workspaces, { fields: [channelConnections.workspaceId], references: [workspaces.id] }),
  connectedByUser: one(users, { fields: [channelConnections.connectedBy], references: [users.id] }),
}));

export const contactsRelations = relations(contacts, ({ many }) => ({
  identities: many(contactIdentities),
  conversations: many(conversations),
  orders: many(orders),
}));
export const contactIdentitiesRelations = relations(contactIdentities, ({ one }) => ({
  contact: one(contacts, { fields: [contactIdentities.contactId], references: [contacts.id] }),
  channel: one(channelConnections, { fields: [contactIdentities.channelConnectionId], references: [channelConnections.id] }),
}));
export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  contact: one(contacts, { fields: [conversations.contactId], references: [contacts.id] }),
  identity: one(contactIdentities, { fields: [conversations.contactIdentityId], references: [contactIdentities.id] }),
  channel: one(channelConnections, { fields: [conversations.channelConnectionId], references: [channelConnections.id] }),
  assignee: one(users, { fields: [conversations.assigneeUserId], references: [users.id] }),
  messages: many(messages),
  notes: many(notes),
  tags: many(conversationTags),
}));
export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, { fields: [messages.conversationId], references: [conversations.id] }),
  sender: one(users, { fields: [messages.senderUserId], references: [users.id] }),
}));
export const notesRelations = relations(notes, ({ one }) => ({
  conversation: one(conversations, { fields: [notes.conversationId], references: [conversations.id] }),
  author: one(users, { fields: [notes.authorUserId], references: [users.id] }),
}));
export const tagsRelations = relations(tags, ({ many }) => ({ conversations: many(conversationTags) }));
export const conversationTagsRelations = relations(conversationTags, ({ one }) => ({
  conversation: one(conversations, { fields: [conversationTags.conversationId], references: [conversations.id] }),
  tag: one(tags, { fields: [conversationTags.tagId], references: [tags.id] }),
}));
export const commentsRelations = relations(comments, ({ one }) => ({
  channel: one(channelConnections, { fields: [comments.channelConnectionId], references: [channelConnections.id] }),
  contact: one(contacts, { fields: [comments.contactId], references: [contacts.id] }),
}));

export const productsRelations = relations(products, ({ many }) => ({
  variants: many(productVariants),
  images: many(productImages),
}));
export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));
export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
  media: one(mediaAssets, { fields: [productImages.mediaAssetId], references: [mediaAssets.id] }),
}));
export const ordersRelations = relations(orders, ({ one, many }) => ({
  contact: one(contacts, { fields: [orders.contactId], references: [contacts.id] }),
  conversation: one(conversations, { fields: [orders.conversationId], references: [conversations.id] }),
  deliveryZone: one(deliveryZones, { fields: [orders.deliveryZoneId], references: [deliveryZones.id] }),
  createdByUser: one(users, { fields: [orders.createdByUserId], references: [users.id] }),
  items: many(orderItems),
  events: many(orderEvents),
}));
export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  variant: one(productVariants, { fields: [orderItems.variantId], references: [productVariants.id] }),
}));
export const orderEventsRelations = relations(orderEvents, ({ one }) => ({
  order: one(orders, { fields: [orderEvents.orderId], references: [orders.id] }),
  actor: one(users, { fields: [orderEvents.actorUserId], references: [users.id] }),
}));

export const knowledgeDocumentsRelations = relations(knowledgeDocuments, ({ many, one }) => ({
  chunks: many(knowledgeChunks),
  media: one(mediaAssets, { fields: [knowledgeDocuments.mediaAssetId], references: [mediaAssets.id] }),
}));
export const knowledgeItemsRelations = relations(knowledgeItems, ({ many }) => ({ chunks: many(knowledgeChunks) }));
export const knowledgeChunksRelations = relations(knowledgeChunks, ({ one }) => ({
  item: one(knowledgeItems, { fields: [knowledgeChunks.itemId], references: [knowledgeItems.id] }),
  document: one(knowledgeDocuments, { fields: [knowledgeChunks.documentId], references: [knowledgeDocuments.id] }),
}));

export const featureFlagsRelations = relations(featureFlags, ({ many }) => ({ overrides: many(featureFlagOverrides) }));
export const featureFlagOverridesRelations = relations(featureFlagOverrides, ({ one }) => ({
  flag: one(featureFlags, { fields: [featureFlagOverrides.flagKey], references: [featureFlags.key] }),
  workspace: one(workspaces, { fields: [featureFlagOverrides.workspaceId], references: [workspaces.id] }),
}));
