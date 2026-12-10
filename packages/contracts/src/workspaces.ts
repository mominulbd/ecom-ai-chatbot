import { z } from "zod";
import { ActorType, BdPhone, Id, IsoDateTime, Locale, MemberRole, PageQuery, page } from "./common.js";

export const BusinessType = z.enum([
  "fashion",
  "cosmetics",
  "electronics",
  "food",
  "grocery",
  "home_decor",
  "health",
  "kids",
  "books",
  "gadgets_accessories",
  "jewelry",
  "other",
]);
export type BusinessType = z.infer<typeof BusinessType>;

export const Workspace = z.object({
  id: Id,
  name: z.string(),
  slug: z.string(),
  logoUrl: z.string().nullable(),
  businessType: BusinessType.nullable(),
  phone: z.string().nullable(),
  timezone: z.string(),
  defaultLocale: Locale,
  status: z.enum(["active", "suspended"]),
  createdAt: IsoDateTime,
});
export type Workspace = z.infer<typeof Workspace>;

/** POST /workspaces (onboarding step 1). Caller becomes owner. */
export const CreateWorkspaceBody = z.object({
  name: z.string().trim().min(2).max(80),
  businessType: BusinessType,
  phone: BdPhone.optional(),
  defaultLocale: Locale.default("bn"),
});
export type CreateWorkspaceBody = z.infer<typeof CreateWorkspaceBody>;

/** PATCH /workspaces/current */
export const UpdateWorkspaceBody = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  businessType: BusinessType.optional(),
  phone: BdPhone.nullable().optional(),
  logoMediaId: Id.nullable().optional(),
  defaultLocale: Locale.optional(),
});
export type UpdateWorkspaceBody = z.infer<typeof UpdateWorkspaceBody>;

/* ---------------------------------- Team ---------------------------------- */

export const Member = z.object({
  id: Id,
  userId: Id,
  name: z.string(),
  email: z.email(),
  image: z.string().nullable(),
  role: MemberRole,
  availability: z.enum(["online", "away", "offline"]),
  joinedAt: IsoDateTime,
  lastActiveAt: IsoDateTime.nullable(),
});
export type Member = z.infer<typeof Member>;

export const MembersResponse = z.object({ items: z.array(Member) });
export type MembersResponse = z.infer<typeof MembersResponse>;

export const MemberParams = z.object({ memberId: Id });
/** PATCH /members/:memberId — owner role cannot be assigned here (ownership transfer is separate, L2). */
export const UpdateMemberBody = z.object({ role: z.enum(["admin", "agent"]) });
export type UpdateMemberBody = z.infer<typeof UpdateMemberBody>;

export const UpdateAvailabilityBody = z.object({ availability: z.enum(["online", "away", "offline"]) });
export type UpdateAvailabilityBody = z.infer<typeof UpdateAvailabilityBody>;

export const InvitationStatus = z.enum(["pending", "accepted", "rejected", "canceled", "expired"]);
export const Invitation = z.object({
  id: Id,
  email: z.email(),
  role: MemberRole,
  status: InvitationStatus,
  invitedBy: z.object({ id: Id, name: z.string() }).nullable(),
  expiresAt: IsoDateTime,
  createdAt: IsoDateTime,
});
export type Invitation = z.infer<typeof Invitation>;

export const InvitationsResponse = z.object({ items: z.array(Invitation) });
export type InvitationsResponse = z.infer<typeof InvitationsResponse>;

/** POST /invitations */
export const CreateInvitationBody = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  role: z.enum(["admin", "agent"]),
});
export type CreateInvitationBody = z.infer<typeof CreateInvitationBody>;

/** GET /invitations/:id/preview (public) — shown on the accept-invite page before sign-in. */
export const InvitationPreview = z.object({
  id: Id,
  workspaceName: z.string(),
  inviterName: z.string().nullable(),
  email: z.email(),
  role: MemberRole,
  status: InvitationStatus,
  expiresAt: IsoDateTime,
});
export type InvitationPreview = z.infer<typeof InvitationPreview>;

/** POST /invitations/:id/accept (signed-in user whose email matches). */
export const AcceptInvitationResponse = z.object({ workspaceId: Id, role: MemberRole });
export type AcceptInvitationResponse = z.infer<typeof AcceptInvitationResponse>;

/* ---------------------------------- Audit --------------------------------- */

export const AuditLogEntry = z.object({
  id: Id,
  action: z.string(),
  actorType: ActorType,
  actor: z.object({ id: Id, name: z.string(), email: z.string().nullable() }).nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  /** Redacted before/after values. */
  diff: z.record(z.string(), z.unknown()).nullable(),
  impersonationId: Id.nullable(),
  ip: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type AuditLogEntry = z.infer<typeof AuditLogEntry>;

export const AuditLogQuery = PageQuery.extend({
  action: z.string().optional(),
  actorId: Id.optional(),
});
export type AuditLogQuery = z.infer<typeof AuditLogQuery>;
export const AuditLogPage = page(AuditLogEntry);
export type AuditLogPage = z.infer<typeof AuditLogPage>;

/** DELETE /workspaces/current — owner only; the owner types the workspace name to confirm (soft delete). */
export const DeleteWorkspaceBody = z.object({
  confirmName: z.string().trim().min(1).max(80),
});
export type DeleteWorkspaceBody = z.infer<typeof DeleteWorkspaceBody>;
