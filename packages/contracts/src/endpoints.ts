import { z } from "zod";
import { IdParams, MemberRole, OkResponse } from "./common.js";
import * as A from "./auth.js";
import * as W from "./workspaces.js";
import * as Ch from "./channels.js";
import * as I from "./inbox.js";
import * as Co from "./contacts.js";
import * as Cm from "./comments.js";
import * as Ca from "./catalog.js";
import * as O from "./orders.js";
import * as Ai from "./ai.js";
import * as H from "./home.js";
import * as Ad from "./admin.js";
import * as Wt from "./whatsapp-templates.js";

export const API_BASE_PATH = "/api/v1";
export const ADMIN_BASE_PATH = "/api/v1/admin";
/** Better Auth handler mount (sign-in/up, OAuth, sign-out, sessions). */
export const AUTH_BASE_PATH = "/api/auth";
/** Header selecting the workspace for tenant-scoped endpoints (falls back to the session's active workspace). */
export const WORKSPACE_HEADER = "x-workspace-id";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Access levels:
 * - public:    no session
 * - user:      signed-in user, no workspace needed
 * - workspace: signed-in member of the selected workspace (optionally restricted by `roles`)
 * - platform:  platform admin (admin console); `platformRoles` restricts further
 */
export type Access = "public" | "user" | "workspace" | "platform";

export interface EndpointDef {
  method: HttpMethod;
  /** Path relative to API_BASE_PATH, with `:param` placeholders. */
  path: string;
  access: Access;
  roles?: readonly MemberRole[];
  platformRoles?: readonly ("super_admin" | "support" | "engineer" | "content_manager")[];
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  /** Body is multipart/form-data (file upload); `body` then documents the non-file fields. */
  multipart?: boolean;
  response: z.ZodType;
  /** Response content type when not JSON. */
  responseType?: "json" | "csv";
}

const ep = <const D extends EndpointDef>(d: D): D => d;
const MANAGERS = ["owner", "admin"] as const;
const OWNER = ["owner"] as const;

