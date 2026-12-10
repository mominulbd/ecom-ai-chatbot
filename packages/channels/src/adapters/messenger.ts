import type { ChannelCredentials, ProfileResult } from "./types.js";
import { SendApiAdapter } from "./base.js";
import { CHANNEL_TEXT_LIMITS } from "../format.js";

/**
 * Messenger (Facebook Page) via the Messenger Platform Send API with a Page access token.
 *   POST graph.facebook.com/{version}/{page-id}/messages
 */
export class MessengerAdapter extends SendApiAdapter {
  readonly type = "messenger" as const;
  readonly capabilities = { messaging: true, comments: false, typing: true, markSeen: true, quickReplies: true, profile: true };
  readonly textLimit = CHANNEL_TEXT_LIMITS.messenger;
  protected readonly quickReplyMax = 13;

  protected post(cred: ChannelCredentials, body: Record<string, unknown>) {
    return this.graph.post<{ recipient_id?: string; message_id?: string }>(`/${cred.externalId}/messages`, { token: cred.accessToken, json: body });
  }

  /** User Profile API: name + profile picture for a PSID (needs the page token). */
  override async fetchProfile(cred: ChannelCredentials, psid: string): Promise<ProfileResult | null> {
    const p = await this.graph.get<{ first_name?: string; last_name?: string; name?: string; profile_pic?: string }>(`/${psid}`, {
      token: cred.accessToken,
      query: { fields: "first_name,last_name,profile_pic" },
    });
    const name = p.name ?? ([p.first_name, p.last_name].filter(Boolean).join(" ") || null);
    return { name, firstName: p.first_name ?? null, lastName: p.last_name ?? null, username: null, pictureUrl: p.profile_pic ?? null, extra: {} };
  }
}
