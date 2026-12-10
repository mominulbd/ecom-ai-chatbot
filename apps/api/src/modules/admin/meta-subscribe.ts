import type { ChannelType } from "@ecom/contracts";
import { appSecretProof, type ApiEnv } from "@ecom/shared";

/**
 * Minimal Graph API call to (re)subscribe one connection to our app's webhooks ("force resubscribe" in the
 * admin console, product plan §6.3 #10). Messenger silently unsubscribes Pages after ~1h of webhook outage
 * (research/03 §3), so support needs this without waiting for the tenant to reconnect.
 *
 * NOTE: when @ecom/channels exposes `ChannelAdapter.subscribeWebhooks()`, switch to it and delete this file.
 */

const PAGE_FIELDS = [
  "messages",
  "messaging_postbacks",
  "message_reads",
  "message_deliveries",
  "message_echoes",
  "message_edits",
  "feed",
].join(",");
const IG_FIELDS = ["messages", "messaging_postbacks", "messaging_seen", "message_reactions", "comments"].join(",");

export class MetaGraphError extends Error {
  constructor(
    message: string,
    readonly code: number | null,
    readonly subcode: number | null,
    readonly httpStatus: number,
  ) {
    super(message);
    this.name = "MetaGraphError";
  }

  /** Token expired / revoked / password changed. */
  get isAuthError(): boolean {
    return this.code === 190 || this.code === 102;
  }
}

export interface SubscribeTarget {
  type: ChannelType;
  externalId: string;
  externalParentId: string | null;
  accessToken: string;
}

export async function subscribeAppWebhooks(env: ApiEnv, target: SubscribeTarget): Promise<void> {
  const v = env.META_GRAPH_VERSION;
  let url: URL;
  const params = new URLSearchParams({ access_token: target.accessToken });

  switch (target.type) {
    case "messenger":
    case "fb_comments":
      url = new URL(`https://graph.facebook.com/${v}/${encodeURIComponent(target.externalId)}/subscribed_apps`);
      params.set("subscribed_fields", PAGE_FIELDS);
      if (env.META_APP_SECRET) params.set("appsecret_proof", appSecretProof(target.accessToken, env.META_APP_SECRET));
      break;
    case "instagram":
      // Instagram API with Instagram Login: subscription is made on the IG professional account.
      url = new URL(`https://graph.instagram.com/${v}/${encodeURIComponent(target.externalId)}/subscribed_apps`);
      params.set("subscribed_fields", IG_FIELDS);
      break;
    case "whatsapp": {
      const waba = target.externalParentId;
      if (!waba) throw new MetaGraphError("WhatsApp connection has no WABA id", null, null, 0);
      url = new URL(`https://graph.facebook.com/${v}/${encodeURIComponent(waba)}/subscribed_apps`);
      if (env.META_APP_SECRET) params.set("appsecret_proof", appSecretProof(target.accessToken, env.META_APP_SECRET));
      break;
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new MetaGraphError(`Graph API unreachable: ${(err as Error).message}`, null, null, 0);
  }
  const body = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: { message?: string; code?: number; error_subcode?: number };
  };
  if (!res.ok || body.error || body.success === false) {
    throw new MetaGraphError(
      body.error?.message ?? `Graph API returned HTTP ${res.status}`,
      body.error?.code ?? null,
      body.error?.error_subcode ?? null,
      res.status,
    );
  }
}
