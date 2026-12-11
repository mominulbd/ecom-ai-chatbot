/** Shapes of App\Http\Resources\Workspace\DashboardResource / DashboardSetupResource. */

export type DashboardRange = 'today' | '7d' | '30d';

export type CountKpi = {
    value: number | null;
    previous: number | null;
    change_pct: number | null;
};

export type PointsKpi = {
    value: number;
    previous: number | null;
    change_pts: number | null;
};

export type ChannelType =
    | 'messenger'
    | 'instagram'
    | 'whatsapp'
    | 'fb_comments'
    | (string & {});

export type DashboardStats = {
    range: DashboardRange;
    period: { from: string; to: string; days: number };
    has_activity: boolean;
    kpis: {
        conversations: CountKpi;
        ai_handled_pct: PointsKpi & { ai_count: number };
        human_handled: CountKpi;
        first_response_sec: CountKpi;
        orders: CountKpi;
        revenue_minor: CountKpi & { avg_order_minor: number };
        lead_conversion_pct: PointsKpi & {
            orders: number;
            conversations: number;
        };
        csat: null | { value: number; count: number };
    };
    trend: { date: string; ai: number; human: number }[];
    trend_summary: {
        busiest_day: { date: string; total: number } | null;
        ai_resolution_pct: number;
        ai_resolution_change_pts: number | null;
        avg_handoffs_per_day: number;
        night_share_pct: number;
    };
    usage: {
        plan: string;
        limit: number;
        used: number;
        today: number;
        daily_avg: number;
        voice_transcriptions: number;
        daily: { date: string; value: number }[];
        exhausts_on: string | null;
        cost_usd_micros: number;
    };
    channels: {
        rows: {
            id: string;
            type: ChannelType;
            name: string;
            conversations: number;
            ai_pct: number | null;
            orders: number;
            revenue_minor: number;
            first_response_sec: number | null;
            share: number;
        }[];
        total: {
            conversations: number;
            ai_pct: number;
            orders: number;
            revenue_minor: number;
            first_response_sec: number | null;
        };
    };
    channel_health: {
        id: string;
        type: ChannelType;
        name: string;
        status: string;
        ai_enabled: boolean;
        health: 'healthy' | 'attention' | 'broken' | 'review';
        last_error: string | null;
        last_event_at: string | null;
    }[];
    automations: {
        key: string;
        enabled: boolean;
        runs: number;
        messages: number;
        orders: number;
        revenue_minor: number;
        conversion_pct: number;
    }[];
    handoff_reasons: {
        total: number;
        reasons: { reason: string; count: number }[];
    };
    waiting: {
        count: number;
        items: {
            id: string;
            contact_name: string;
            avatar_url: string | null;
            channel_type: ChannelType;
            handoff_reason: string | null;
            preview: string | null;
            waiting_since: string | null;
        }[];
    };
    recent_orders: {
        id: string;
        number: number;
        status: string;
        customer_name: string;
        total_minor: number;
        title: string | null;
        quantity: number;
        extra_items: number;
        image_url: string | null;
        created_at: string;
    }[];
    insights: {
        key:
            | 'comment_orders'
            | 'handoff_reason'
            | 'night_traffic'
            | 'top_channel'
            | (string & {});
        params: Record<string, string | number>;
        href: string;
    }[];
};

export type SetupStep = {
    key: string;
    done: boolean;
    optional: boolean;
    minutes: number;
    href: string;
    tutorial_slug: string | null;
};

export type DashboardSetup = {
    steps: SetupStep[];
    completed: number;
    total: number;
    ai_replies: { used: number; limit: number };
};

/** Other domains' pages (plain paths: their Wayfinder routes may not exist in every build). */
export const PATHS = {
    inbox: '/inbox',
    orders: '/orders',
    channels: '/channels',
    playbooks: '/ai/playbooks',
    knowledge: '/ai/knowledge',
    analytics: '/analytics',
    billing: '/billing',
    usage: '/settings/usage',
    tutorials: '/tutorials',
} as const;
