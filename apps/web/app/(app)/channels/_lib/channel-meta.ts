import type { ChannelType, HealthLevel } from "@ecom/contracts";
import type { BadgeTone } from "@/components/ui/badge";
import type { ChannelKind } from "@/components/ui/channel-icon";

export const CHANNEL_KIND: Record<ChannelType, ChannelKind> = {
  messenger: "messenger",
  fb_comments: "facebook",
  instagram: "instagram",
  whatsapp: "whatsapp",
};

export const LEVEL_TONE: Record<HealthLevel, BadgeTone> = {
  healthy: "success",
  at_risk: "warning",
  broken: "danger",
};

/** Which connect flow (re)connects a channel type. */
export type ConnectFlow = "facebook" | "instagram" | "whatsapp";

export const FLOW_FOR: Record<ChannelType, ConnectFlow> = {
  messenger: "facebook",
  fb_comments: "facebook",
  instagram: "instagram",
  whatsapp: "whatsapp",
};

/** API health messageKey ("channels.health.x") -> key inside the "channels" namespace ("health.x"). */
export function healthMessageKey(key: string | null): string | null {
  if (!key) return null;
  return key.startsWith("channels.") ? key.slice("channels.".length) : key;
}
