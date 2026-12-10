import { randomInt } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type {
  ChannelType,
  ConnectFacebookPagesBody,
  ConnectInstagramBody,
  ConnectResult,
  FacebookPageOption,
  FacebookPagesResponse,
  OAuthCallbackBody,
  OAuthStartBody,
  OAuthStartResponse,
  WhatsAppEmbeddedSignupBody,
} from "@ecom/contracts";
import { FACEBOOK_LOGIN_SCOPES, REQUIRED_SCOPES, instagramWebhookFields, isMetaApiError, pageWebhookFields, type MetaChannels } from "@ecom/channels";
import { and, channelConnections, eq, inArray, isNull, type Tx } from "@ecom/db";
import { AppError, uuidv7, type ApiEnv, type KeyRing, type Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER, KEY_RING } from "../../config/config.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { ChannelHealthService } from "./channel-health.service.js";
import { ChannelsService } from "./channels.service.js";
import { encryptPin, encryptToken, settingsOf, writeChannelAudit, type ChannelSettings } from "./channel-records.js";
import { ConnectStateStore } from "./connect-state.js";
import { META_CHANNELS, meta } from "./meta.provider.js";

/** Where Meta redirects after login (must be whitelisted as Valid OAuth Redirect URIs in the Meta app). */
export const FACEBOOK_REDIRECT_PATH = "/channels/connect/facebook";
export const INSTAGRAM_REDIRECT_PATH = "/channels/connect/instagram";

interface UpsertInput {
  type: ChannelType;
  externalId: string;
  externalParentId: string | null;
  name: string;
  username: string | null;
  pictureUrl: string | null;
  token: string;
  tokenExpiresAt: Date | null;
  scopes: string[];
  settings: ChannelSettings;
  webhookSubscribed: boolean;
  /** Extra secrets to store encrypted with the row id (WA PIN). */
  pin?: string | null;
}

