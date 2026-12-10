/**
 * Meta connect flows and asset management:
 *   - Facebook Login for Business (Pages: Messenger + comments): dialog URL, code exchange, long-lived user token,
 *     page list with non-expiring page tokens, Page webhook subscription.
 *   - Instagram API with Instagram Login: authorize URL, code exchange, 60-day long-lived token + refresh,
 *     account profile, webhook subscription.
 *   - WhatsApp Embedded Signup: code -> business token, WABA/phone lookup, WABA subscription, number
 *     registration, Coexistence history/contacts sync.
 *   - debug_token for health checks.
 */
import { MetaApiError } from "./errors.js";
import type { GraphClient } from "./graph.js";

/* --------------------------------- constants -------------------------------- */

/** Permissions requested via Facebook Login for Business (used when no FLB configuration id is set). */
export const FACEBOOK_LOGIN_SCOPES = [
  "pages_show_list",
  "pages_messaging",
  "pages_manage_metadata",
  "pages_read_engagement",
  "pages_manage_engagement",
  "pages_read_user_content",
  "business_management",
] as const;

export const INSTAGRAM_LOGIN_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
] as const;

/** Permissions each connection type needs to work. */
export const REQUIRED_SCOPES = {
  messenger: ["pages_messaging", "pages_manage_metadata", "pages_show_list"],
  fb_comments: ["pages_read_engagement", "pages_manage_engagement", "pages_read_user_content", "pages_manage_metadata"],
  instagram: ["instagram_business_basic", "instagram_business_manage_messages"],
  instagramComments: ["instagram_business_manage_comments"],
  whatsapp: ["whatsapp_business_messaging", "whatsapp_business_management"],
} as const;

/** Page webhook fields for Messenger. */
export const MESSENGER_WEBHOOK_FIELDS = [
  "messages",
  "messaging_postbacks",
  "message_echoes",
  "message_reads",
  "message_deliveries",
  "message_reactions",
  "messaging_referrals",
  "messaging_optins",
  "messaging_handovers",
  "standby",
] as const;
/** Page webhook fields for comments. */
export const COMMENTS_WEBHOOK_FIELDS = ["feed"] as const;

/** Instagram Login webhook fields. */
export const INSTAGRAM_WEBHOOK_FIELDS = [
  "messages",
  "messaging_postbacks",
  "messaging_seen",
  "message_reactions",
  "messaging_referral",
  "messaging_optins",
  "messaging_handover",
  "standby",
] as const;
export const INSTAGRAM_COMMENT_WEBHOOK_FIELDS = ["comments", "live_comments"] as const;

/** Page fields for the given live connection types on one Page. */
export function pageWebhookFields(types: { messenger: boolean; comments: boolean }): string[] {
  return [...(types.messenger ? MESSENGER_WEBHOOK_FIELDS : []), ...(types.comments ? COMMENTS_WEBHOOK_FIELDS : [])];
}

export function instagramWebhookFields(commentsEnabled: boolean): string[] {
  return [...INSTAGRAM_WEBHOOK_FIELDS, ...(commentsEnabled ? INSTAGRAM_COMMENT_WEBHOOK_FIELDS : [])];
}

/* ----------------------------------- types ---------------------------------- */

export interface TokenResult {
  accessToken: string;
  /** Seconds until expiry, null = no expiry reported (non-expiring). */
  expiresIn: number | null;
}

export interface FacebookPageInfo {
  id: string;
  name: string;
  category: string | null;
  pictureUrl: string | null;
  /** Page access token (non-expiring when obtained from a long-lived user token). */
  accessToken: string | null;
  /** Tasks the user can perform on the Page (MESSAGING, MODERATE, MANAGE...). */
  tasks: string[];
  instagram: { igUserId: string; username: string } | null;
}

export interface InstagramAccountInfo {
  /** IG professional account id (= webhook entry.id). */
  userId: string;
  /** App-scoped id returned as `id`. */
  appScopedId: string | null;
  username: string;
  name: string | null;
  pictureUrl: string | null;
  accountType: string | null;
}

export interface WhatsAppPhoneInfo {
  id: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: "GREEN" | "YELLOW" | "RED" | "UNKNOWN";
  messagingTier: string | null;
  platformType: string | null;
  codeVerificationStatus: string | null;
  nameStatus: string | null;
  isOnBizApp: boolean | null;
}

