/** Payload types for the analytics report (App\Http\Resources\Analytics\AnalyticsReportResource). */

export type Section =
    | 'overview'
    | 'conversations'
    | 'ai'
    | 'sales'
    | 'team'
    | 'cost';
export const SECTIONS: Section[] = [
    'overview',
    'conversations',
    'ai',
    'sales',
    'team',
    'cost',
];

export type ChannelKey =
    | 'messenger'
    | 'fb_comments'
    | 'instagram'
    | 'whatsapp'
    | 'tiktok';
export const CHANNELS: ChannelKey[] = [
    'messenger',
    'fb_comments',
    'instagram',
    'whatsapp',
    'tiktok',
];

export type Filters = {
    preset: string;
    from: string;
    to: string;
    days: number;
    compare: boolean;
    channels: ChannelKey[];
    timezone: string;
    agent_id: string | null;
    previous: { from: string; to: string };
};

export type Kpi = {
    value: number | null;
    previous: number | null;
    delta: number | null;
    delta_kind: 'pct' | 'pts' | 'abs';
    unit: 'count' | 'percent' | 'minor' | 'seconds' | 'rating' | 'decimal';
    lower_is_better: boolean;
    meta: Record<string, number | string | boolean | null>;
};

export type Heatmap = {
    cells: { weekday: number; hour: number; total: number; avg: number }[];
    max: number;
    busiest: { weekday: number; hour: number; avg: number } | null;
    lunch: { hour: number; avg: number } | null;
    evening: { hour: number; avg: number } | null;
};

export type Funnel = {
    posts: number;
    comments: number;
    dms: number;
    replies: number;
    orders: number;
    revenue_minor: number;
    aov_minor?: number | null;
};

export type Insight = {
    key: string;
    params: Record<string, string | number>;
    href?: string | null;
};

export type TopProduct = {
    product_id: string;
    name: string;
    sku: string | null;
    stock: number | null;
    image_url: string | null;
    orders: number;
    revenue_minor: number;
    inquiries: number;
    conversion: number | null;
    sparkline: number[];
    trend: 'up' | 'down' | 'flat';
};

export type OverviewData = {
    kpis: Record<
        | 'conversations'
        | 'ai_resolution'
        | 'chat_orders'
        | 'chat_revenue'
        | 'first_response'
        | 'human_handled'
        | 'csat'
        | 'cancel_return',
        Kpi
    >;
    daily: {
        date: string;
        current: number;
        previous: number;
        previous_date: string;
    }[];
    annotation: { date: string; pct: number } | null;
    channel_mix: { channel: ChannelKey; value: number; share: number | null }[];
    heatmap: Heatmap;
    funnel: Funnel;
    top_products: TopProduct[];
    insights: Insight[];
    links: Record<string, string | null>;
};

export type ConversationsData = {
    kpis: Record<'new' | 'resolved' | 'messages_per_chat' | 'open_now', Kpi>;
    weekly: {
        from: string;
        to: string;
        total: number;
        channels: Partial<Record<ChannelKey, number>>;
    }[];
    status: {
        rows: { key: string; value: number; share: number | null }[];
        total: number;
        window_expired: number;
        window_whatsapp: number;
    };
    intents: {
        intent: string;
        conversations: number;
        ai_resolution: number | null;
        response_seconds: number | null;
        share: number | null;
    }[];
    first_response: {
        buckets: { key: string; value: number }[];
        within_minute: number | null;
    };
    message_types: {
        type: string;
        count: number;
        share: number | null;
        extra: number | null;
    }[];
    links: Record<string, string | null>;
};

export type AiData = {
    kpis: Record<
        'ai_resolution' | 'handoff_rate' | 'dislike_rate' | 'unanswered',
        Kpi
    >;
    daily: {
        date: string;
        resolution: number | null;
        handoff: number | null;
    }[];
    goal: number;
    reasons: {
        total: number;
        rows: { reason: string; count: number; share: number | null }[];
    };
    unanswered: {
        total: number;
        distinct: number;
        rows: {
            question: string;
            count: number;
            last_at: string;
            channel: string;
        }[];
    };
    feedback: {
        likes: number;
        dislikes: number;
        recent: {
            conversation_id: string;
            contact: string;
            note: string;
            at: string;
        }[];
    };
    links: Record<string, string | null>;
};

export type SalesData = {
    kpis: Record<'revenue' | 'orders' | 'aov' | 'lead_conversion', Kpi>;
    funnel: Funnel;
    top_posts: {
        post_id: string;
        preview: string | null;
        thumbnail_url: string | null;
        permalink: string | null;
        channel: string;
        first_at: string;
        comments: number;
        dms: number;
        orders: number;
        revenue_minor: number;
    }[];
    revenue_by_channel: {
        channel: ChannelKey;
        revenue_minor: number;
        share: number | null;
    }[];
    orders_by_status: {
        rows: { status: string; count: number }[];
        total: number;
        cod_success: number | null;
        cod_delivered: number;
        cod_returned: number;
    };
};

export type AgentRow = {
    user_id?: string;
    name?: string;
    role?: string;
    availability?: string | null;
    chats: number;
    first_response: number | null;
    resolution: number | null;
    within_sla: number | null;
    csat: number | null;
    orders: number;
    revenue_minor: number;
};

export type TeamData = {
    kpis: Record<
        'team_handled' | 'first_response' | 'resolution_time' | 'csat',
        Kpi
    >;
    members: { id: string; name: string }[];
    agents: AgentRow[];
    ai: AgentRow;
    hourly: {
        hour: number;
        handoffs: number;
        agents: number;
        understaffed: boolean;
    }[];
    tips: Insight[];
};

export type CostData = {
    cycle: {
        start: string;
        end: string;
        plan: string | null;
        quota: number | null;
        credits: number;
        used: number;
        remaining: number | null;
        runs_out_at: string | null;
        daily_avg: number | null;
    };
    kpis: Record<'replies' | 'remaining' | 'cost_per_reply' | 'meta_fees', Kpi>;
    forecast: {
        date: string;
        actual: number | null;
        projected: number | null;
    }[];
    features: {
        total: number;
        rows: { feature: string; count: number; share: number | null }[];
    };
    providers: {
        provider: string;
        calls: number;
        failures: number;
        tokens_in: number;
        tokens_out: number;
        cost_usd_micros: number;
        cost_minor: number;
        share: number | null;
        latency_ms: number | null;
    }[];
    whatsapp: {
        channel_id: string;
        name: string;
        phone: string;
        status: string;
        service: number;
        marketing: number;
        utility: number;
        fee_minor: number;
    }[];
    topup: { credits: number; price_minor: number } | null;
    upgrade: { plan: string; replies: number; price_minor: number } | null;
    links: Record<string, string | null>;
};

export type SectionData =
    | OverviewData
    | ConversationsData
    | AiData
    | SalesData
    | TeamData
    | CostData;

export type Report<T = SectionData> = {
    section: Section;
    period: Filters;
    locked: boolean;
    data: T | null;
    generated_at: string;
};

export type ReportError = { error: { code: string; request_id: string } };
