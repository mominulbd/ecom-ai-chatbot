import type { ChannelCredentials, CommentReplyResult, ProfileResult } from "./types.js";
import { SendApiAdapter } from "./base.js";
import { CHANNEL_TEXT_LIMITS, splitText } from "../format.js";
import { MetaApiError } from "../errors.js";

/**
 * Instagram API with Instagram Login (graph.instagram.com, Bearer IG user access token).
 * Handles DMs and comments of one Instagram professional account.
 *   POST graph.instagram.com/{version}/{ig-id}/messages
 *   POST graph.instagram.com/{version}/{comment-id}/replies
 *   POST graph.instagram.com/{version}/{comment-id}?hide=true|false
 */
export class InstagramAdapter extends SendApiAdapter {
  readonly type = "instagram" as const;
  readonly capabilities = { messaging: true, comments: true, typing: true, markSeen: true, quickReplies: true, profile: true };
  readonly textLimit = CHANNEL_TEXT_LIMITS.instagram;
  protected readonly quickReplyMax = 13;

  protected post(cred: ChannelCredentials, body: Record<string, unknown>) {
    return this.graph.post<{ recipient_id?: string; message_id?: string }>(`/${cred.externalId}/messages`, {
      host: "instagram",
      token: cred.accessToken,
      bearer: true,
      json: body,
    });
  }

  override async fetchProfile(cred: ChannelCredentials, igsid: string): Promise<ProfileResult | null> {
    const p = await this.graph.get<{
      name?: string;
      username?: string;
      profile_pic?: string;
      follower_count?: number;
      is_user_follow_business?: boolean;
      is_business_follow_user?: boolean;
      is_verified_user?: boolean;
    }>(`/${igsid}`, {
      host: "instagram",
      token: cred.accessToken,
      bearer: true,
      query: { fields: "name,username,profile_pic,follower_count,is_user_follow_business,is_business_follow_user,is_verified_user" },
    });
    return {
      name: p.name ?? p.username ?? null,
      firstName: null,
      lastName: null,
      username: p.username ?? null,
      pictureUrl: p.profile_pic ?? null,
      extra: {
        followerCount: p.follower_count ?? null,
        followsBusiness: p.is_user_follow_business ?? null,
        businessFollows: p.is_business_follow_user ?? null,
        verified: p.is_verified_user ?? null,
      },
    };
  }

  override async replyToComment(cred: ChannelCredentials, commentId: string, text: string): Promise<CommentReplyResult> {
    const message = splitText(text, { maxChars: 2200 })[0];
    if (!message) throw new MetaApiError({ kind: "invalid_request", message: "Reply text is empty" });
    const r = await this.graph.post<{ id?: string }>(`/${commentId}/replies`, { host: "instagram", token: cred.accessToken, bearer: true, form: { message } });
    if (!r.id) throw new MetaApiError({ kind: "unknown", message: "Instagram did not return a reply id" });
    return { externalId: r.id };
  }

  override async hideComment(cred: ChannelCredentials, commentId: string, hidden: boolean): Promise<void> {
    await this.graph.post(`/${commentId}`, { host: "instagram", token: cred.accessToken, bearer: true, query: { hide: hidden } });
  }

  /** Media details for comment context (caption, permalink, thumbnail). */
  async fetchMedia(
    cred: ChannelCredentials,
    mediaId: string,
  ): Promise<{ caption: string | null; permalink: string | null; mediaUrl: string | null; thumbnailUrl: string | null; mediaType: string | null }> {
    const m = await this.graph.get<{ caption?: string; permalink?: string; media_url?: string; thumbnail_url?: string; media_type?: string }>(`/${mediaId}`, {
      host: "instagram",
      token: cred.accessToken,
      bearer: true,
      query: { fields: "caption,permalink,media_url,thumbnail_url,media_type" },
    });
    return {
      caption: m.caption ?? null,
      permalink: m.permalink ?? null,
      mediaUrl: m.media_url ?? null,
      thumbnailUrl: m.thumbnail_url ?? null,
      mediaType: m.media_type ?? null,
    };
  }
}
