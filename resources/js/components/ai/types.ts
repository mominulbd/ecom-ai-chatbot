/** Shapes of the AI feature's Inertia props / JSON (App\Http\Resources\Ai\*). */

export type ProviderKey = 'openai' | 'anthropic' | 'gemini' | 'xai';
export type ModelTier = 'small' | 'standard' | 'pro';
export type Tone = 'friendly' | 'professional' | 'warm' | 'energetic';
export type Honorific = 'apni' | 'tumi';
export type ReplyLanguage = 'auto' | 'bn' | 'banglish' | 'en';
export type DayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri';
export type EscalationLevel = 'cautious' | 'balanced' | 'autonomous';

export type AiRule = {
    id?: string;
    when: string;
    then: string;
    enabled: boolean;
};

export type Guardrails = {
    allowed_topics: string[];
    blocked_topics: string[];
    decline_message: string | null;
    hide_prices_in_comments: boolean;
    max_discount_percent: number;
    handoff_keywords: string[];
    human_approval_above_minor: number | null;
    escalation: EscalationLevel;
    confidence_threshold: number | null;
    handoff_on_angry: boolean;
    handoff_on_complaint: boolean;
    handoff_on_low_confidence: boolean;
    auto_return_minutes: number | null;
};

export type WorkingHours = {
    enabled: boolean;
    timezone?: string;
    days: Record<DayKey, { open: boolean; start: string; end: string }>;
    away_mode: 'ai_continues' | 'away_message';
    away_message: string | null;
};

export type AiSettings = {
    id: string;
    enabled: boolean;
    provider: ProviderKey | null;
    model_tier: ModelTier;
    business_name: string;
    business_type: string | null;
    business_description: string | null;
    assistant_name: string | null;
    avatar_url: string | null;
    tone: Tone;
    honorific: Honorific;
    reply_language: ReplyLanguage;
    greeting: string | null;
    custom_instructions: string | null;
    disclosure_text: string;
    disclosure_enabled: boolean;
    rules: AiRule[];
    guardrails: Guardrails;
    working_hours: WorkingHours;
    voice_notes_enabled: boolean;
    comments_enabled: boolean;
    channels: { messenger: boolean; instagram: boolean; whatsapp: boolean };
    updated_at: string | null;
};

export type ProviderInfo = {
    value: ProviderKey;
    label: string;
    configured: boolean;
    is_default: boolean;
    models: Record<ModelTier, string>;
};

export type ProvidersPayload = {
    providers: ProviderInfo[];
    default: ProviderKey | null;
    order: ProviderKey[];
};

export type UsageSummary = {
    period: { key: string; from: string; to: string };
    usd_to_bdt: number;
    replies: number;
    calls: number;
    failed_calls: number;
    tokens: { input: number; output: number; total: number };
    cost_usd_micros: number;
    cost_bdt: number;
    cost_per_reply_bdt: number | null;
    by_provider: {
        provider: string;
        calls: number;
        failed_calls: number;
        replies: number;
        input_tokens: number;
        output_tokens: number;
        cost_bdt: number;
    }[];
    daily: { day: string; replies: number; tokens: number; cost_bdt: number }[];
};

export type KnowledgeItem = {
    id: string;
    question: string;
    answer: string;
    tags: string[];
    is_active: boolean;
    embedding_status: 'pending' | 'ready' | 'failed' | null;
    created_at: string | null;
    updated_at: string | null;
};

export type KnowledgeDocument = {
    id: string;
    title: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    page_count: number | null;
    chunk_count: number;
    status: 'uploaded' | 'processing' | 'ready' | 'failed' | null;
    error: string | null;
    created_at: string | null;
    updated_at: string | null;
};

export type KnowledgeHit = {
    kind: 'knowledge_item' | 'knowledge_chunk';
    id: string;
    source_title: string;
    content: string;
    score: number;
};

export type ToolCallTrace = {
    name: string;
    ok: boolean;
    args?: Record<string, unknown>;
    summary?: string | null;
    latency_ms?: number;
};

export type TurnDebug = {
    provider: string | null;
    model: string | null;
    tier: string | null;
    confidence: number | null;
    model_reason: string | null;
    intent: string | null;
    tool_calls: ToolCallTrace[];
    sources: {
        kind: string;
        id: string;
        title?: string;
        source_title?: string;
        score?: number;
    }[];
    verifier: {
        passed: boolean;
        issues: string[];
        amounts_minor?: number[];
        stock_claims?: number[];
    } | null;
    blocked_draft: { reply: string; issues: string[] } | null;
    latency_ms: number | null;
    input_tokens: number;
    output_tokens: number;
    cost_usd_micros: number;
    detected_language: string | null;
    register: string | null;
    failovers: { provider: string; error?: string }[] | string[];
    regenerated: boolean;
    escalated_to_pro: boolean;
};

export type ProductCard = {
    product_id: string;
    variant_id: string | null;
    title: string;
    subtitle: string | null;
    price_minor: number;
    image_url: string | null;
    in_stock: boolean;
};

export type TestTurn = {
    id: string;
    role: 'customer' | 'ai' | 'system';
    text: string;
    quick_replies?: { title: string; payload?: string }[];
    products?: ProductCard[];
    order_draft?: {
        total_minor: number;
        items: {
            product_name: string;
            variant_title: string | null;
            quantity: number;
        }[];
        missing_fields: string[];
    } | null;
    status?: 'reply' | 'handoff' | 'skipped';
    handoff?: {
        reason: string;
        detail?: string | null;
        summary?: string | null;
    } | null;
    disclosure_included?: boolean;
    debug?: TurnDebug;
    created_at: string;
};

export type TestSession = {
    id: string;
    channel: string;
    provider: ProviderKey | null;
    customer_name: string | null;
    turns: TestTurn[];
    created_at: string;
};

export type PlaybookKey = 'welcome' | 'comment_reply_dm';

export type WelcomeConfig = {
    message: string;
    quick_replies: { title: string; payload?: string | null }[];
    channels: string[];
    ai_continues: boolean;
};

export type CommentConfig = {
    trigger: 'any' | 'keywords';
    keywords: string[];
    post_scope: { type: 'all' | 'posts'; post_ids: string[] };
    public_replies: string[];
    ai_public_reply: boolean;
    private_message: string | null;
    ai_private_reply: boolean;
    hide_comment: boolean;
    channels: string[];
};

export type Playbook = {
    id: string;
    key: PlaybookKey;
    enabled: boolean;
    config: WelcomeConfig | CommentConfig;
    stats: {
        runs_7d: number;
        done_7d: number;
        failed_7d: number;
        last_run_at: string | null;
    };
    updated_at: string | null;
};

export type PlaybookRun = {
    id: string;
    playbook_key: PlaybookKey;
    status: 'pending' | 'done' | 'skipped' | 'failed';
    conversation_id: string | null;
    comment_id: string | null;
    contact_name: string | null;
    comment_text: string | null;
    error: string | null;
    created_at: string | null;
    finished_at: string | null;
};
