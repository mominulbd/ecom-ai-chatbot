/**
 * Better Auth instance (email + password, Google OAuth, server-side sessions in Postgres,
 * organization plugin mapped onto workspaces/members/invitations).
 *
 * Mounted on Fastify at /api/auth/* (see auth.handler.ts). The web app calls it through the same origin
 * (Next rewrites in dev, Caddy in prod), so cookies are first-party.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins/organization";
import { createAccessControl } from "better-auth/plugins/access";
import { AUTH_BASE_PATH } from "@ecom/contracts";
import { eq, ensureWorkspaceDefaults, schema, users, withWorkspace, workspaces, type Database } from "@ecom/db";
import { uuidv7, type ApiEnv, type Logger } from "@ecom/shared";
import { invitationEmail, passwordResetEmail, verifyEmailEmail } from "./emails.js";
import type { Mailer } from "./mailer.js";

/** Workspace permission statements used by Better Auth's organization endpoints. App-level RBAC uses @Roles(). */
const statements = {
  organization: ["update", "delete"],
  member: ["create", "update", "delete"],
  invitation: ["create", "cancel"],
} as const;
const ac = createAccessControl(statements);
const roles = {
  owner: ac.newRole({ organization: ["update", "delete"], member: ["create", "update", "delete"], invitation: ["create", "cancel"] }),
  admin: ac.newRole({ organization: ["update"], member: ["create", "update", "delete"], invitation: ["create", "cancel"] }),
  agent: ac.newRole({ organization: [], member: [], invitation: [] }),
};

/** Invitations live for 7 days (Better Auth organization plugin + POST /invitations). */
export const INVITATION_TTL_DAYS = 7;

/** Public URL of the accept-invite page (apps/web /invite/[id]). */
export function invitationUrl(env: Pick<ApiEnv, "APP_URL">, invitationId: string): string {
  return `${env.APP_URL.replace(/\/$/, "")}/invite/${invitationId}`;
}

export interface AuthDeps {
  db: Database;
  env: ApiEnv;
  log: Logger;
  /** Transactional mailer (password reset, verification, invitations created through Better Auth endpoints). */
  mailer?: Mailer;
}

const userLocale = (user: object): "bn" | "en" => ((user as { locale?: unknown }).locale === "en" ? "en" : "bn");

export function createAuth({ db, env, log, mailer }: AuthDeps) {
  const baseURL = env.BETTER_AUTH_URL ?? env.APP_URL;
  /** Fire-and-forget send (never leaks timing / never fails the auth request). */
  const deliver = (message: Parameters<Mailer["send"]>[0]) => {
    if (!mailer) {
      log.warn({ tag: message.tag }, "no mailer configured; email dropped");
      return;
    }
    void mailer.send(message).catch((err: unknown) => log.error({ err, tag: message.tag }, "email delivery failed"));
  };
  const trustedOrigins = [env.APP_URL, env.ADMIN_URL, ...env.CORS_ORIGINS].filter((o): o is string => Boolean(o));

  return betterAuth({
    appName: "Ecom AI Chat",
    baseURL,
    basePath: AUTH_BASE_PATH,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: "pg",
      usePlural: true,
      schema: {
        users: schema.users,
        sessions: schema.sessions,
        accounts: schema.accounts,
        verifications: schema.verifications,
        workspaces: schema.workspaces,
        members: schema.members,
        invitations: schema.invitations,
      },
    }),
    user: {
      additionalFields: {
        locale: { type: "string", required: false, defaultValue: "bn", input: true },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        deliver(passwordResetEmail({ to: user.email, name: user.name, url, locale: userLocale(user) }));
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 24 * 3600,
      sendVerificationEmail: async ({ user, url }) => {
        deliver(verifyEmailEmail({ to: user.email, name: user.name, url, locale: userLocale(user) }));
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Track last sign-in for the admin console / team list (best effort).
          after: async (session) => {
            await db
              .update(users)
              .set({ lastLoginAt: new Date() })
              .where(eq(users.id, String(session.userId)))
              .catch((err: unknown) => log.warn({ err }, "failed to record last login"));
          },
        },
      },
    },
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" } }
        : {},
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    session: {
      expiresIn: env.SESSION_TTL_DAYS * 86_400,
      updateAge: 86_400,
      // Disabled: /me/active-workspace and role changes must take effect immediately (server-side sessions).
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: env.NODE_ENV === "production",
      window: 60,
      max: 100,
    },
    advanced: {
      // Must match AUTH_COOKIE_PREFIX in apps/web (proxy.ts session gate); default "ecom" on both sides.
      cookiePrefix: "ecom",
      useSecureCookies: env.NODE_ENV === "production",
      ...(env.COOKIE_DOMAIN ? { crossSubDomainCookies: { enabled: true, domain: env.COOKIE_DOMAIN } } : {}),
      database: {
        generateId: () => uuidv7(),
      },
    },
    plugins: [
      organization({
        ac,
        roles,
        creatorRole: "owner",
        allowUserToCreateOrganization: true,
        invitationExpiresIn: INVITATION_TTL_DAYS * 86_400,
        cancelPendingInvitationsOnReInvite: true,
        organizationHooks: {
          // Every workspace gets its defaults (ai_settings, delivery zones, playbooks, order sequence),
          // whichever path created it (POST /api/v1/workspaces or Better Auth's organization/create).
          afterCreateOrganization: async ({ organization: org }) => {
            await withWorkspace(db, org.id, (tx) => ensureWorkspaceDefaults(tx, org.id, org.name));
          },
        },
        schema: {
          session: { fields: { activeOrganizationId: "activeWorkspaceId" } },
          // usePlural appends "s": workspace -> workspaces, member -> members, invitation -> invitations.
          organization: { modelName: "workspace" },
          member: { fields: { organizationId: "workspaceId" } },
          invitation: { fields: { organizationId: "workspaceId" } },
        },
        // Used only when an invitation is created through Better Auth's own /organization/invite-member endpoint;
        // the app's POST /api/v1/invitations (team module) sends the same email itself.
        async sendInvitationEmail(data) {
          const [ws] = await db
            .select({ defaultLocale: workspaces.defaultLocale })
            .from(workspaces)
            .where(eq(workspaces.id, data.organization.id))
            .limit(1);
          const role = String(data.role);
          deliver(
            invitationEmail({
              to: data.email,
              workspaceName: data.organization.name,
              inviterName: data.inviter.user.name,
              role: role === "owner" || role === "admin" ? role : "agent",
              url: invitationUrl(env, data.id),
              locale: ws?.defaultLocale === "en" ? "en" : "bn",
              expiresInDays: INVITATION_TTL_DAYS,
            }),
          );
        },
      }),
    ],
    logger: {
      level: env.NODE_ENV === "production" ? "warn" : "info",
      log: (level, message, ...args) => {
        log[level]({ args }, `[better-auth] ${message}`);
      },
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
