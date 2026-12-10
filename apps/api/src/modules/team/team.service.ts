import { Inject, Injectable } from "@nestjs/common";
import {
  AcceptInvitationResponse,
  Invitation,
  InvitationPreview,
  Member,
  type AcceptInvitationResponse as AcceptInvitationResponseT,
  type CreateInvitationBody,
  type Invitation as InvitationT,
  type InvitationPreview as InvitationPreviewT,
  type InvitationsResponse,
  type Member as MemberT,
  type MemberRole,
  type MembersResponse,
  type UpdateAvailabilityBody,
  type UpdateMemberBody,
} from "@ecom/contracts";
import {
  and,
  asc,
  conversations,
  count,
  desc,
  eq,
  invitations,
  members,
  sessions,
  users,
  withWorkspace,
  workspaces,
  type Database,
  type Executor,
} from "@ecom/db";
import { AppError, maskPii, uuidv7, type ApiEnv, type Logger } from "@ecom/shared";
import { INVITATION_TTL_DAYS, invitationUrl } from "../../auth/auth.js";
import { invitationEmail } from "../../auth/emails.js";
import { MAILER, type Mailer } from "../../auth/mailer.js";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import { DB } from "../../db/db.module.js";
import type { RequestContext } from "../../common/request-context.js";
import { RealtimeService } from "../../realtime/realtime.service.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { AuditService } from "../audit/audit.service.js";

/** Pending invitations allowed per workspace (abuse guard for the mailer). */
export const MAX_PENDING_INVITATIONS = 50;
/** Members per workspace in the L1 pilot. */
export const MAX_MEMBERS = 25;

const DAY_MS = 86_400_000;

type InvitationStatus = InvitationT["status"];

function invitationStatus(status: string, expiresAt: Date, now = new Date()): InvitationStatus {
  if (status === "pending") return expiresAt.getTime() <= now.getTime() ? "expired" : "pending";
  if (status === "accepted" || status === "rejected" || status === "canceled") return status;
  return "canceled";
}

/**
 * Role rules (system roles owner/admin/agent):
 *  - Owner: manages everyone except themselves (ownership transfer is L2).
 *  - Admin: invites admins/agents, promotes agents to admin, removes agents. Cannot demote or remove other admins.
 *  - Agent: read-only access to the team list.
 *  - Nobody changes or removes the owner, or their own membership (use "leave").
 */
export function assertCanManage(actor: MemberRole, target: MemberRole): void {
  if (target === "owner") throw AppError.forbidden("The workspace owner cannot be changed or removed");
  if (actor === "owner") return;
  // Admins may promote agents to admin and remove agents, but not touch other admins.
  if (actor === "admin" && target === "agent") return;
  if (actor === "admin") throw AppError.forbidden("Only the owner can change or remove admins");
  throw AppError.forbidden("Requires role: owner, admin");
}

