import { z } from "zod";
import { Id, IsoDateTime, Locale, MemberRole, PlatformRole } from "./common.js";

/**
 * Authentication itself (sign-up, sign-in, Google OAuth, sign-out, password reset, invitations accept)
 * is served by Better Auth at /api/auth/* (use the better-auth client on the web).
 * The schemas below describe the app's own /api/v1 session endpoints.
 */

export const SessionUser = z.object({
  id: Id,
  name: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
  image: z.string().nullable(),
  locale: Locale,
  createdAt: IsoDateTime,
});
export type SessionUser = z.infer<typeof SessionUser>;

export const WorkspaceMembershipSummary = z.object({
  workspaceId: Id,
  name: z.string(),
  slug: z.string(),
  logoUrl: z.string().nullable(),
  role: MemberRole,
  status: z.enum(["active", "suspended"]),
});
export type WorkspaceMembershipSummary = z.infer<typeof WorkspaceMembershipSummary>;

export const ImpersonationInfo = z.object({
  id: Id,
  workspaceId: Id,
  workspaceName: z.string(),
  mode: z.enum(["read_only", "write"]),
  reason: z.string(),
  expiresAt: IsoDateTime,
});
export type ImpersonationInfo = z.infer<typeof ImpersonationInfo>;

/** GET /me */
export const MeResponse = z.object({
  user: SessionUser,
  workspaces: z.array(WorkspaceMembershipSummary),
  /** Workspace used when the request has no X-Workspace-Id header. */
  activeWorkspaceId: Id.nullable(),
  platform: z
    .object({
      role: PlatformRole,
    })
    .nullable(),
  /** Present while a platform admin is impersonating a tenant (UI shows the red support banner). */
  impersonation: ImpersonationInfo.nullable(),
});
export type MeResponse = z.infer<typeof MeResponse>;

/** PATCH /me */
export const UpdateMeBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  locale: Locale.optional(),
  image: z.url().nullable().optional(),
});
export type UpdateMeBody = z.infer<typeof UpdateMeBody>;

/** POST /me/active-workspace */
export const SetActiveWorkspaceBody = z.object({ workspaceId: Id });
export type SetActiveWorkspaceBody = z.infer<typeof SetActiveWorkspaceBody>;

/** GET /realtime/token — Centrifugo connection token. */
export const RealtimeTokenResponse = z.object({
  token: z.string(),
  /** Public websocket URL of Centrifugo, e.g. wss://rt.example.com/connection/websocket */
  url: z.string(),
  expiresAt: IsoDateTime,
});
export type RealtimeTokenResponse = z.infer<typeof RealtimeTokenResponse>;

/** POST /realtime/subscribe-token — subscription token for a private channel. */
export const RealtimeSubscribeTokenBody = z.object({ channel: z.string().min(1).max(255) });
export type RealtimeSubscribeTokenBody = z.infer<typeof RealtimeSubscribeTokenBody>;
export const RealtimeSubscribeTokenResponse = z.object({ token: z.string(), expiresAt: IsoDateTime });
export type RealtimeSubscribeTokenResponse = z.infer<typeof RealtimeSubscribeTokenResponse>;

/** GET /health (public) */
export const HealthResponse = z.object({
  status: z.enum(["ok", "degraded", "down"]),
  version: z.string(),
  uptimeSec: z.number(),
  checks: z.record(z.string(), z.object({ status: z.enum(["ok", "down"]), latencyMs: z.number().optional(), error: z.string().optional() })),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