export const endpoints = {
  /* ------------------------------- system/auth ------------------------------ */
  health: ep({ method: "GET", path: "/health", access: "public", response: A.HealthResponse }),
  me: ep({ method: "GET", path: "/me", access: "user", response: A.MeResponse }),
  updateMe: ep({ method: "PATCH", path: "/me", access: "user", body: A.UpdateMeBody, response: A.MeResponse }),
  setActiveWorkspace: ep({ method: "POST", path: "/me/active-workspace", access: "user", body: A.SetActiveWorkspaceBody, response: A.MeResponse }),
  realtimeToken: ep({ method: "GET", path: "/realtime/token", access: "user", response: A.RealtimeTokenResponse }),
  realtimeSubscribeToken: ep({
    method: "POST",
    path: "/realtime/subscribe-token",
    access: "user",
    body: A.RealtimeSubscribeTokenBody,
    response: A.RealtimeSubscribeTokenResponse,
  }),
  featureFlags: ep({ method: "GET", path: "/feature-flags", access: "workspace", response: H.EffectiveFlagsResponse }),

  /* -------------------------------- workspaces ------------------------------ */
  createWorkspace: ep({ method: "POST", path: "/workspaces", access: "user", body: W.CreateWorkspaceBody, response: W.Workspace }),
  getWorkspace: ep({ method: "GET", path: "/workspaces/current", access: "workspace", response: W.Workspace }),
  updateWorkspace: ep({
    method: "PATCH",
    path: "/workspaces/current",
    access: "workspace",
    roles: MANAGERS,
    body: W.UpdateWorkspaceBody,
    response: W.Workspace,
  }),
  /** Owner only; soft delete (channels disconnected, AI off, invites cancelled). Blocked during impersonation. */
  deleteWorkspace: ep({ method: "DELETE", path: "/workspaces/current", access: "workspace", roles: OWNER, body: W.DeleteWorkspaceBody, response: OkResponse }),
  /** Any member except the owner. */
  leaveWorkspace: ep({ method: "POST", path: "/workspaces/current/leave", access: "workspace", response: OkResponse }),

  /* ----------------------------------- team --------------------------------- */
  listMembers: ep({ method: "GET", path: "/members", access: "workspace", response: W.MembersResponse }),
  updateMember: ep({
    method: "PATCH",
    path: "/members/:memberId",
    access: "workspace",
    roles: MANAGERS,
    params: W.MemberParams,
    body: W.UpdateMemberBody,
    response: W.Member,
  }),
  removeMember: ep({ method: "DELETE", path: "/members/:memberId", access: "workspace", roles: MANAGERS, params: W.MemberParams, response: OkResponse }),
  updateMyAvailability: ep({ method: "PUT", path: "/members/me/availability", access: "workspace", body: W.UpdateAvailabilityBody, response: W.Member }),
  listInvitations: ep({ method: "GET", path: "/invitations", access: "workspace", roles: MANAGERS, response: W.InvitationsResponse }),
  createInvitation: ep({ method: "POST", path: "/invitations", access: "workspace", roles: MANAGERS, body: W.CreateInvitationBody, response: W.Invitation }),
  revokeInvitation: ep({ method: "DELETE", path: "/invitations/:id", access: "workspace", roles: MANAGERS, params: IdParams, response: OkResponse }),
  resendInvitation: ep({ method: "POST", path: "/invitations/:id/resend", access: "workspace", roles: MANAGERS, params: IdParams, response: W.Invitation }),
  previewInvitation: ep({ method: "GET", path: "/invitations/:id/preview", access: "public", params: IdParams, response: W.InvitationPreview }),
  acceptInvitation: ep({ method: "POST", path: "/invitations/:id/accept", access: "user", params: IdParams, response: W.AcceptInvitationResponse }),

  /* ----------------------------------- audit -------------------------------- */
  listAuditLogs: ep({ method: "GET", path: "/audit-logs", access: "workspace", roles: MANAGERS, query: W.AuditLogQuery, response: W.AuditLogPage }),

  /* --------------------------------- channels ------------------------------- */
  listChannels: ep({ method: "GET", path: "/channels", access: "workspace", response: Ch.ChannelsResponse }),
  updateChannel: ep({
    method: "PATCH",
    path: "/channels/:channelId",
    access: "workspace",
    roles: MANAGERS,
    params: Ch.ChannelParams,
    body: Ch.UpdateChannelBody,
    response: Ch.ChannelConnection,
  }),
  disconnectChannel: ep({ method: "DELETE", path: "/channels/:channelId", access: "workspace", roles: MANAGERS, params: Ch.ChannelParams, response: OkResponse }),
  channelHealth: ep({ method: "GET", path: "/channels/:channelId/health", access: "workspace", params: Ch.ChannelParams, response: Ch.ChannelHealth }),
  channelResubscribe: ep({
    method: "POST",
    path: "/channels/:channelId/resubscribe",
    access: "workspace",
    roles: MANAGERS,
    params: Ch.ChannelParams,
    response: Ch.ChannelHealth,
  }),
  facebookOAuthStart: ep({
    method: "POST",
    path: "/channels/facebook/oauth/start",
    access: "workspace",
    roles: MANAGERS,
    body: Ch.OAuthStartBody,
    response: Ch.OAuthStartResponse,
  }),
  facebookOAuthCallback: ep({
    method: "POST",
    path: "/channels/facebook/oauth/callback",
    access: "workspace",
    roles: MANAGERS,
    body: Ch.OAuthCallbackBody,
    response: Ch.FacebookPagesResponse,
  }),
  facebookConnectPages: ep({
    method: "POST",
    path: "/channels/facebook/pages",
    access: "workspace",
    roles: MANAGERS,
    body: Ch.ConnectFacebookPagesBody,
    response: Ch.ConnectResult,
  }),
  instagramOAuthStart: ep({
    method: "POST",
    path: "/channels/instagram/oauth/start",
    access: "workspace",
    roles: MANAGERS,
    body: Ch.OAuthStartBody,
    response: Ch.OAuthStartResponse,
  }),
  instagramConnect: ep({
    method: "POST",
    path: "/channels/instagram/oauth/callback",
    access: "workspace",
    roles: MANAGERS,
    body: Ch.ConnectInstagramBody,
    response: Ch.ConnectResult,
  }),
  whatsappEmbeddedSignup: ep({
    method: "POST",
    path: "/channels/whatsapp/embedded-signup",
    access: "workspace",
    roles: MANAGERS,
    body: Ch.WhatsAppEmbeddedSignupBody,
    response: Ch.ConnectResult,
  }),

  /* ---------------------------- whatsapp templates --------------------------- */
  /** Any member (agents pick templates to send); managers create, sync and delete. */
  listWhatsAppTemplates: ep({
    method: "GET",
    path: "/whatsapp/templates",
    access: "workspace",
    query: Wt.WhatsAppTemplateListQuery,
    response: Wt.WhatsAppTemplatesResponse,
  }),
  getWhatsAppTemplate: ep({
    method: "GET",
    path: "/whatsapp/templates/:templateId",
    access: "workspace",
    params: Wt.WhatsAppTemplateParams,
    response: Wt.WhatsAppTemplate,
  }),
  createWhatsAppTemplate: ep({
    method: "POST",
    path: "/whatsapp/templates",
    access: "workspace",
    roles: MANAGERS,
    body: Wt.CreateWhatsAppTemplateBody,
    response: Wt.WhatsAppTemplate,
  }),
  syncWhatsAppTemplates: ep({
    method: "POST",
    path: "/whatsapp/templates/sync",
    access: "workspace",
    roles: MANAGERS,
    body: Wt.SyncWhatsAppTemplatesBody,
    response: Wt.SyncWhatsAppTemplatesResponse,
  }),
  deleteWhatsAppTemplate: ep({
    method: "DELETE",
    path: "/whatsapp/templates/:templateId",
    access: "workspace",
    roles: MANAGERS,
    params: Wt.WhatsAppTemplateParams,
    response: OkResponse,
  }),

  /* ------------------------------ meta callbacks ---------------------------- */
  metaDataDeletion: ep({ method: "POST", path: "/meta/data-deletion", access: "public", body: Ch.MetaSignedRequestBody, response: Ch.MetaDataDeletionResponse }),
  metaDeauthorize: ep({ method: "POST", path: "/meta/deauthorize", access: "public", body: Ch.MetaSignedRequestBody, response: OkResponse }),
  metaDataDeletionStatus: ep({
    method: "GET",
    path: "/meta/data-deletion/status",
    access: "public",
    query: Ch.DataDeletionStatusQuery,
    response: Ch.DataDeletionStatusResponse,
  }),

  /* ----------------------------------- inbox -------------------------------- */
  listConversations: ep({ method: "GET", path: "/conversations", access: "workspace", query: I.ConversationListQuery, response: I.ConversationPage }),
  conversationCounts: ep({ method: "GET", path: "/conversations/counts", access: "workspace", response: I.ConversationCounts }),
  getConversation: ep({ method: "GET", path: "/conversations/:conversationId", access: "workspace", params: I.ConversationParams, response: I.ConversationDetail }),
  listMessages: ep({
    method: "GET",
    path: "/conversations/:conversationId/messages",
    access: "workspace",
    params: I.ConversationParams,
    query: I.MessageListQuery,
    response: I.MessagePage,
  }),
  sendMessage: ep({
    method: "POST",
    path: "/conversations/:conversationId/messages",
    access: "workspace",
    params: I.ConversationParams,
    body: I.SendMessageBody,
    response: I.Message,
  }),
  /** WhatsApp only: an APPROVED template, allowed outside the 24 h window. Takes over from the AI like a reply. */
  sendTemplateMessage: ep({
    method: "POST",
    path: "/conversations/:conversationId/template-messages",
    access: "workspace",
    params: I.ConversationParams,
    body: Wt.SendTemplateMessageBody,
    response: I.Message,
  }),
  retryMessage: ep({
    method: "POST",
    path: "/conversations/:conversationId/messages/:messageId/retry",
    access: "workspace",
    params: I.MessageParams,
    response: I.Message,
  }),
  markConversationRead: ep({ method: "POST", path: "/conversations/:conversationId/read", access: "workspace", params: I.ConversationParams, response: OkResponse }),
  takeover: ep({
    method: "POST",
    path: "/conversations/:conversationId/takeover",
    access: "workspace",
    params: I.ConversationParams,
    body: I.TakeoverBody,
    response: I.ConversationDetail,
  }),
  giveback: ep({
    method: "POST",
    path: "/conversations/:conversationId/giveback",
    access: "workspace",
    params: I.ConversationParams,
    body: I.GivebackBody,
    response: I.ConversationDetail,
  }),
  assignConversation: ep({
    method: "POST",
    path: "/conversations/:conversationId/assign",
    access: "workspace",
    params: I.ConversationParams,
    body: I.AssignBody,
    response: I.ConversationDetail,
  }),
  updateConversationStatus: ep({
    method: "PATCH",
    path: "/conversations/:conversationId/status",
    access: "workspace",
    params: I.ConversationParams,
    body: I.UpdateConversationStatusBody,
    response: I.ConversationDetail,
  }),
  setConversationTags: ep({
    method: "PUT",
    path: "/conversations/:conversationId/tags",
    access: "workspace",
    params: I.ConversationParams,
    body: I.SetConversationTagsBody,
    response: I.ConversationDetail,
  }),
  listNotes: ep({ method: "GET", path: "/conversations/:conversationId/notes", access: "workspace", params: I.ConversationParams, response: I.NotesResponse }),
  createNote: ep({
    method: "POST",
    path: "/conversations/:conversationId/notes",
    access: "workspace",
    params: I.ConversationParams,
    body: I.CreateNoteBody,
    response: I.Note,
  }),
  updateNote: ep({
    method: "PATCH",
    path: "/conversations/:conversationId/notes/:noteId",
    access: "workspace",
    params: I.NoteParams,
    body: I.UpdateNoteBody,
    response: I.Note,
  }),
  deleteNote: ep({ method: "DELETE", path: "/conversations/:conversationId/notes/:noteId", access: "workspace", params: I.NoteParams, response: OkResponse }),
  listTags: ep({ method: "GET", path: "/tags", access: "workspace", response: I.TagsResponse }),
  createTag: ep({ method: "POST", path: "/tags", access: "workspace", body: I.CreateTagBody, response: I.Tag }),
  updateTag: ep({ method: "PATCH", path: "/tags/:tagId", access: "workspace", roles: MANAGERS, params: I.TagParams, body: I.UpdateTagBody, response: I.Tag }),
  deleteTag: ep({ method: "DELETE", path: "/tags/:tagId", access: "workspace", roles: MANAGERS, params: I.TagParams, response: OkResponse }),

  /* --------------------------------- contacts ------------------------------- */
  listContacts: ep({ method: "GET", path: "/contacts", access: "workspace", query: Co.ContactListQuery, response: Co.ContactPage }),
  getContact: ep({ method: "GET", path: "/contacts/:contactId", access: "workspace", params: Co.ContactParams, response: Co.ContactDetail }),
  updateContact: ep({
    method: "PATCH",
    path: "/contacts/:contactId",
    access: "workspace",
    params: Co.ContactParams,
    body: Co.UpdateContactBody,
    response: Co.ContactDetail,
  }),

  /* --------------------------------- comments ------------------------------- */
  listComments: ep({ method: "GET", path: "/comments", access: "workspace", query: Cm.CommentListQuery, response: Cm.CommentPage }),
  listCommentPosts: ep({ method: "GET", path: "/comments/posts", access: "workspace", query: Cm.CommentPostsQuery, response: Cm.CommentPostsResponse }),
  replyComment: ep({
    method: "POST",
    path: "/comments/:commentId/reply",
    access: "workspace",
    params: Cm.CommentParams,
    body: Cm.CommentReplyBody,
    response: Cm.Comment,
  }),
  privateReplyComment: ep({
    method: "POST",
    path: "/comments/:commentId/private-reply",
    access: "workspace",
    params: Cm.CommentParams,
    body: Cm.CommentPrivateReplyBody,
    response: Cm.Comment,
  }),
  hideComment: ep({ method: "POST", path: "/comments/:commentId/hide", access: "workspace", params: Cm.CommentParams, body: Cm.CommentHideBody, response: Cm.Comment }),
  suggestCommentReply: ep({
    method: "POST",
    path: "/comments/:commentId/suggest",
    access: "workspace",
    params: Cm.CommentParams,
    response: Cm.CommentSuggestResponse,
  }),

  /* ---------------------------------- media --------------------------------- */
  createUpload: ep({ method: "POST", path: "/media/uploads", access: "workspace", body: Ca.CreateUploadBody, response: Ca.CreateUploadResponse }),
  completeUpload: ep({ method: "POST", path: "/media/:mediaId/complete", access: "workspace", params: Ca.MediaParams, response: Ca.MediaAsset }),

  /* --------------------------------- catalog -------------------------------- */
  listProducts: ep({ method: "GET", path: "/products", access: "workspace", query: Ca.ProductListQuery, response: Ca.ProductPage }),
  listCategories: ep({ method: "GET", path: "/products/categories", access: "workspace", response: Ca.CategoriesResponse }),
  createProduct: ep({ method: "POST", path: "/products", access: "workspace", roles: MANAGERS, body: Ca.CreateProductBody, response: Ca.Product }),
  getProduct: ep({ method: "GET", path: "/products/:productId", access: "workspace", params: Ca.ProductParams, response: Ca.Product }),
  updateProduct: ep({
    method: "PATCH",
    path: "/products/:productId",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.ProductParams,
    body: Ca.UpdateProductBody,
    response: Ca.Product,
  }),
  deleteProduct: ep({ method: "DELETE", path: "/products/:productId", access: "workspace", roles: MANAGERS, params: Ca.ProductParams, response: OkResponse }),
  createVariant: ep({
    method: "POST",
    path: "/products/:productId/variants",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.ProductParams,
    body: Ca.CreateVariantBody,
    response: Ca.Product,
  }),
  updateVariant: ep({
    method: "PATCH",
    path: "/products/:productId/variants/:variantId",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.VariantParams,
    body: Ca.UpdateVariantBody,
    response: Ca.Product,
  }),
  deleteVariant: ep({
    method: "DELETE",
    path: "/products/:productId/variants/:variantId",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.VariantParams,
    response: Ca.Product,
  }),
  adjustStock: ep({
    method: "POST",
    path: "/products/:productId/variants/:variantId/stock",
    access: "workspace",
    params: Ca.VariantParams,
    body: Ca.AdjustStockBody,
    response: Ca.ProductVariant,
  }),
  addProductImage: ep({
    method: "POST",
    path: "/products/:productId/images",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.ProductParams,
    body: Ca.AddProductImageBody,
    response: Ca.Product,
  }),
  deleteProductImage: ep({
    method: "DELETE",
    path: "/products/:productId/images/:imageId",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.ProductImageParams,
    response: Ca.Product,
  }),
  reorderProductImages: ep({
    method: "PUT",
    path: "/products/:productId/images/order",
    access: "workspace",
    roles: MANAGERS,
    params: Ca.ProductParams,
    body: Ca.ReorderImagesBody,
    response: Ca.Product,
  }),
  importProductsCsv: ep({
    method: "POST",
    path: "/products/import",
    access: "workspace",
    roles: MANAGERS,
    query: Ca.CsvImportQuery,
    multipart: true,
    response: Ca.CsvImportResult,
  }),
  productsCsvTemplate: ep({
    method: "GET",
    path: "/products/import/template",
    access: "workspace",
    response: z.string(),
    responseType: "csv",
  }),

  /* ---------------------------------- orders -------------------------------- */
  listOrders: ep({ method: "GET", path: "/orders", access: "workspace", query: O.OrderListQuery, response: O.OrderPage }),
  orderCounts: ep({ method: "GET", path: "/orders/counts", access: "workspace", response: O.OrderCounts }),
  createOrder: ep({ method: "POST", path: "/orders", access: "workspace", body: O.CreateOrderBody, response: O.Order }),
  quoteOrder: ep({ method: "POST", path: "/orders/quote", access: "workspace", body: O.OrderQuoteBody, response: O.OrderQuoteResponse }),
  getOrder: ep({ method: "GET", path: "/orders/:orderId", access: "workspace", params: O.OrderParams, response: O.Order }),
  updateOrder: ep({ method: "PATCH", path: "/orders/:orderId", access: "workspace", params: O.OrderParams, body: O.UpdateOrderBody, response: O.Order }),
  updateOrderStatus: ep({
    method: "POST",
    path: "/orders/:orderId/status",
    access: "workspace",
    params: O.OrderParams,
    body: O.UpdateOrderStatusBody,
    response: O.Order,
  }),

  /* ------------------------------ delivery zones ---------------------------- */
  listDeliveryZones: ep({ method: "GET", path: "/delivery-zones", access: "workspace", response: O.DeliveryZonesResponse }),
  createDeliveryZone: ep({
    method: "POST",
    path: "/delivery-zones",
    access: "workspace",
    roles: MANAGERS,
    body: O.CreateDeliveryZoneBody,
    response: O.DeliveryZone,
  }),
  updateDeliveryZone: ep({
    method: "PATCH",
    path: "/delivery-zones/:zoneId",
    access: "workspace",
    roles: MANAGERS,
    params: O.DeliveryZoneParams,
    body: O.UpdateDeliveryZoneBody,
    response: O.DeliveryZone,
  }),
  deleteDeliveryZone: ep({
    method: "DELETE",
    path: "/delivery-zones/:zoneId",
    access: "workspace",
    roles: MANAGERS,
    params: O.DeliveryZoneParams,
    response: OkResponse,
  }),
  resolveDelivery: ep({ method: "GET", path: "/delivery-zones/resolve", access: "workspace", query: O.ResolveDeliveryQuery, response: O.ResolveDeliveryResponse }),

  /* --------------------------------- knowledge ------------------------------ */
  listKnowledgeItems: ep({ method: "GET", path: "/knowledge/items", access: "workspace", query: Ai.KnowledgeItemListQuery, response: Ai.KnowledgeItemPage }),
  createKnowledgeItem: ep({
    method: "POST",
    path: "/knowledge/items",
    access: "workspace",
    roles: MANAGERS,
    body: Ai.CreateKnowledgeItemBody,
    response: Ai.KnowledgeItem,
  }),
  updateKnowledgeItem: ep({
    method: "PATCH",
    path: "/knowledge/items/:itemId",
    access: "workspace",
    roles: MANAGERS,
    params: Ai.KnowledgeItemParams,
    body: Ai.UpdateKnowledgeItemBody,
    response: Ai.KnowledgeItem,
  }),
  deleteKnowledgeItem: ep({
    method: "DELETE",
    path: "/knowledge/items/:itemId",
    access: "workspace",
    roles: MANAGERS,
    params: Ai.KnowledgeItemParams,
    response: OkResponse,
  }),
  listKnowledgeDocuments: ep({ method: "GET", path: "/knowledge/documents", access: "workspace", response: Ai.KnowledgeDocumentsResponse }),
  createKnowledgeDocument: ep({
    method: "POST",
    path: "/knowledge/documents",
    access: "workspace",
    roles: MANAGERS,
    body: Ai.CreateKnowledgeDocumentBody,
    response: Ai.KnowledgeDocument,
  }),
  /** Same route as createKnowledgeDocument, multipart/form-data variant: `file` (PDF, max 20 MB) + fields. */
  uploadKnowledgeDocument: ep({
    method: "POST",
    path: "/knowledge/documents",
    access: "workspace",
    roles: MANAGERS,
    multipart: true,
    body: Ai.CreateKnowledgeDocumentUploadFields,
    response: Ai.KnowledgeDocument,
  }),
  deleteKnowledgeDocument: ep({
    method: "DELETE",
    path: "/knowledge/documents/:documentId",
    access: "workspace",
    roles: MANAGERS,
    params: Ai.KnowledgeDocumentParams,
    response: OkResponse,
  }),
  reprocessKnowledgeDocument: ep({
    method: "POST",
    path: "/knowledge/documents/:documentId/reprocess",
    access: "workspace",
    roles: MANAGERS,
    params: Ai.KnowledgeDocumentParams,
    response: Ai.KnowledgeDocument,
  }),
  searchKnowledge: ep({ method: "POST", path: "/knowledge/search", access: "workspace", body: Ai.KnowledgeSearchBody, response: Ai.KnowledgeSearchResponse }),

  /* -------------------------------- ai settings ----------------------------- */
  getAiSettings: ep({ method: "GET", path: "/ai-settings", access: "workspace", response: Ai.AiSettings }),
  updateAiSettings: ep({ method: "PATCH", path: "/ai-settings", access: "workspace", roles: MANAGERS, body: Ai.UpdateAiSettingsBody, response: Ai.AiSettings }),

  /* --------------------------------- test lab ------------------------------- */
  createTestSession: ep({ method: "POST", path: "/test-lab/sessions", access: "workspace", body: Ai.CreateTestSessionBody, response: Ai.TestSession }),
  getTestSession: ep({ method: "GET", path: "/test-lab/sessions/:sessionId", access: "workspace", params: Ai.TestSessionParams, response: Ai.TestSessionDetail }),
  sendTestMessage: ep({
    method: "POST",
    path: "/test-lab/sessions/:sessionId/messages",
    access: "workspace",
    params: Ai.TestSessionParams,
    body: Ai.TestLabMessageBody,
    response: Ai.TestLabMessageResponse,
  }),
  deleteTestSession: ep({ method: "DELETE", path: "/test-lab/sessions/:sessionId", access: "workspace", params: Ai.TestSessionParams, response: OkResponse }),

  /* --------------------------------- playbooks ------------------------------ */
  listPlaybooks: ep({ method: "GET", path: "/playbooks", access: "workspace", response: Ai.PlaybooksResponse }),
  updatePlaybook: ep({
    method: "PATCH",
    path: "/playbooks/:key",
    access: "workspace",
    roles: MANAGERS,
    params: Ai.PlaybookParams,
    body: Ai.UpdatePlaybookBody,
    response: Ai.Playbook,
  }),

  /* ------------------------------- home / usage ----------------------------- */
  homeKpis: ep({ method: "GET", path: "/home/kpis", access: "workspace", query: H.HomeKpisQuery, response: H.HomeKpis }),
  homeSetup: ep({ method: "GET", path: "/home/setup", access: "workspace", response: H.SetupChecklist }),
  usageSummary: ep({ method: "GET", path: "/usage", access: "workspace", roles: MANAGERS, query: H.UsageQuery, response: H.UsageSummary }),

  /* --------------------------------- tutorials ------------------------------ */
  listTutorials: ep({ method: "GET", path: "/tutorials", access: "user", response: H.TutorialsResponse }),

  /* ----------------------------------- admin -------------------------------- */
  adminOverview: ep({ method: "GET", path: "/admin/overview", access: "platform", response: Ad.AdminOverview }),
  adminListTenants: ep({ method: "GET", path: "/admin/tenants", access: "platform", query: Ad.AdminTenantListQuery, response: Ad.AdminTenantPage }),
  adminGetTenant: ep({ method: "GET", path: "/admin/tenants/:workspaceId", access: "platform", params: Ad.TenantParams, response: Ad.AdminTenantDetail }),
  adminSuspendTenant: ep({
    method: "POST",
    path: "/admin/tenants/:workspaceId/suspend",
    access: "platform",
    platformRoles: ["super_admin"],
    params: Ad.TenantParams,
    body: Ad.AdminReasonBody,
    response: Ad.AdminTenantDetail,
  }),
  adminReactivateTenant: ep({
    method: "POST",
    path: "/admin/tenants/:workspaceId/reactivate",
    access: "platform",
    platformRoles: ["super_admin"],
    params: Ad.TenantParams,
    body: Ad.AdminReasonBody,
    response: Ad.AdminTenantDetail,
  }),
  adminStartImpersonation: ep({
    method: "POST",
    path: "/admin/tenants/:workspaceId/impersonate",
    access: "platform",
    platformRoles: ["super_admin", "support"],
    params: Ad.TenantParams,
    body: Ad.StartImpersonationBody,
    response: Ad.Impersonation,
  }),
  adminActiveImpersonations: ep({ method: "GET", path: "/admin/impersonations", access: "platform", response: Ad.ImpersonationsResponse }),
  adminEndImpersonation: ep({
    method: "POST",
    path: "/admin/impersonations/:impersonationId/end",
    access: "platform",
    params: Ad.ImpersonationParams,
    response: Ad.Impersonation,
  }),
  adminChannelHealth: ep({ method: "GET", path: "/admin/channels", access: "platform", query: Ad.AdminChannelHealthQuery, response: Ad.AdminChannelHealthPage }),
  adminChannelResubscribe: ep({
    method: "POST",
    path: "/admin/channels/:channelId/resubscribe",
    access: "platform",
    platformRoles: ["super_admin", "support", "engineer"],
    params: Ad.AdminChannelParams,
    response: Ad.AdminChannelHealthItem,
  }),
  adminWebhookFailures: ep({ method: "GET", path: "/admin/webhook-failures", access: "platform", query: Ad.WebhookFailureQuery, response: Ad.WebhookFailurePage }),
  adminReplayWebhooks: ep({
    method: "POST",
    path: "/admin/webhook-failures/replay",
    access: "platform",
    platformRoles: ["super_admin", "engineer"],
    body: Ad.ReplayWebhooksBody,
    response: Ad.ReplayWebhooksResponse,
  }),
  adminDeliveryFailures: ep({ method: "GET", path: "/admin/delivery-failures", access: "platform", query: Ad.DeliveryFailureQuery, response: Ad.DeliveryFailurePage }),
  adminRetryDelivery: ep({
    method: "POST",
    path: "/admin/delivery-failures/:messageId/retry",
    access: "platform",
    platformRoles: ["super_admin", "support", "engineer"],
    params: Ad.DeliveryRetryParams,
    body: Ad.DeliveryRetryBody,
    response: Ad.DeliveryRetryResponse,
  }),
  adminAiCost: ep({ method: "GET", path: "/admin/ai-cost", access: "platform", query: Ad.AiCostQuery, response: Ad.AiCostReport }),
  adminListFlags: ep({ method: "GET", path: "/admin/feature-flags", access: "platform", response: Ad.FeatureFlagsResponse }),
  adminUpsertFlag: ep({
    method: "PUT",
    path: "/admin/feature-flags/:key",
    access: "platform",
    platformRoles: ["super_admin", "engineer"],
    params: Ad.FlagParams,
    body: Ad.UpsertFeatureFlagBody,
    response: Ad.FeatureFlag,
  }),
  adminSetFlagOverride: ep({
    method: "PUT",
    path: "/admin/feature-flags/:key/overrides/:workspaceId",
    access: "platform",
    platformRoles: ["super_admin", "engineer"],
    params: Ad.FlagOverrideParams,
    body: Ad.SetFlagOverrideBody,
    response: Ad.FeatureFlag,
  }),
  adminDeleteFlagOverride: ep({
    method: "DELETE",
    path: "/admin/feature-flags/:key/overrides/:workspaceId",
    access: "platform",
    platformRoles: ["super_admin", "engineer"],
    params: Ad.FlagOverrideParams,
    response: Ad.FeatureFlag,
  }),
  adminAuditLogs: ep({ method: "GET", path: "/admin/audit-logs", access: "platform", query: Ad.AdminAuditQuery, response: Ad.AdminAuditPage }),
  adminListAdmins: ep({ method: "GET", path: "/admin/admins", access: "platform", response: Ad.PlatformAdminsResponse }),
  adminAddAdmin: ep({
    method: "POST",
    path: "/admin/admins",
    access: "platform",
    platformRoles: ["super_admin"],
    body: Ad.AddPlatformAdminBody,
    response: Ad.PlatformAdmin,
  }),
  adminRemoveAdmin: ep({
    method: "DELETE",
    path: "/admin/admins/:userId",
    access: "platform",
    platformRoles: ["super_admin"],
    params: Ad.PlatformAdminParams,
    response: OkResponse,
  }),
  adminListTutorials: ep({ method: "GET", path: "/admin/tutorials", access: "platform", response: Ad.AdminTutorialsResponse }),
  adminCreateTutorial: ep({
    method: "POST",
    path: "/admin/tutorials",
    access: "platform",
    platformRoles: ["super_admin", "content_manager"],
    body: Ad.UpsertTutorialBody,
    response: Ad.AdminTutorial,
  }),
  adminUpdateTutorial: ep({
    method: "PATCH",
    path: "/admin/tutorials/:tutorialId",
    access: "platform",
    platformRoles: ["super_admin", "content_manager"],
    params: Ad.TutorialParams,
    body: Ad.UpsertTutorialBody.partial(),
    response: Ad.AdminTutorial,
  }),
  adminDeleteTutorial: ep({
    method: "DELETE",
    path: "/admin/tutorials/:tutorialId",
    access: "platform",
    platformRoles: ["super_admin", "content_manager"],
    params: Ad.TutorialParams,
    response: OkResponse,
  }),
  adminDataDeletionRequests: ep({
    method: "GET",
    path: "/admin/data-deletion-requests",
    access: "platform",
    query: Ad.WebhookFailureQuery.pick({ cursor: true, limit: true }),
    response: Ad.DataDeletionPage,
  }),
} as const satisfies Record<string, EndpointDef>;