@Injectable()
export class TeamService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly tenant: TenantContext,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  /* --------------------------------- members ------------------------------- */

  async listMembers(): Promise<MembersResponse> {
    const ws = this.tenant.workspaceId;
    const rows = await this.memberQuery(this.db).where(eq(members.workspaceId, ws)).orderBy(asc(members.createdAt));
    // Owner first, then admins, then agents; stable by join date inside each group.
    const rank: Record<MemberRole, number> = { owner: 0, admin: 1, agent: 2 };
    rows.sort((a, b) => rank[a.role] - rank[b.role]);
    return { items: rows.map((r) => this.toMember(r)) };
  }

  async updateMemberRole(memberId: string, body: UpdateMemberBody): Promise<MemberT> {
    const ws = this.tenant.workspaceId;
    const target = await this.loadMember(memberId);
    if (target.userId === this.tenant.request.user?.id) throw AppError.forbidden("You cannot change your own role");
    assertCanManage(this.tenant.role, target.role);
    if (target.role === body.role) return this.toMember(target);

    await this.tenant.run(async (tx) => {
      await tx
        .update(members)
        .set({ role: body.role, updatedAt: new Date() })
        .where(and(eq(members.workspaceId, ws), eq(members.id, memberId)));
      await this.audit.record(null, "member.role_changed", { type: "member", id: memberId }, {
        tx,
        diff: { userId: target.userId, email: target.email, role: { from: target.role, to: body.role } },
      });
    });
    void this.realtime.publishUser(target.userId, { type: "membership.changed", payload: { workspaceId: ws } });
    return this.toMember({ ...target, role: body.role });
  }

  async removeMember(memberId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    const target = await this.loadMember(memberId);
    if (target.userId === this.tenant.request.user?.id) throw AppError.forbidden("Use “leave workspace” to remove yourself");
    assertCanManage(this.tenant.role, target.role);

    await this.tenant.run(async (tx) => {
      await tx.delete(members).where(and(eq(members.workspaceId, ws), eq(members.id, memberId)));
      // Their open assignments go back to the shared queue.
      await tx
        .update(conversations)
        .set({ assigneeUserId: null })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.assigneeUserId, target.userId)));
      await tx
        .update(sessions)
        .set({ activeWorkspaceId: null })
        .where(and(eq(sessions.userId, target.userId), eq(sessions.activeWorkspaceId, ws)));
      await this.audit.record(null, "member.removed", { type: "member", id: memberId }, {
        tx,
        diff: { userId: target.userId, email: target.email, role: target.role },
      });
    });
    void this.realtime.publishUser(target.userId, { type: "membership.changed", payload: { workspaceId: ws } });
    return { ok: true };
  }

  async updateMyAvailability(body: UpdateAvailabilityBody): Promise<MemberT> {
    const ws = this.tenant.workspaceId;
    const memberId = this.tenant.workspace.memberId;
    if (!memberId) throw AppError.forbidden("Support sessions have no availability");
    await this.db
      .update(members)
      .set({ availability: body.availability, lastActiveAt: new Date(), updatedAt: new Date() })
      .where(and(eq(members.workspaceId, ws), eq(members.id, memberId)));
    return this.toMember(await this.loadMember(memberId));
  }

  /* ------------------------------- invitations ----------------------------- */

  async listInvitations(): Promise<InvitationsResponse> {
    const ws = this.tenant.workspaceId;
    const rows = await this.invitationQuery()
      .where(and(eq(invitations.workspaceId, ws), eq(invitations.status, "pending")))
      .orderBy(desc(invitations.createdAt));
    return { items: rows.map((r) => this.toInvitation(r)) };
  }

  async createInvitation(body: CreateInvitationBody): Promise<InvitationT> {
    const ws = this.tenant.workspace;
    const inviter = this.tenant.request.user;
    if (!inviter) throw AppError.unauthenticated();
    const email = body.email.trim().toLowerCase();

    const [existingMember] = await this.db
      .select({ id: members.id })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.workspaceId, ws.id), eq(users.email, email)))
      .limit(1);
    if (existingMember) {
      throw new AppError("CONFLICT", "This person is already a member", { details: { reason: "already_member" }, fields: { email: ["already_member"] } });
    }

    const [memberCount] = await this.db.select({ n: count() }).from(members).where(eq(members.workspaceId, ws.id));
    const [pendingCount] = await this.db
      .select({ n: count() })
      .from(invitations)
      .where(and(eq(invitations.workspaceId, ws.id), eq(invitations.status, "pending")));
    if ((memberCount?.n ?? 0) + (pendingCount?.n ?? 0) >= MAX_MEMBERS) {
      throw new AppError("PRECONDITION_FAILED", `A workspace can have at most ${MAX_MEMBERS} members in the pilot`, {
        details: { reason: "member_limit", limit: MAX_MEMBERS },
      });
    }
    if ((pendingCount?.n ?? 0) >= MAX_PENDING_INVITATIONS) {
      throw new AppError("RATE_LIMITED", "Too many pending invitations", { details: { reason: "pending_limit" } });
    }

    const id = uuidv7();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_DAYS * DAY_MS);
    await this.tenant.run(async (tx) => {
      // Re-inviting replaces any pending invitation for the same email.
      await tx
        .update(invitations)
        .set({ status: "canceled", updatedAt: now })
        .where(and(eq(invitations.workspaceId, ws.id), eq(invitations.email, email), eq(invitations.status, "pending")));
      await tx.insert(invitations).values({ id, workspaceId: ws.id, email, role: body.role, status: "pending", expiresAt, inviterId: inviter.id });
      await this.audit.record(null, "invitation.created", { type: "invitation", id }, { tx, diff: { email, role: body.role } });
    });

    await this.sendInvitation(id);
    return this.toInvitation(await this.loadInvitation(id));
  }

  async revokeInvitation(id: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    const inv = await this.loadInvitation(id);
    // Expired invitations (still "pending" in storage) can be revoked too.
    if (inv.status !== "pending") throw new AppError("CONFLICT", "Invitation is no longer pending", { details: { status: inv.status } });
    await this.tenant.run(async (tx) => {
      await tx
        .update(invitations)
        .set({ status: "canceled", updatedAt: new Date() })
        .where(and(eq(invitations.workspaceId, ws), eq(invitations.id, id)));
      await this.audit.record(null, "invitation.revoked", { type: "invitation", id }, { tx, diff: { email: inv.email, role: inv.role } });
    });
    return { ok: true };
  }

  async resendInvitation(id: string): Promise<InvitationT> {
    const ws = this.tenant.workspaceId;
    const inv = await this.loadInvitation(id);
    // Resending an expired invitation renews it for another INVITATION_TTL_DAYS.
    if (inv.status !== "pending") throw new AppError("CONFLICT", "Invitation is no longer pending", { details: { status: inv.status } });
    // Throttle: one email per minute per invitation.
    if (Date.now() - inv.updatedAt.getTime() < 60_000) {
      throw new AppError("RATE_LIMITED", "Please wait a minute before resending");
    }
    const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * DAY_MS);
    await this.tenant.run(async (tx) => {
      await tx
        .update(invitations)
        .set({ expiresAt, updatedAt: new Date() })
        .where(and(eq(invitations.workspaceId, ws), eq(invitations.id, id)));
      await this.audit.record(null, "invitation.resent", { type: "invitation", id }, { tx, diff: { email: inv.email } });
    });
    await this.sendInvitation(id);
    return this.toInvitation(await this.loadInvitation(id));
  }

  /** GET /invitations/:id/preview (public) — what the accept page shows before sign-in. */
  async previewInvitation(id: string): Promise<InvitationPreviewT> {
    const [row] = await this.db
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        status: invitations.status,
        expiresAt: invitations.expiresAt,
        workspaceName: workspaces.name,
        workspaceDeletedAt: workspaces.deletedAt,
        inviterName: users.name,
      })
      .from(invitations)
      .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
      .leftJoin(users, eq(users.id, invitations.inviterId))
      .where(eq(invitations.id, id))
      .limit(1);
    if (!row || row.workspaceDeletedAt) throw AppError.notFound("Invitation", id);
    return InvitationPreview.parse({
      id: row.id,
      workspaceName: row.workspaceName,
      inviterName: row.inviterName ?? null,
      email: row.email,
      role: row.role,
      status: invitationStatus(row.status, row.expiresAt),
      expiresAt: row.expiresAt.toISOString(),
    });
  }

  /** POST /invitations/:id/accept — signed-in user whose email matches the invitation. */
  async acceptInvitation(ctx: RequestContext, id: string): Promise<AcceptInvitationResponseT> {
    const user = ctx.user;
    if (!user) throw AppError.unauthenticated();

    const [inv] = await this.db
      .select({
        id: invitations.id,
        workspaceId: invitations.workspaceId,
        email: invitations.email,
        role: invitations.role,
        status: invitations.status,
        expiresAt: invitations.expiresAt,
        inviterId: invitations.inviterId,
        workspaceDeletedAt: workspaces.deletedAt,
        workspaceStatus: workspaces.status,
      })
      .from(invitations)
      .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
      .where(eq(invitations.id, id))
      .limit(1);
    if (!inv || inv.workspaceDeletedAt) throw AppError.notFound("Invitation", id);
    if (inv.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new AppError("FORBIDDEN", "This invitation was sent to a different email address", { details: { reason: "email_mismatch" } });
    }
    if (inv.workspaceStatus === "suspended") throw new AppError("WORKSPACE_SUSPENDED", "This workspace is suspended");

    const [existing] = await this.db
      .select({ role: members.role })
      .from(members)
      .where(and(eq(members.workspaceId, inv.workspaceId), eq(members.userId, user.id)))
      .limit(1);

    const status = invitationStatus(inv.status, inv.expiresAt);
    if (existing) {
      // Already a member (e.g. double click): treat as success and close the invitation.
      if (status === "pending") {
        await this.db.update(invitations).set({ status: "accepted", updatedAt: new Date() }).where(eq(invitations.id, id));
      }
      await this.activate(ctx, inv.workspaceId);
      return AcceptInvitationResponse.parse({ workspaceId: inv.workspaceId, role: existing.role });
    }
    if (status === "expired") throw new AppError("GONE", "This invitation has expired", { details: { reason: "expired" } });
    if (status !== "pending") throw new AppError("GONE", "This invitation is no longer valid", { details: { reason: status } });

    const role: MemberRole = inv.role === "owner" ? "admin" : inv.role;
    const memberId = uuidv7();
    await withWorkspace(this.db, inv.workspaceId, async (tx) => {
      // Conditional update guards against concurrent accepts.
      const updated = await tx
        .update(invitations)
        .set({ status: "accepted", updatedAt: new Date() })
        .where(and(eq(invitations.id, id), eq(invitations.status, "pending")))
        .returning({ id: invitations.id });
      if (updated.length === 0) throw new AppError("GONE", "This invitation is no longer valid");
      await tx.insert(members).values({ id: memberId, workspaceId: inv.workspaceId, userId: user.id, role, availability: "online", lastActiveAt: new Date() });
      await this.audit.record({ type: "user", userId: user.id }, "member.joined", { type: "member", id: memberId }, {
        tx,
        workspaceId: inv.workspaceId,
        impersonationId: null,
        diff: { invitationId: id, email: user.email, role },
      });
    });

    await this.activate(ctx, inv.workspaceId);
    if (inv.inviterId && inv.inviterId !== user.id) {
      void this.realtime.publishUser(inv.inviterId, {
        type: "notification",
        payload: {
          id: uuidv7(),
          kind: "invite_accepted",
          workspaceId: inv.workspaceId,
          titleKey: "notifications.inviteAccepted",
          params: { name: user.name },
          href: "/team",
        },
      });
    }
    return AcceptInvitationResponse.parse({ workspaceId: inv.workspaceId, role });
  }

  /* --------------------------------- helpers ------------------------------- */

  private async activate(ctx: RequestContext, workspaceId: string): Promise<void> {
    if (!ctx.session) return;
    await this.db.update(sessions).set({ activeWorkspaceId: workspaceId }).where(eq(sessions.id, ctx.session.id));
    ctx.session.activeWorkspaceId = workspaceId;
  }

  private async sendInvitation(id: string): Promise<void> {
    const [row] = await this.db
      .select({
        email: invitations.email,
        role: invitations.role,
        workspaceName: workspaces.name,
        defaultLocale: workspaces.defaultLocale,
        inviterName: users.name,
        inviterEmail: users.email,
      })
      .from(invitations)
      .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
      .leftJoin(users, eq(users.id, invitations.inviterId))
      .where(eq(invitations.id, id))
      .limit(1);
    if (!row) return;
    const message = invitationEmail({
      to: row.email,
      workspaceName: row.workspaceName,
      inviterName: row.inviterName ?? null,
      role: row.role,
      url: invitationUrl(this.env, id),
      locale: row.defaultLocale === "en" ? "en" : "bn",
      expiresInDays: INVITATION_TTL_DAYS,
    });
    try {
      await this.mailer.send(row.inviterEmail ? { ...message, replyTo: row.inviterEmail } : message);
    } catch (err) {
      // The invitation exists and can be resent / its link copied; surface a clear error to the UI.
      this.log.error({ err, invitationId: id, to: maskPii(row.email) }, "invitation email failed");
      throw new AppError("SERVICE_UNAVAILABLE", "The invitation was saved but the email could not be sent. Try resending.", {
        details: { reason: "email_failed", invitationId: id },
      });
    }
  }

  private memberQuery(executor: Executor) {
    return executor
      .select({
        id: members.id,
        userId: members.userId,
        role: members.role,
        availability: members.availability,
        createdAt: members.createdAt,
        lastActiveAt: members.lastActiveAt,
        name: users.name,
        email: users.email,
        image: users.image,
        lastLoginAt: users.lastLoginAt,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .$dynamic();
  }

  private async loadMember(memberId: string) {
    const ws = this.tenant.workspaceId;
    const [row] = await this.memberQuery(this.db)
      .where(and(eq(members.workspaceId, ws), eq(members.id, memberId)))
      .limit(1);
    if (!row) throw AppError.notFound("Member", memberId);
    return row;
  }

  private toMember(r: Awaited<ReturnType<TeamService["loadMember"]>>): MemberT {
    const lastActive = [r.lastActiveAt, r.lastLoginAt].filter((d): d is Date => d instanceof Date).sort((a, b) => b.getTime() - a.getTime())[0];
    return Member.parse({
      id: r.id,
      userId: r.userId,
      name: r.name,
      email: r.email,
      image: r.image ?? null,
      role: r.role,
      availability: r.availability,
      joinedAt: r.createdAt.toISOString(),
      lastActiveAt: lastActive ? lastActive.toISOString() : null,
    });
  }

  private invitationQuery() {
    return this.db
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        status: invitations.status,
        expiresAt: invitations.expiresAt,
        createdAt: invitations.createdAt,
        updatedAt: invitations.updatedAt,
        inviterId: invitations.inviterId,
        inviterName: users.name,
      })
      .from(invitations)
      .leftJoin(users, eq(users.id, invitations.inviterId))
      .$dynamic();
  }

  private async loadInvitation(id: string) {
    const ws = this.tenant.workspaceId;
    const [row] = await this.invitationQuery()
      .where(and(eq(invitations.workspaceId, ws), eq(invitations.id, id)))
      .limit(1);
    if (!row) throw AppError.notFound("Invitation", id);
    return row;
  }

  /** `r.status` is the stored Better Auth status; "expired" is derived from expires_at. */
  private toInvitation(r: Awaited<ReturnType<TeamService["loadInvitation"]>>): InvitationT {
    return Invitation.parse({
      id: r.id,
      email: r.email,
      role: r.role,
      status: invitationStatus(r.status, r.expiresAt),
      invitedBy: r.inviterId && r.inviterName ? { id: r.inviterId, name: r.inviterName } : null,
      expiresAt: r.expiresAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    });
  }
}
