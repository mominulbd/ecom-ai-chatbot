/**
 * Channel health check (used by the API on demand and by the worker scheduler periodically).
 *
 * Checks: token validity/expiry (debug_token or IG /me), granted permissions, webhook subscription (with
 * auto-resubscribe), recent inbound events, recent send errors, WhatsApp quality/tier, Coexistence, and
 * Meta Business Agent conflicts. Never throws for Meta errors: failures become check results.
 */
import type { ChannelHealth, ChannelType, HealthCheck, HealthCheckKey, HealthLevel } from "@ecom/contracts";
import { isMetaApiError } from "./errors.js";
import { REQUIRED_SCOPES, type MetaOAuth, type SubscriptionInfo, type WhatsAppPhoneInfo } from "./oauth.js";

export interface HealthInput {
  type: ChannelType;
  externalId: string;
  externalParentId: string | null;
  /** Decrypted token, or null when none is stored (disconnected / wiped). */
  accessToken: string | null;
  /** Scopes recorded at connect time (used for Instagram, which has no debug_token). */
  scopes: string[];
  tokenExpiresAt: Date | null;
  lastEventAt: Date | null;
  lastErrorAt: Date | null;
  lastError: string | null;
  /** Webhook fields this connection needs (Page fields are shared by messenger + fb_comments). */
  subscribeFields: string[];
  /** Re-subscribe automatically when the subscription is missing (default true). */
  autoResubscribe?: boolean;
  /** Instagram: refresh the long-lived token when it expires within this many days (default 20). */
  refreshWithinDays?: number;
  /** WhatsApp */
  whatsapp?: {
    coexistence: boolean;
    /** Registration failed at connect time and should be retried with this PIN. */
    pendingRegistrationPin?: string | null;
  };
  now?: Date;
}

export interface HealthOutcome {
  health: ChannelHealth;
  /** null = could not determine (network/temporary error). */
  tokenValid: boolean | null;
  webhookSubscribed: boolean | null;
  resubscribed: boolean;
  tokenExpiresAt: Date | null;
  /** Instagram token was refreshed: persist (encrypted) and update tokenExpiresAt. */
  refreshedToken: { accessToken: string; expiresAt: Date | null } | null;
  /** WhatsApp phone details (persist quality/tier into settings). */
  whatsappPhone: WhatsAppPhoneInfo | null;
  /** WhatsApp number registration succeeded during this check. */
  registered: boolean;
}

const DAY = 86_400_000;
const BUSINESS_AGENT_RE = /2018300|2534037/;

function check(key: HealthCheckKey, status: HealthCheck["status"], messageKey: string | null, detail: string | null, at: Date): HealthCheck {
  return { key, status, messageKey: messageKey ? `channels.health.${messageKey}` : null, detail, checkedAt: at.toISOString() };
}

function levelOf(checks: HealthCheck[]): HealthLevel {
  if (checks.some((c) => c.status === "fail")) return "broken";
  if (checks.some((c) => c.status === "warn")) return "at_risk";
  return "healthy";
}

function errDetail(err: unknown): string {
  if (isMetaApiError(err)) return `${err.shortCode} ${err.message}`.slice(0, 300);
  return err instanceof Error ? err.message.slice(0, 300) : "unknown error";
}

function tokenFailed(err: unknown): boolean {
  return isMetaApiError(err) && err.kind === "token_invalid";
}

export function emptyHealth(level: HealthLevel = "healthy"): ChannelHealth {
  return { level, checks: [], lastEventAt: null, lastErrorAt: null, lastError: null, whatsapp: null, checkedAt: null };
}

