"use client";

/** Message posted from the OAuth callback popup back to the Channels page (same origin only). */
export interface OAuthBridgeMessage {
  source: "ecom-channels-oauth";
  provider: "facebook" | "instagram";
  code: string | null;
  state: string | null;
  error: string | null;
}

export function isOAuthBridgeMessage(event: MessageEvent): event is MessageEvent<OAuthBridgeMessage> {
  if (event.origin !== window.location.origin) return false;
  const d = event.data as Partial<OAuthBridgeMessage> | null;
  return Boolean(d && d.source === "ecom-channels-oauth" && (d.provider === "facebook" || d.provider === "instagram"));
}

/** Opens a centred popup synchronously (must run inside the click handler to avoid popup blockers). */
export function openOAuthPopup(): Window | null {
  const w = 620;
  const h = 760;
  const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
  const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
  const popup = window.open("about:blank", "ecom-channels-oauth", `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
  return popup ?? null;
}

/**
 * In the callback page: if we were opened as a popup by the Channels page, hand the result to it and close.
 * Returns true when handed off.
 */
export function handOffToOpener(msg: Omit<OAuthBridgeMessage, "source">): boolean {
  const opener = window.opener as Window | null;
  if (!opener || opener === window || opener.closed) return false;
  try {
    opener.postMessage({ source: "ecom-channels-oauth", ...msg } satisfies OAuthBridgeMessage, window.location.origin);
  } catch {
    return false;
  }
  window.setTimeout(() => window.close(), 50);
  return true;
}
