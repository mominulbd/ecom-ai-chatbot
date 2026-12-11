/** Shapes of the admin console props (App\Http\Resources\Workspace\Admin\*). */
export type Health = 'healthy' | 'at_risk' | 'broken' | 'unknown' | 'degraded';

export type Paginated<T> = {
    data: T[];
    links: {
        first: string | null;
        last: string | null;
        prev: string | null;
        next: string | null;
    };
    meta: {
        current_page: number;
        last_page: number;
        per_page: number;
        total: number;
        from: number | null;
        to: number | null;
    };
};

export type Tenant = {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    business_type: string | null;
    phone: string | null;
    plan: string;
    status: 'active' | 'suspended';
    suspended_reason: string | null;
    default_locale: string;
    timezone: string;
    owner?: { id: string; name: string; email: string } | null;
    members_count?: number;
    channel_types?: string[];
    channels_count?: number;
    broken_channels?: number;
    ai_replies_30d?: number;
    ai_cost_usd_micros_30d?: number;
    overrides_count?: number;
    health?: Health;
    last_active_at: string | null;
    onboarded_at: string | null;
    created_at: string | null;
};

export type ChannelHealthItem = {
    id: string;
    type: string;
    name: string;
    external_id: string;
    username: string | null;
    status: string;
    health: Health;
    token_status: 'valid' | 'expiring' | 'expired';
    token_expires_at: string | null;
    webhook_subscribed: boolean;
    last_event_at: string | null;
    last_error: string | null;
    last_error_at: string | null;
    error_rate_24h: number | null;
    workspace?: { id: string; name: string; plan: string } | null;
};

export type AuditEvent = {
    id: string;
    action: string;
    risk: 'low' | 'medium' | 'high' | 'critical';
    actor_type: string;
    actor?: {
        id: string;
        name: string;
        email: string;
        is_platform_admin: boolean;
    } | null;
    workspace?: { id: string; name: string } | null;
    impersonation_id: string | null;
    target_type: string | null;
    target_id: string | null;
    reason: string | null;
    diff: Record<string, unknown> | null;
    ip: string | null;
    user_agent: string | null;
    request_id: string | null;
    created_at: string;
};

export type ImpersonationItem = {
    id: string;
    mode: 'read_only' | 'write';
    reason: string;
    ticket_ref: string | null;
    status: 'active' | 'ended' | 'expired';
    started_at: string;
    expires_at: string;
    ended_at: string | null;
    page_views: number;
    admin?: { id: string; name: string; email: string; role: string | null };
    workspace?: { id: string; name: string; slug: string } | null;
};

export type FlagItem = {
    id: string;
    key: string;
    description: string;
    enabled: boolean;
    rollout_percent: number;
    is_kill_switch: boolean;
    updated_by?: string | null;
    updated_at: string | null;
    overrides?: {
        id: string;
        workspace_id: string;
        workspace_name: string | null;
        enabled: boolean;
        reason: string | null;
        updated_at: string | null;
    }[];
};

export type Member = {
    id: string;
    user_id: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
    role: string;
    availability: string;
    last_active_at: string | null;
    joined_at: string | null;
};

export type DayPoint = {
    day: string;
    messages: number;
    ai_replies: number;
    ai_cost_usd_micros: number;
};