export async function checkChannelHealth(oauth: MetaOAuth, input: HealthInput): Promise<HealthOutcome> {
  const now = input.now ?? new Date();
  const checks: HealthCheck[] = [];
  const outcome: HealthOutcome = {
    health: emptyHealth(),
    tokenValid: null,
    webhookSubscribed: null,
    resubscribed: false,
    tokenExpiresAt: input.tokenExpiresAt,
    refreshedToken: null,
    whatsappPhone: null,
    registered: false,
  };
  let token = input.accessToken;

  /* ---------------------------- token + permissions --------------------------- */
  if (!token) {
    outcome.tokenValid = false;
    checks.push(check("token_valid", "fail", "token_missing", null, now));
  } else if (input.type === "instagram") {
    try {
      await oauth.instagramMe(token);
      outcome.tokenValid = true;
      const refreshWithin = (input.refreshWithinDays ?? 20) * DAY;
      if (input.tokenExpiresAt && input.tokenExpiresAt.getTime() - now.getTime() < refreshWithin) {
        try {
          const r = await oauth.refreshInstagramToken(token);
          token = r.accessToken;
          const expiresAt = r.expiresIn ? new Date(now.getTime() + r.expiresIn * 1000) : null;
          outcome.refreshedToken = { accessToken: r.accessToken, expiresAt };
          outcome.tokenExpiresAt = expiresAt;
        } catch {
          /* refresh is best effort; expiry warning below covers it */
        }
      }
      const exp = outcome.tokenExpiresAt;
      if (exp && exp.getTime() - now.getTime() < 7 * DAY) checks.push(check("token_valid", "warn", "token_expiring", exp.toISOString(), now));
      else checks.push(check("token_valid", "ok", null, null, now));
    } catch (err) {
      if (tokenFailed(err)) {
        outcome.tokenValid = false;
        checks.push(check("token_valid", "fail", "token_invalid", errDetail(err), now));
      } else {
        checks.push(check("token_valid", "unknown", "check_failed", errDetail(err), now));
      }
    }
    const required = [...REQUIRED_SCOPES.instagram, ...(input.subscribeFields.includes("comments") ? REQUIRED_SCOPES.instagramComments : [])];
    if (input.scopes.length > 0) {
      const missing = required.filter((s) => !input.scopes.includes(s));
      checks.push(missing.length ? check("permissions", "fail", "permissions_missing", missing.join(", "), now) : check("permissions", "ok", null, null, now));
    }
  } else {
    try {
      const info = await oauth.debugToken(token);
      outcome.tokenValid = info.isValid;
      if (info.expiresAt) outcome.tokenExpiresAt = info.expiresAt;
      if (!info.isValid) {
        checks.push(check("token_valid", "fail", "token_invalid", info.error, now));
      } else if (info.expiresAt && info.expiresAt.getTime() - now.getTime() < 7 * DAY) {
        checks.push(check("token_valid", "warn", "token_expiring", info.expiresAt.toISOString(), now));
      } else {
        checks.push(check("token_valid", "ok", null, null, now));
      }
      if (info.isValid) {
        const required: readonly string[] = REQUIRED_SCOPES[input.type];
        const missing = required.filter((s) => !info.scopes.includes(s));
        checks.push(missing.length ? check("permissions", "fail", "permissions_missing", missing.join(", "), now) : check("permissions", "ok", null, null, now));
      }
    } catch (err) {
      if (tokenFailed(err)) {
        outcome.tokenValid = false;
        checks.push(check("token_valid", "fail", "token_invalid", errDetail(err), now));
      } else {
        checks.push(check("token_valid", "unknown", "check_failed", errDetail(err), now));
      }
    }
  }

  /* ------------------------------ webhook subscription ----------------------------- */
  if (token && outcome.tokenValid !== false) {
    const read = async (): Promise<SubscriptionInfo> => {
      if (input.type === "instagram") return oauth.instagramSubscription(input.externalId, token as string);
      if (input.type === "whatsapp") return oauth.wabaSubscription(input.externalParentId ?? "", token as string);
      return oauth.pageSubscription(input.externalId, token as string);
    };
    const subscribe = async (): Promise<void> => {
      if (input.type === "instagram") return oauth.subscribeInstagram(input.externalId, token as string, input.subscribeFields);
      if (input.type === "whatsapp") return oauth.subscribeWaba(input.externalParentId ?? "", token as string);
      return oauth.subscribePage(input.externalId, token as string, input.subscribeFields);
    };
    const missingFields = (s: SubscriptionInfo) => (input.type === "whatsapp" ? [] : input.subscribeFields.filter((f) => !s.fields.includes(f)));
    try {
      let sub = await read();
      let missing = missingFields(sub);
      if ((!sub.subscribed || missing.length > 0) && input.autoResubscribe !== false) {
        await subscribe();
        outcome.resubscribed = true;
        sub = await read();
        missing = missingFields(sub);
      }
      outcome.webhookSubscribed = sub.subscribed && missing.length === 0;
      if (!sub.subscribed) checks.push(check("webhook_subscribed", "fail", "webhook_missing", null, now));
      else if (missing.length > 0) checks.push(check("webhook_subscribed", "warn", "webhook_fields_missing", missing.join(", "), now));
      else checks.push(check("webhook_subscribed", "ok", outcome.resubscribed ? "webhook_resubscribed" : null, null, now));
    } catch (err) {
      if (tokenFailed(err)) {
        outcome.tokenValid = false;
        checks.push(check("webhook_subscribed", "fail", "token_invalid", errDetail(err), now));
      } else {
        checks.push(check("webhook_subscribed", "unknown", "check_failed", errDetail(err), now));
      }
    }
  }

  /* ---------------------------------- WhatsApp --------------------------------- */
  let waSummary: ChannelHealth["whatsapp"] = null;
  if (input.type === "whatsapp" && token && outcome.tokenValid !== false) {
    try {
      const phone = await oauth.whatsappPhone(input.externalId, token);
      outcome.whatsappPhone = phone;
      waSummary = {
        qualityRating: phone.qualityRating,
        messagingTier: phone.messagingTier,
        coexistence: input.whatsapp?.coexistence ?? false,
        displayPhoneNumber: phone.displayPhoneNumber,
      };
      if (phone.qualityRating === "RED") checks.push(check("wa_quality", "fail", "wa_quality_low", phone.qualityRating, now));
      else if (phone.qualityRating === "YELLOW") checks.push(check("wa_quality", "warn", "wa_quality_medium", phone.qualityRating, now));
      else checks.push(check("wa_quality", "ok", null, phone.qualityRating, now));
    } catch (err) {
      checks.push(check("wa_quality", "unknown", "check_failed", errDetail(err), now));
    }
    if (input.whatsapp?.coexistence) checks.push(check("wa_coexistence", "ok", "wa_coexistence_on", null, now));
    const pin = input.whatsapp?.pendingRegistrationPin;
    if (pin && !input.whatsapp?.coexistence) {
      try {
        await oauth.registerPhone(input.externalId, token, pin);
        outcome.registered = true;
      } catch (err) {
        checks.push(check("send_errors", "fail", "wa_not_registered", errDetail(err), now));
      }
    }
  }

  /* --------------------------------- activity --------------------------------- */
  if (!input.lastEventAt) checks.push(check("recent_events", "unknown", "no_events_yet", null, now));
  else if (now.getTime() - input.lastEventAt.getTime() > 7 * DAY) checks.push(check("recent_events", "warn", "no_recent_events", input.lastEventAt.toISOString(), now));
  else checks.push(check("recent_events", "ok", null, input.lastEventAt.toISOString(), now));

  const recentError = input.lastErrorAt && now.getTime() - input.lastErrorAt.getTime() < DAY;
  if (!checks.some((c) => c.key === "send_errors")) {
    checks.push(recentError ? check("send_errors", "warn", "recent_send_errors", input.lastError, now) : check("send_errors", "ok", null, null, now));
  }
  if (input.lastError && input.lastErrorAt && now.getTime() - input.lastErrorAt.getTime() < 7 * DAY && BUSINESS_AGENT_RE.test(input.lastError)) {
    checks.push(check("business_agent_conflict", "warn", "business_agent_conflict", input.lastError, now));
  }

  outcome.health = {
    level: levelOf(checks),
    checks,
    lastEventAt: input.lastEventAt?.toISOString() ?? null,
    lastErrorAt: input.lastErrorAt?.toISOString() ?? null,
    lastError: input.lastError,
    whatsapp: waSummary,
    checkedAt: now.toISOString(),
  };
  return outcome;
}
