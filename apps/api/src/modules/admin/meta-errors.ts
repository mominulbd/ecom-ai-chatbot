import type { ChannelType } from "@ecom/contracts";

/**
 * Plain-language explanations of known Meta send errors (admin "delivery failures", product plan §6.3 #13).
 * Keys: "code/subcode" (most specific), then "code". Sources: research/03 §4, 04 §5, 05 §6.
 */
const COMMON: Record<string, string> = {
  "4": "App-level rate limit reached. Sends resume automatically once the window resets.",
  "32": "Page-level rate limit reached. Too many calls for this Page in a short time.",
  "613": "Rate limit reached for this endpoint. Retry later.",
  "190": "The access token is invalid or expired (password change, removed admin or revoked permission). The tenant must reconnect the channel.",
  "102": "Session key invalid. The tenant must reconnect the channel.",
  "200": "Missing permission. The token lacks a required permission (e.g. pages_messaging / instagram_manage_messages).",
  "10": "Permission denied by Meta for this message (often outside the allowed messaging window).",
  "100": "Invalid parameter (bad recipient id, unsupported attachment or malformed payload).",
  "368": "The account is temporarily blocked for policy violations.",
};

const MESSENGER: Record<string, string> = {
  "10/2018278": "Outside the 24-hour messaging window. The customer must message the Page again before we can reply.",
  "10/2018300": "Meta Business Agent (or another app) owns this thread. Fix Page conversation routing so our app is the primary receiver.",
  "10/2018065": "Outside the messaging window for this message type.",
  "551": "This person isn't available right now (blocked the Page, deactivated or restricted messaging).",
  "551/1545041": "This person isn't available right now (blocked the Page or deactivated their account).",
  "2018218": "Phone-number-only Messenger accounts cannot receive messages from Pages.",
  "100/2018001": "No matching user found for this PSID (customer deleted their account or PSID belongs to another Page).",
};

const INSTAGRAM: Record<string, string> = {
  "100/2534037": "Meta Business Agent owns this Instagram thread; our sends are rejected. Change the account's conversation routing.",
  "10/2534022": "Outside the 24-hour messaging window for Instagram.",
  "2534022": "Outside the 24-hour messaging window for Instagram.",
  "551": "The Instagram user can't receive messages from this account right now.",
  "200/2534041": "\"Allow access to messages\" is turned off in the Instagram app settings. The tenant must turn it on.",
};

const WHATSAPP: Record<string, string> = {
  "131047": "Re-engagement required: more than 24 hours since the customer's last message. Only an approved template can be sent.",
  "131049": "Meta limited how many marketing messages this user receives from all businesses (ecosystem health). Not retryable right away.",
  "131056": "Pair rate limit: too many messages to the same customer in a short time (about 1 per 6 seconds).",
  "130429": "Throughput limit reached for this number (Coexistence numbers are capped at 20 messages/second).",
  "131026": "Message undeliverable: the number isn't on WhatsApp, the user hasn't accepted the latest terms, or is on an old app version.",
  "131051": "Unsupported message type for WhatsApp.",
  "131052": "Media download failed for the customer's attachment.",
  "131053": "Media upload failed: unsupported file type or the media URL is unreachable.",
  "131048": "Spam rate limit: too many messages were blocked or reported by users. Quality rating is at risk.",
  "131031": "The WhatsApp Business account is locked for a policy violation.",
  "131042": "Payment problem on the WhatsApp Business account (no valid payment method or credit line).",
  "131045": "Phone number not registered on the Cloud API (re-run registration).",
  "132000": "Template parameter count doesn't match the approved template.",
  "132001": "Template does not exist or isn't approved in this language.",
  "133010": "Phone number not registered with WhatsApp.",
  "470": "Re-engagement required: more than 24 hours since the customer's last message.",
};

function candidates(errorCode: string): string[] {
  const parts = errorCode
    .trim()
    .split(/[/:#.\s-]+/)
    .filter(Boolean);
  const code = parts[0] ?? "";
  const sub = parts[1];
  return sub ? [`${code}/${sub}`, sub, code] : [code];
}

export function explainMetaError(channel: ChannelType, errorCode: string | null): string | null {
  if (!errorCode) return null;
  const table = channel === "whatsapp" ? WHATSAPP : channel === "instagram" ? INSTAGRAM : MESSENGER;
  for (const key of candidates(errorCode)) {
    const hit = table[key] ?? COMMON[key];
    if (hit) return hit;
  }
  return null;
}