@Injectable()
export class ConnectService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly channels: ChannelsService,
    private readonly health: ChannelHealthService,
    private readonly state: ConnectStateStore,
    @Inject(META_CHANNELS) private readonly meta: MetaChannels,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(KEY_RING) private readonly keys: KeyRing,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  private redirectUri(path: string): string {
    return new URL(path, this.env.APP_URL).toString();
  }

  private requireFacebookApp(): void {
    if (!this.env.META_APP_ID || !this.env.META_APP_SECRET) {
      throw new AppError("SERVICE_UNAVAILABLE", "Facebook connect is not configured (META_APP_ID / META_APP_SECRET)");
    }
  }

  private requireInstagramApp(): void {
    if (!this.env.INSTAGRAM_APP_ID || !this.env.INSTAGRAM_APP_SECRET) {
      throw new AppError("SERVICE_UNAVAILABLE", "Instagram connect is not configured (INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET)");
    }
  }

  /* ------------------------------- shared helpers ------------------------------- */

  /** Live connections of these types/external ids in ANY workspace (unique-live constraint pre-check). */
  private liveElsewhere(types: ChannelType[], externalIds: string[]): Promise<Array<{ workspaceId: string; type: ChannelType; externalId: string }>> {
    if (externalIds.length === 0) return Promise.resolve([]);
    // Cross-tenant by necessity: an external account can be live in only one workspace. Reads ids only.
    return this.tenant.system((tx) =>
      tx
        .select({ workspaceId: channelConnections.workspaceId, type: channelConnections.type, externalId: channelConnections.externalId })
        .from(channelConnections)
        .where(and(inArray(channelConnections.type, types), inArray(channelConnections.externalId, externalIds), isNull(channelConnections.disconnectedAt))),
    );
  }

  private async assertNotElsewhere(types: ChannelType[], externalIds: string[]): Promise<void> {
    const ws = this.tenant.workspaceId;
    const conflicts = (await this.liveElsewhere(types, externalIds)).filter((r) => r.workspaceId !== ws);
    if (conflicts.length > 0) {
      throw AppError.conflict("This account is already connected to another workspace", {
        externalIds: [...new Set(conflicts.map((c) => c.externalId))],
      });
    }
  }

  /** Insert or refresh (reconnect) a live connection in the current workspace. Returns the row id. */
  private async upsert(tx: Tx, input: UpsertInput): Promise<{ id: string; created: boolean }> {
    const ws = this.tenant.workspaceId;
    const [existing] = await tx
      .select()
      .from(channelConnections)
      .where(
        and(
          eq(channelConnections.workspaceId, ws),
          eq(channelConnections.type, input.type),
          eq(channelConnections.externalId, input.externalId),
          isNull(channelConnections.disconnectedAt),
        ),
      )
      .limit(1);
    const id = existing?.id ?? uuidv7();
    const settings: ChannelSettings = { ...(existing ? settingsOf(existing) : {}), ...input.settings };
    if (input.pin) settings.encryptedPin = encryptPin(this.keys, ws, id, input.pin);
    const values = {
      name: input.name,
      externalParentId: input.externalParentId,
      username: input.username,
      pictureUrl: input.pictureUrl,
      encryptedToken: encryptToken(this.keys, ws, id, input.token),
      tokenExpiresAt: input.tokenExpiresAt,
      scopes: input.scopes,
      status: "active" as const,
      webhookSubscribed: input.webhookSubscribed,
      settings,
      lastError: null,
      lastErrorAt: null,
      health: null,
    };
    if (existing) {
      await tx
        .update(channelConnections)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(channelConnections.workspaceId, ws), eq(channelConnections.id, id)));
      return { id, created: false };
    }
    await tx.insert(channelConnections).values({
      id,
      workspaceId: ws,
      type: input.type,
      externalId: input.externalId,
      connectedBy: this.tenant.userId,
      connectedAt: new Date(),
      aiEnabled: true,
      ...values,
    });
    return { id, created: true };
  }

  private async persist(inputs: UpsertInput[]): Promise<string[]> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    try {
      return await this.tenant.run(async (tx) => {
        const ids: string[] = [];
        for (const input of inputs) {
          const { id, created } = await this.upsert(tx, input);
          ids.push(id);
          await writeChannelAudit(tx, ctx, ws, created ? "channel.connected" : "channel.reconnected", id, {
            type: input.type,
            externalId: input.externalId,
            name: input.name,
          });
        }
        return ids;
      });
    } catch (err) {
      // Unique-live index race: the account was connected elsewhere between the check and the insert.
      if ((err as { code?: string }).code === "23505") throw AppError.conflict("This account is already connected to another workspace");
      throw err;
    }
  }

  /** Runs health checks (best effort) and returns fresh DTOs. */
  private async finish(ids: string[]): Promise<ConnectResult> {
    const ws = this.tenant.workspaceId;
    await Promise.allSettled(ids.map((id) => this.health.check(ws, id, { force: true })));
    return { items: await this.channels.getMany(ids) };
  }

  /* ------------------------------ Facebook Pages ------------------------------- */

  async facebookStart(body: OAuthStartBody): Promise<OAuthStartResponse> {
    this.requireFacebookApp();
    const state = await this.state.createState({ kind: "facebook", workspaceId: this.tenant.workspaceId, userId: this.tenant.userId, returnTo: body.returnTo });
    const url = this.meta.oauth.facebookLoginUrl({
      redirectUri: this.redirectUri(FACEBOOK_REDIRECT_PATH),
      state,
      configId: this.env.META_FLB_CONFIG_ID || null,
      scopes: FACEBOOK_LOGIN_SCOPES,
    });
    return { url, state };
  }

  async facebookCallback(body: OAuthCallbackBody): Promise<FacebookPagesResponse> {
    this.requireFacebookApp();
    const ws = this.tenant.workspaceId;
    const userId = this.tenant.userId;
    await this.state.consumeState(body.state, { kind: "facebook", workspaceId: ws, userId });

    const short = await meta(() => this.meta.oauth.exchangeFacebookCode(body.code, this.redirectUri(FACEBOOK_REDIRECT_PATH)));
    // Long-lived user token -> /me/accounts returns non-expiring Page tokens. System-user tokens (FLB
    // "system user" configs) are already long-lived; exchanging them fails harmlessly.
    const userToken = await this.meta.oauth
      .longLivedUserToken(short.accessToken)
      .then((r) => r.accessToken)
      .catch(() => short.accessToken);
    const [me, granted, pages] = await meta(() =>
      Promise.all([this.meta.oauth.facebookMe(userToken), this.meta.oauth.grantedPermissions(userToken).catch(() => [] as string[]), this.meta.oauth.listPages(userToken)]),
    );

    const live = await this.liveElsewhere(["messenger", "fb_comments"], pages.map((p) => p.id));
    const required = [...new Set([...REQUIRED_SCOPES.messenger, ...REQUIRED_SCOPES.fb_comments])];
    const missingPermissions = granted.length > 0 ? required.filter((s) => !granted.includes(s)) : [];

    const connectSessionId = await this.state.saveFacebookSession({
      workspaceId: ws,
      userId,
      metaUserId: me.id,
      grantedScopes: granted,
      pages: pages.map((p) => ({ id: p.id, name: p.name, category: p.category, pictureUrl: p.pictureUrl, accessToken: p.accessToken, tasks: p.tasks, instagram: p.instagram })),
    });

    const options: FacebookPageOption[] = pages.map((p) => {
      const rows = live.filter((r) => r.externalId === p.id);
      const pageMissing: string[] = [...missingPermissions];
      if (!p.accessToken) pageMissing.push("page_access_token");
      if (p.tasks.length > 0 && !p.tasks.includes("MESSAGING") && !p.tasks.includes("MANAGE")) pageMissing.push("task:MESSAGING");
      return {
        pageId: p.id,
        name: p.name,
        pictureUrl: p.pictureUrl,
        category: p.category,
        alreadyConnected: rows.some((r) => r.workspaceId === ws),
        connectedElsewhere: rows.some((r) => r.workspaceId !== ws),
        instagram: p.instagram,
        missingPermissions: pageMissing,
      };
    });
    return { connectSessionId, pages: options };
  }

  async facebookConnectPages(body: ConnectFacebookPagesBody): Promise<ConnectResult> {
    this.requireFacebookApp();
    const ws = this.tenant.workspaceId;
    const session = await this.state.loadFacebookSession(body.connectSessionId, { workspaceId: ws, userId: this.tenant.userId });
    const selected = [...new Set(body.pageIds)].map((id) => {
      const page = session.pages.find((p) => p.id === id);
      if (!page) throw AppError.badRequest(`Page ${id} was not granted in this Facebook session`, { pageId: id });
      if (!page.accessToken) throw new AppError("PRECONDITION_FAILED", `No Page token for ${page.name}: you need full control (MESSAGING task) of the Page`, { details: { pageId: id } });
      return page as typeof page & { accessToken: string };
    });

    const types: ChannelType[] = body.enableComments ? ["messenger", "fb_comments"] : ["messenger"];
    await this.assertNotElsewhere(["messenger", "fb_comments"], selected.map((p) => p.id));

    // Keep comments subscribed if a live fb_comments row already exists for the Page in this workspace.
    const existingComments = new Set(
      (await this.liveElsewhere(["fb_comments"], selected.map((p) => p.id))).filter((r) => r.workspaceId === ws).map((r) => r.externalId),
    );

    // Subscribe first: proves the token + permissions work before anything is stored.
    for (const page of selected) {
      const fields = pageWebhookFields({ messenger: true, comments: body.enableComments || existingComments.has(page.id) });
      await meta(() => this.meta.oauth.subscribePage(page.id, page.accessToken, fields));
    }

    const inputs: UpsertInput[] = selected.flatMap((page) =>
      types.map((type) => ({
        type,
        externalId: page.id,
        externalParentId: null,
        name: page.name,
        username: null,
        pictureUrl: page.pictureUrl,
        token: page.accessToken,
        tokenExpiresAt: null,
        scopes: session.grantedScopes,
        settings: { metaUserId: session.metaUserId, pageTasks: page.tasks, category: page.category },
        webhookSubscribed: true,
      })),
    );
    const ids = await this.persist(inputs);
    this.log.info({ pages: selected.map((p) => p.id), types }, "facebook pages connected");
    return this.finish(ids);
  }

  /* -------------------------------- Instagram -------------------------------- */

  async instagramStart(body: OAuthStartBody): Promise<OAuthStartResponse> {
    this.requireInstagramApp();
    const state = await this.state.createState({ kind: "instagram", workspaceId: this.tenant.workspaceId, userId: this.tenant.userId, returnTo: body.returnTo });
    const url = this.meta.oauth.instagramLoginUrl({ redirectUri: this.redirectUri(INSTAGRAM_REDIRECT_PATH), state });
    return { url, state };
  }

  async instagramConnect(body: ConnectInstagramBody): Promise<ConnectResult> {
    this.requireInstagramApp();
    const ws = this.tenant.workspaceId;
    await this.state.consumeState(body.state, { kind: "instagram", workspaceId: ws, userId: this.tenant.userId });

    const short = await meta(() => this.meta.oauth.exchangeInstagramCode(body.code, this.redirectUri(INSTAGRAM_REDIRECT_PATH)));
    const long = await meta(() => this.meta.oauth.instagramLongLivedToken(short.accessToken));
    const account = await meta(() => this.meta.oauth.instagramMe(long.accessToken));
    if (account.accountType && !["BUSINESS", "MEDIA_CREATOR", "CREATOR"].includes(account.accountType.toUpperCase())) {
      throw new AppError("PRECONDITION_FAILED", "Only Instagram professional (Business or Creator) accounts can be connected", {
        details: { accountType: account.accountType },
      });
    }
    const missing = REQUIRED_SCOPES.instagram.filter((s) => short.permissions.length > 0 && !short.permissions.includes(s));
    if (missing.length > 0) {
      throw new AppError("PRECONDITION_FAILED", "Instagram permissions were not granted", { details: { missingPermissions: missing } });
    }
    const commentsEnabled = body.enableComments && (short.permissions.length === 0 || short.permissions.includes("instagram_business_manage_comments"));

    await this.assertNotElsewhere(["instagram"], [account.userId]);
    await meta(() => this.meta.oauth.subscribeInstagram(account.userId, long.accessToken, instagramWebhookFields(commentsEnabled)));

    const ids = await this.persist([
      {
        type: "instagram",
        externalId: account.userId,
        externalParentId: null,
        name: account.name || account.username,
        username: account.username || null,
        pictureUrl: account.pictureUrl,
        token: long.accessToken,
        tokenExpiresAt: long.expiresIn ? new Date(Date.now() + long.expiresIn * 1000) : null,
        scopes: short.permissions,
        settings: { commentsEnabled, accountType: account.accountType, appScopedId: account.appScopedId, metaUserId: short.userId },
        webhookSubscribed: true,
      },
    ]);
    this.log.info({ igUserId: account.userId }, "instagram connected");
    return this.finish(ids);
  }

  /* ------------------------- WhatsApp Embedded Signup ------------------------- */

  async whatsappEmbeddedSignup(body: WhatsAppEmbeddedSignupBody): Promise<ConnectResult> {
    this.requireFacebookApp();
    if (!this.env.META_WA_ES_CONFIG_ID) throw new AppError("SERVICE_UNAVAILABLE", "WhatsApp Embedded Signup is not configured (META_WA_ES_CONFIG_ID)");

    const { accessToken } = await meta(() => this.meta.oauth.exchangeWhatsAppCode(body.code));
    const [account, phone] = await meta(() =>
      Promise.all([this.meta.oauth.whatsappAccount(body.wabaId, accessToken), this.meta.oauth.whatsappPhone(body.phoneNumberId, accessToken)]),
    );
    const debug = await this.meta.oauth.debugToken(accessToken).catch(() => null);

    await this.assertNotElsewhere(["whatsapp"], [body.phoneNumberId]);
    await meta(() => this.meta.oauth.subscribeWaba(body.wabaId, accessToken));

    // Cloud API numbers must be registered (two-step PIN). Coexistence numbers stay on the WhatsApp Business
    // app and must NOT be registered. A failed registration is retried by the health check.
    let pin: string | null = null;
    let registered = body.coexistence;
    let registrationError: string | null = null;
    if (!body.coexistence) {
      pin = String(randomInt(0, 1_000_000)).padStart(6, "0");
      try {
        await this.meta.oauth.registerPhone(body.phoneNumberId, accessToken, pin);
        registered = true;
      } catch (err) {
        registrationError = isMetaApiError(err) ? `${err.shortCode} ${err.message}` : (err as Error).message;
        this.log.warn({ phoneNumberId: body.phoneNumberId, err: registrationError }, "whatsapp number registration failed");
      }
    }

    // Coexistence: request contacts + 6-month history sync (each only once, within 24 h of onboarding).
    let contactsSyncRequestId: string | null = null;
    let historySyncRequestId: string | null = null;
    let coexistenceSyncError: string | null = null;
    if (body.coexistence) {
      try {
        contactsSyncRequestId = await this.meta.oauth.requestCoexistenceSync(body.phoneNumberId, accessToken, "smb_app_state_sync");
        historySyncRequestId = await this.meta.oauth.requestCoexistenceSync(body.phoneNumberId, accessToken, "history");
      } catch (err) {
        coexistenceSyncError = isMetaApiError(err) ? `${err.shortCode} ${err.message}` : (err as Error).message;
        this.log.warn({ phoneNumberId: body.phoneNumberId, err: coexistenceSyncError }, "whatsapp coexistence sync request failed");
      }
    }

    const ids = await this.persist([
      {
        type: "whatsapp",
        externalId: body.phoneNumberId,
        externalParentId: body.wabaId,
        name: phone.verifiedName ?? account.name ?? phone.displayPhoneNumber ?? body.phoneNumberId,
        username: phone.displayPhoneNumber,
        pictureUrl: null,
        token: accessToken,
        tokenExpiresAt: debug?.expiresAt ?? null,
        scopes: debug?.scopes ?? [],
        settings: {
          coexistence: body.coexistence,
          wabaId: body.wabaId,
          wabaName: account.name,
          businessId: body.businessId ?? null,
          displayPhoneNumber: phone.displayPhoneNumber,
          verifiedName: phone.verifiedName,
          qualityRating: phone.qualityRating,
          messagingTier: phone.messagingTier,
          registered,
          registrationError,
          contactsSyncRequestId,
          historySyncRequestId,
          coexistenceSyncError,
          ...(debug?.userId ? { metaUserId: debug.userId } : {}),
        },
        webhookSubscribed: true,
        pin,
      },
    ]);
    this.log.info({ phoneNumberId: body.phoneNumberId, wabaId: body.wabaId, coexistence: body.coexistence, registered }, "whatsapp connected");
    return this.finish(ids);
  }
}