export type Endpoints = typeof endpoints;
export type EndpointKey = keyof Endpoints;

type InferOr<T, F> = T extends z.ZodType ? z.infer<T> : F;
type InputOr<T, F> = T extends z.ZodType ? z.input<T> : F;

/** Typed request parts for an endpoint (client side uses input types: defaults optional). */
export type EndpointParams<K extends EndpointKey> = InputOr<Endpoints[K] extends { params: infer P } ? P : undefined, undefined>;
export type EndpointQuery<K extends EndpointKey> = InputOr<Endpoints[K] extends { query: infer Q } ? Q : undefined, undefined>;
export type EndpointBody<K extends EndpointKey> = InputOr<Endpoints[K] extends { body: infer B } ? B : undefined, undefined>;
export type EndpointResponse<K extends EndpointKey> = InferOr<Endpoints[K]["response"], never>;

/** Server-side (parsed) types. */
export type ParsedParams<K extends EndpointKey> = InferOr<Endpoints[K] extends { params: infer P } ? P : undefined, undefined>;
export type ParsedQuery<K extends EndpointKey> = InferOr<Endpoints[K] extends { query: infer Q } ? Q : undefined, undefined>;
export type ParsedBody<K extends EndpointKey> = InferOr<Endpoints[K] extends { body: infer B } ? B : undefined, undefined>;

/** Fills `:param` placeholders. Throws on a missing param. */
export function buildPath(path: string, params?: Record<string, string | number> | undefined): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, (_, name: string) => {
    const value = params?.[name];
    if (value === undefined || value === null) throw new Error(`Missing path param "${name}" for ${path}`);
    return encodeURIComponent(String(value));
  });
}

/** Full URL path (with /api/v1 prefix) for an endpoint key. */
export function endpointPath<K extends EndpointKey>(key: K, params?: Record<string, string | number>): string {
  return API_BASE_PATH + buildPath(endpoints[key].path, params);
}
