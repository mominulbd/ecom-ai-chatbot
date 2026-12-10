import { AsyncLocalStorage } from "node:async_hooks";
import type { FastifyRequest } from "fastify";
import type { MemberRole, PlatformRole } from "@ecom/contracts";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  emailVerified: boolean;
  locale: string;
  createdAt: Date;
}

export interface AuthSession {
  id: string;
  userId: string;
  expiresAt: Date;
  activeWorkspaceId: string | null;
}

export interface WorkspaceContext {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  /** Effective role. During impersonation this is "owner" (scoped by impersonation.mode). */
  role: MemberRole;
  /** members.id (null during impersonation). */
  memberId: string | null;
}

export interface ImpersonationContext {
  id: string;
  mode: "read_only" | "write";
  expiresAt: Date;
}

/** Per-request context. One mutable object per request; guards fill it in. */
export interface RequestContext {
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  user?: AuthUser;
  session?: AuthSession;
  workspace?: WorkspaceContext;
  /** Loaded lazily (platform guard, /me, impersonation). undefined = not loaded, null = not an admin. */
  platformRole?: PlatformRole | null;
  impersonation?: ImpersonationContext;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContext>();

declare module "fastify" {
  interface FastifyRequest {
    ctx: RequestContext;
  }
}

/** Current request context (ALS), or undefined outside a request. */
export function currentRequestContext(): RequestContext | undefined {
  return requestContextStorage.getStore();
}

export function contextFromRequest(req: FastifyRequest): RequestContext {
  return req.ctx;
}
