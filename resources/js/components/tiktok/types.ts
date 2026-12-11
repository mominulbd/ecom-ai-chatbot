/** Shapes of TikTokStatusResource / TikTokCommentResource (app/Http/Resources/TikTok). */
export type ApprovalStatus = 'approved' | 'pending' | 'not_applied';
export type ReplyMode = 'auto' | 'draft' | 'off';

export interface TikTokChannelInfo {
    id: string;
    name: string | null;
    username: string | null;
    picture_url: string | null;
    status:
        | 'active'
        | 'needs_reauth'
        | 'disconnected'
        | 'error'
        | (string & {});
    is_live: boolean;
    ai_enabled: boolean;
    webhook_subscribed: boolean;
    scopes: string[];
    missing_scopes: string[];
    connected_at: string | null;
    token_expires_at: string | null;
    refresh_token_expires_at: string | null;
    last_event_at: string | null;
    last_error: string | null;
    last_comment_at: string | null;
    comments_today: number;
    settings: { comment_reply_mode: ReplyMode; notify_dm_available: boolean };
}

export interface TikTokStatus {
    configured: boolean;
    approvals: { comments: ApprovalStatus; dm: ApprovalStatus };
    dm_flag: boolean;
    dm_enabled: boolean;
    comment_to_dm_available: boolean;
    channel: TikTokChannelInfo | null;
}

export interface TikTokComment {
    id: string;
    channel_id: string;
    video: {
        id: string | null;
        share_url: string | null;
        caption: string | null;
        thumbnail_url: string | null;
    };
    external_id: string;
    parent_external_id: string | null;
    author: {
        unique_identifier: string | null;
        name: string | null;
        contact_id: string | null;
    };
    text: string | null;
    is_hidden: boolean;
    is_own: boolean;
    deleted: boolean;
    state: 'unreplied' | 'sending' | 'replied' | 'failed';
    public_reply: {
        text: string;
        by: 'ai' | 'agent' | (string & {});
        at: string | null;
        external_id: string | null;
    } | null;
    private_reply_allowed: false;
    error: string | null;
    commented_at: string | null;
}

/** A channel row counts as connected when it exists and is not disconnected. */
export function isConnected(
    s: TikTokStatus | null | undefined,
): s is TikTokStatus & { channel: TikTokChannelInfo } {
    return !!s?.channel && s.channel.status !== 'disconnected';
}

export function handle(c: TikTokChannelInfo): string {
    return c.username ? `@${c.username}` : (c.name ?? 'TikTok');
}
