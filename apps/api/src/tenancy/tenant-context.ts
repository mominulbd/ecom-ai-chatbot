import { Inject, Injectable } from "@nestjs/common";
import { withSystem, withWorkspace, type Database, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";
import type { MemberRole } from "@ecom/contracts";
import { DB } from "../db/db.module.js";
import { currentRequestContext, type RequestContext, type WorkspaceContext } from "../common/request-context.js";

/**
 * Request-scoped tenant context backed by AsyncLocalStorage (no Nest REQUEST scope needed).
 * The TenantGuard resolves the workspace from X-Workspace-Id (or the session's active workspace) and checks
 * membership; services then use:
 *
 *   constructor(private readonly tenant: TenantContext) {}
 *   list() {
 *     const wsId = this.tenant.workspaceId;
 *     return this.tenant.run((tx) => tx.select().from(products).where(eq(products.workspaceId, wsId)));
 *   }
 *
 * Rule: ALWAYS filter by workspace_id in code as well; RLS is the safety net.
 */
@Injectable()
export class TenantContext {
  constructor(@Inject(DB) private readonly db: Database) {}

  private ctx(): RequestContext {
    const ctx = currentRequestContext();
    if (!ctx) throw new Error("TenantContext used outside of a request");
    return ctx;
  }

  get request(): RequestContext {
    return this.ctx();
  }

  get workspace(): WorkspaceContext {
    const ws = this.ctx().workspace;
    if (!ws) throw new AppError("WORKSPACE_REQUIRED", "This endpoint requires a workspace (X-Workspace-Id header)");
    return ws;
  }

  get workspaceId(): string {
    return this.workspace.id;
  }

  get role(): MemberRole {
    return this.workspace.role;
  }

  get userId(): string {
    const user = this.ctx().user;
    if (!user) throw AppError.unauthenticated();
    return user.id;
  }

  /** Platform admin impersonating this workspace (support access). */
  get impersonationId(): string | null {
    return this.ctx().impersonation?.id ?? null;
  }

  hasRole(...roles: MemberRole[]): boolean {
    return roles.includes(this.role);
  }

  /** Runs fn in a transaction with app.workspace_id set to the current workspace (RLS). */
  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withWorkspace(this.db, this.workspaceId, fn);
  }

  /** Runs fn for an explicit workspace (e.g. after creating a workspace). */
  runFor<T>(workspaceId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withWorkspace(this.db, workspaceId, fn);
  }

  /** Cross-tenant system access (RLS bypass). Admin console / platform work only; audit it. */
  system<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withSystem(this.db, fn);
  }
}