export interface WhatsAppAccountInfo {
  id: string;
  name: string | null;
  currency: string | null;
  timezoneId: string | null;
}

export interface DebugTokenInfo {
  isValid: boolean;
  appId: string | null;
  type: string | null;
  userId: string | null;
  /** null = never expires. */
  expiresAt: Date | null;
  dataAccessExpiresAt: Date | null;
  scopes: string[];
  granularScopes: Array<{ scope: string; targetIds: string[] }>;
  error: string | null;
}

export interface SubscriptionInfo {
  subscribed: boolean;
  fields: string[];
}

function qualityRating(v: unknown): WhatsAppPhoneInfo["qualityRating"] {
  return v === "GREEN" || v === "YELLOW" || v === "RED" ? v : "UNKNOWN";
}

function epochToDate(v: unknown): Date | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000);
}

function normalizeScopes(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string") return v.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

/* ----------------------------------- client ---------------------------------- */

export class MetaOAuth {
  constructor(private readonly graph: GraphClient) {}

  private get cfg() {
    return this.graph.config;
  }

  private requireApp(): void {
    if (!this.cfg.appId || !this.cfg.appSecret) {
      throw new MetaApiError({ kind: "invalid_request", message: "Meta app is not configured (META_APP_ID / META_APP_SECRET)" });
    }
  }

  private requireInstagramApp(): void {
    if (!this.cfg.instagramAppId || !this.cfg.instagramAppSecret) {
      throw new MetaApiError({ kind: "invalid_request", message: "Instagram app is not configured (INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET)" });
    }
  }

  /* ------------------------------ Facebook Login ------------------------------ */

  /** Facebook Login for Business dialog. Prefer `configId` (FLB configuration); falls back to scopes. */
  facebookLoginUrl(p: { redirectUri: string; state: string; configId?: string | null; scopes?: readonly string[] }): string {
    this.requireApp();
    const url = new URL(`https://www.facebook.com/${this.graph.version}/dialog/oauth`);
    url.searchParams.set("client_id", this.cfg.appId);
    url.searchParams.set("redirect_uri", p.redirectUri);
    url.searchParams.set("state", p.state);
    url.searchParams.set("response_type", "code");
    if (p.configId) {
      url.searchParams.set("config_id", p.configId);
      url.searchParams.set("override_default_response_type", "true");
    } else {
      url.searchParams.set("scope", (p.scopes ?? FACEBOOK_LOGIN_SCOPES).join(","));
      url.searchParams.set("auth_type", "rerequest");
    }
    return url.toString();
  }

  /** Exchanges an OAuth code. `redirectUri` must equal the dialog's; omit it for JS SDK (Embedded Signup) codes. */
  async exchangeFacebookCode(code: string, redirectUri?: string): Promise<TokenResult> {
    this.requireApp();
    const r = await this.graph.get<{ access_token?: string; expires_in?: number }>("/oauth/access_token", {
      query: { client_id: this.cfg.appId, client_secret: this.cfg.appSecret, code, redirect_uri: redirectUri },
    });
    if (!r.access_token) throw new MetaApiError({ kind: "token_invalid", message: "Meta did not return an access token" });
    return { accessToken: r.access_token, expiresIn: r.expires_in ?? null };
  }

  /** Short-lived user token -> long-lived (~60 days). Page tokens fetched with it don't expire. */
  async longLivedUserToken(shortToken: string): Promise<TokenResult> {
    this.requireApp();
    const r = await this.graph.get<{ access_token?: string; expires_in?: number }>("/oauth/access_token", {
      query: { grant_type: "fb_exchange_token", client_id: this.cfg.appId, client_secret: this.cfg.appSecret, fb_exchange_token: shortToken },
    });
    if (!r.access_token) throw new MetaApiError({ kind: "token_invalid", message: "Meta did not return a long-lived token" });
    return { accessToken: r.access_token, expiresIn: r.expires_in ?? null };
  }

  async facebookMe(userToken: string): Promise<{ id: string; name: string | null }> {
    const r = await this.graph.get<{ id?: string; name?: string }>("/me", { token: userToken, query: { fields: "id,name" } });
    if (!r.id) throw new MetaApiError({ kind: "unknown", message: "Meta did not return the user id" });
    return { id: r.id, name: r.name ?? null };
  }

  async grantedPermissions(userToken: string): Promise<string[]> {
    const list = await this.graph.paginate<{ permission?: string; status?: string }>("/me/permissions", { token: userToken });
    return list.filter((p) => p.status === "granted" && p.permission).map((p) => p.permission as string);
  }

  async listPages(userToken: string): Promise<FacebookPageInfo[]> {
    const rows = await this.graph.paginate<{
      id?: string;
      name?: string;
      category?: string;
      access_token?: string;
      tasks?: string[];
      picture?: { data?: { url?: string } };
      instagram_business_account?: { id?: string; username?: string };
    }>(
      "/me/accounts",
      {
        token: userToken,
        query: { fields: "id,name,category,access_token,tasks,picture.type(large){url},instagram_business_account{id,username}", limit: 100 },
      },
      300,
    );
    return rows
      .filter((r): r is typeof r & { id: string } => Boolean(r.id))
      .map((r) => ({
        id: r.id,
        name: r.name ?? r.id,
        category: r.category ?? null,
        pictureUrl: r.picture?.data?.url ?? null,
        accessToken: r.access_token ?? null,
        tasks: r.tasks ?? [],
        instagram: r.instagram_business_account?.id
          ? { igUserId: r.instagram_business_account.id, username: r.instagram_business_account.username ?? "" }
          : null,
      }));
  }

  async subscribePage(pageId: string, pageToken: string, fields: readonly string[]): Promise<void> {
    if (fields.length === 0) return this.unsubscribePage(pageId, pageToken);
    const r = await this.graph.post<{ success?: boolean }>(`/${pageId}/subscribed_apps`, {
      token: pageToken,
      query: { subscribed_fields: fields.join(",") },
    });
    if (r.success === false) throw new MetaApiError({ kind: "unknown", message: "Page webhook subscription was not accepted" });
  }

  async unsubscribePage(pageId: string, pageToken: string): Promise<void> {
    await this.graph.delete(`/${pageId}/subscribed_apps`, { token: pageToken });
  }

  async pageSubscription(pageId: string, pageToken: string): Promise<SubscriptionInfo> {
    const r = await this.graph.get<{ data?: Array<{ id?: string; subscribed_fields?: string[] }> }>(`/${pageId}/subscribed_apps`, { token: pageToken });
    const ours = (r.data ?? []).find((a) => a.id === this.cfg.appId);
    return { subscribed: Boolean(ours), fields: ours?.subscribed_fields ?? [] };
  }

  /* ------------------------------ Instagram Login ------------------------------ */

  instagramLoginUrl(p: { redirectUri: string; state: string; scopes?: readonly string[] }): string {
    this.requireInstagramApp();
    const url = new URL("https://www.instagram.com/oauth/authorize");
    url.searchParams.set("client_id", this.cfg.instagramAppId);
    url.searchParams.set("redirect_uri", p.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", (p.scopes ?? INSTAGRAM_LOGIN_SCOPES).join(","));
    url.searchParams.set("state", p.state);
    url.searchParams.set("enable_fb_login", "0");
    url.searchParams.set("force_authentication", "1");
    return url.toString();
  }

  async exchangeInstagramCode(code: string, redirectUri: string): Promise<{ accessToken: string; userId: string; permissions: string[] }> {
    this.requireInstagramApp();
    // Instagram appends "#_" to the code in the redirect.
    const clean = code.replace(/#_$/, "");
    const r = await this.graph.request<{
      access_token?: string;
      user_id?: string | number;
      permissions?: string | string[];
      data?: Array<{ access_token?: string; user_id?: string | number; permissions?: string | string[] }>;
    }>({
      method: "POST",
      absolute: true,
      path: "https://api.instagram.com/oauth/access_token",
      form: {
        client_id: this.cfg.instagramAppId,
        client_secret: this.cfg.instagramAppSecret,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code: clean,
      },
    });
    const row = r.data?.[0] ?? r;
    if (!row.access_token || row.user_id === undefined) throw new MetaApiError({ kind: "token_invalid", message: "Instagram did not return an access token" });
    return { accessToken: row.access_token, userId: String(row.user_id), permissions: normalizeScopes(row.permissions) };
  }

  /** Short-lived IG token -> 60-day long-lived token. */
  async instagramLongLivedToken(shortToken: string): Promise<TokenResult> {
    this.requireInstagramApp();
    const r = await this.graph.get<{ access_token?: string; expires_in?: number }>("/access_token", {
      host: "instagram",
      versioned: false,
      query: { grant_type: "ig_exchange_token", client_secret: this.cfg.instagramAppSecret, access_token: shortToken },
    });
    if (!r.access_token) throw new MetaApiError({ kind: "token_invalid", message: "Instagram did not return a long-lived token" });
    return { accessToken: r.access_token, expiresIn: r.expires_in ?? null };
  }

  /** Refreshes a long-lived IG token (must be >= 24 h old and unexpired). */
  async refreshInstagramToken(token: string): Promise<TokenResult> {
    const r = await this.graph.get<{ access_token?: string; expires_in?: number }>("/refresh_access_token", {
      host: "instagram",
      versioned: false,
      query: { grant_type: "ig_refresh_token", access_token: token },
    });
    if (!r.access_token) throw new MetaApiError({ kind: "token_invalid", message: "Instagram did not return a refreshed token" });
    return { accessToken: r.access_token, expiresIn: r.expires_in ?? null };
  }

  async instagramMe(token: string): Promise<InstagramAccountInfo> {
    const r = await this.graph.get<{ id?: string; user_id?: string | number; username?: string; name?: string; profile_picture_url?: string; account_type?: string }>(
      "/me",
      { host: "instagram", token, bearer: true, query: { fields: "id,user_id,username,name,profile_picture_url,account_type" } },
    );
    const userId = r.user_id !== undefined ? String(r.user_id) : r.id;
    if (!userId) throw new MetaApiError({ kind: "unknown", message: "Instagram did not return the account id" });
    return {
      userId,
      appScopedId: r.id ?? null,
      username: r.username ?? "",
      name: r.name ?? null,
      pictureUrl: r.profile_picture_url ?? null,
      accountType: r.account_type ?? null,
    };
  }

  async subscribeInstagram(igUserId: string, token: string, fields: readonly string[]): Promise<void> {
    const r = await this.graph.post<{ success?: boolean }>(`/${igUserId}/subscribed_apps`, {
      host: "instagram",
      token,
      bearer: true,
      query: { subscribed_fields: fields.join(",") },
    });
    if (r.success === false) throw new MetaApiError({ kind: "unknown", message: "Instagram webhook subscription was not accepted" });
  }

  async unsubscribeInstagram(igUserId: string, token: string): Promise<void> {
    await this.graph.delete(`/${igUserId}/subscribed_apps`, { host: "instagram", token, bearer: true });
  }

  async instagramSubscription(igUserId: string, token: string): Promise<SubscriptionInfo> {
    const r = await this.graph.get<{ data?: Array<{ subscribed_fields?: string[]; id?: string }> }>(`/${igUserId}/subscribed_apps`, {
      host: "instagram",
      token,
      bearer: true,
    });
    const rows = r.data ?? [];
    const ours = rows.find((a) => !a.id || a.id === this.cfg.instagramAppId || a.id === this.cfg.appId) ?? rows[0];
    return { subscribed: Boolean(ours && (ours.subscribed_fields?.length ?? 0) > 0), fields: ours?.subscribed_fields ?? [] };
  }

  /* --------------------------- WhatsApp Embedded Signup --------------------------- */

  /** Embedded Signup code (FB JS SDK, no redirect) -> business integration system user token. */
  exchangeWhatsAppCode(code: string): Promise<TokenResult> {
    return this.exchangeFacebookCode(code);
  }

  async whatsappAccount(wabaId: string, token: string): Promise<WhatsAppAccountInfo> {
    const r = await this.graph.get<{ id?: string; name?: string; currency?: string; timezone_id?: string }>(`/${wabaId}`, {
      token,
      query: { fields: "id,name,currency,timezone_id" },
    });
    return { id: r.id ?? wabaId, name: r.name ?? null, currency: r.currency ?? null, timezoneId: r.timezone_id ?? null };
  }

  async whatsappPhone(phoneNumberId: string, token: string): Promise<WhatsAppPhoneInfo> {
    const r = await this.graph.get<{
      id?: string;
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      messaging_limit_tier?: string;
      platform_type?: string;
      code_verification_status?: string;
      name_status?: string;
      is_on_biz_app?: boolean;
    }>(`/${phoneNumberId}`, {
      token,
      query: { fields: "id,display_phone_number,verified_name,quality_rating,messaging_limit_tier,platform_type,code_verification_status,name_status,is_on_biz_app" },
    });
    return {
      id: r.id ?? phoneNumberId,
      displayPhoneNumber: r.display_phone_number ?? null,
      verifiedName: r.verified_name ?? null,
      qualityRating: qualityRating(r.quality_rating),
      messagingTier: r.messaging_limit_tier ?? null,
      platformType: r.platform_type ?? null,
      codeVerificationStatus: r.code_verification_status ?? null,
      nameStatus: r.name_status ?? null,
      isOnBizApp: r.is_on_biz_app ?? null,
    };
  }

  async subscribeWaba(wabaId: string, token: string): Promise<void> {
    const r = await this.graph.post<{ success?: boolean }>(`/${wabaId}/subscribed_apps`, { token });
    if (r.success === false) throw new MetaApiError({ kind: "unknown", message: "WABA webhook subscription was not accepted" });
  }

  async unsubscribeWaba(wabaId: string, token: string): Promise<void> {
    await this.graph.delete(`/${wabaId}/subscribed_apps`, { token });
  }

  async wabaSubscription(wabaId: string, token: string): Promise<SubscriptionInfo> {
    const r = await this.graph.get<{ data?: Array<{ whatsapp_business_api_data?: { id?: string } }> }>(`/${wabaId}/subscribed_apps`, { token });
    const ours = (r.data ?? []).some((a) => a.whatsapp_business_api_data?.id === this.cfg.appId);
    return { subscribed: ours, fields: ours ? ["messages"] : [] };
  }

  /** Registers a Cloud API number with a 6-digit two-step verification PIN (not for Coexistence numbers). */
  async registerPhone(phoneNumberId: string, token: string, pin: string): Promise<void> {
    if (!/^\d{6}$/.test(pin)) throw new MetaApiError({ kind: "invalid_request", message: "PIN must be 6 digits" });
    await this.graph.post(`/${phoneNumberId}/register`, { token, json: { messaging_product: "whatsapp", pin } });
  }

  /**
   * Coexistence: start contacts sync ("smb_app_state_sync") or 6-month chat history sync ("history").
   * Each can run only once and must be requested within 24 h of onboarding.
   */
  async requestCoexistenceSync(phoneNumberId: string, token: string, syncType: "smb_app_state_sync" | "history"): Promise<string | null> {
    const r = await this.graph.post<{ request_id?: string }>(`/${phoneNumberId}/smb_app_data`, {
      token,
      json: { messaging_product: "whatsapp", sync_type: syncType },
    });
    return r.request_id ?? null;
  }

  /* ---------------------------------- debug ---------------------------------- */

  async debugToken(inputToken: string): Promise<DebugTokenInfo> {
    const r = await this.graph.get<{
      data?: {
        is_valid?: boolean;
        app_id?: string;
        type?: string;
        user_id?: string;
        expires_at?: number;
        data_access_expires_at?: number;
        scopes?: string[];
        granular_scopes?: Array<{ scope?: string; target_ids?: string[] }>;
        error?: { message?: string };
      };
    }>("/debug_token", { token: this.graph.appToken(), query: { input_token: inputToken }, noProof: true });
    const d = r.data ?? {};
    return {
      isValid: d.is_valid === true,
      appId: d.app_id ?? null,
      type: d.type ?? null,
      userId: d.user_id ?? null,
      expiresAt: epochToDate(d.expires_at),
      dataAccessExpiresAt: epochToDate(d.data_access_expires_at),
      scopes: d.scopes ?? [],
      granularScopes: (d.granular_scopes ?? []).filter((g) => g.scope).map((g) => ({ scope: g.scope as string, targetIds: g.target_ids ?? [] })),
      error: d.error?.message ?? null,
    };
  }
}
