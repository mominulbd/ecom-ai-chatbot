/**
 * Workspaces (= Better Auth "organizations"), members, invitations, platform admins,
 * impersonation sessions, audit logs and per-workspace sequences.
 */
import { sql } from "drizzle-orm";
import { bigint, index, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, timestamps, tsz } from "./_helpers.js";
import { actorType, availability, impersonationMode, memberRole, platformRole, workspaceStatus } from "./enums.js";
import { users } from "./auth.js";

export const workspaces = pgTable(
  "workspaces",
  {
    id: pk(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /** Better Auth organization.logo */
    logo: text("logo"),
    /** Better Auth organization.metadata (JSON string). */
    metadata: text("metadata"),
    businessType: text("business_type"),
    phone: text("phone"),
    timezone: text("timezone").notNull().default("Asia/Dhaka"),
    defaultLocale: text("default_locale").notNull().default("bn"),
    status: workspaceStatus("status").notNull().default("active"),
    suspendedReason: text("suspended_reason"),
    /** Plan key; L1 pilots are all "pilot" (billing arrives in L1.5). */
    plan: text("plan").notNull().default("pilot"),
    lastActiveAt: tsz("last_active_at"),
    ...timestamps(),
    deletedAt: tsz("deleted_at"),
  },
  (t) => [uniqueIndex("workspaces_slug_uq").on(t.slug)],
);

/** Better Auth organization "member". Not RLS-protected (authorization source; queried across workspaces by user). */
export const members = pgTable(
  "members",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("agent"),
    availability: availability("availability").notNull().default("offline"),
    lastActiveAt: tsz("last_active_at"),
    ...timestamps(),
  },
  (t) => [uniqueIndex("members_ws_user_uq").on(t.workspaceId, t.userId), index("members_user_idx").on(t.userId)],
);

/** Better Auth organization "invitation". */
export const invitations = pgTable(
  "invitations",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: memberRole("role").notNull().default("agent"),
    /** pending | accepted | rejected | canceled (Better Auth values). Expiry is derived from expires_at. */
    status: text("status").notNull().default("pending"),
    expiresAt: tsz("expires_at").notNull(),
    inviterId: uuid("inviter_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [index("invitations_ws_idx").on(t.workspaceId, t.status), index("invitations_email_idx").on(t.email)],
);

/** Platform (operator) admins for the admin console. */
export const platformAdmins = pgTable("platform_admins", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  role: platformRole("role").notNull().default("support"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
});

/** Support impersonation sessions: time-boxed, reason required, tenant-visible in audit logs. */
export const impersonationSessions = pgTable(
  "impersonation_sessions",
  {
    id: pk(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    mode: impersonationMode("mode").notNull().default("read_only"),
    reason: text("reason").notNull(),
    ticketRef: text("ticket_ref"),
    startedAt: tsz("started_at").notNull().defaultNow(),
    expiresAt: tsz("expires_at").notNull(),
    endedAt: tsz("ended_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("impersonation_admin_active_idx")
      .on(t.adminUserId, t.expiresAt)
      .where(sql`${t.endedAt} is null`),
    index("impersonation_ws_idx").on(t.workspaceId, t.startedAt),
  ],
);

/**
 * Append-only audit log. workspace_id null = platform-level action (admin console).
 * RLS: tenant rows visible within the workspace context; platform rows only with system bypass.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: pk(),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
    actorType: actorType("actor_type").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    impersonationId: uuid("impersonation_id").references(() => impersonationSessions.id, { onDelete: "set null" }),
    /** dot.case verb: channel.connected, member.role_changed, order.status_changed, admin.impersonation_started ... */
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    reason: text("reason"),
    /** Redacted before/after values. */
    diff: jsonb("diff").$type<Record<string, unknown>>(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    requestId: text("request_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_ws_created_idx").on(t.workspaceId, t.createdAt.desc()),
    index("audit_actor_idx").on(t.actorUserId, t.createdAt.desc()),
    index("audit_action_idx").on(t.action),
  ],
);

/** Per-workspace counters (order numbers). Increment with UPDATE ... RETURNING inside the tenant tx. */
export const workspaceSequences = pgTable(
  "workspace_sequences",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    value: bigint("value", { mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.name] })],
);
