export type ChannelType =
    | 'messenger'
    | 'fb_comments'
    | 'instagram'
    | 'whatsapp'
    | 'tiktok';
export type HealthState = 'healthy' | 'warning' | 'broken' | 'disconnected';
export type CheckStatus = 'ok' | 'warn' | 'fail';

export interface HealthCheck {
    key: string;
    status: CheckStatus;
    value?: string | null;
}

export interface Channel {
    id: string;
    type: ChannelType;
    status: 'active' | 'needs_reauth' | 'error' | 'disconnected';
    name: string;
    external_id: string;
    external_parent_id: string | null;
    username: string | null;
    picture_url: string | null;
    ai_enabled: boolean;
    webhook_subscribed: boolean;
    health: {
        state: HealthState;
        issue: string | null;
        checked_at: string | null;
        missing_scopes: string[];
        checks: HealthCheck[];
    };
    settings: Record<string, unknown>;
    scopes: string[];
    token_expires_at: string | null;
    last_event_at: string | null;
    last_error: string | null;
    last_error_at: string | null;
    connected_by?: { id: string; name: string } | null;
    connected_at: string | null;
    disconnected_at: string | null;
    stats?: { today: number; spark: number[] };
}

export interface Kpis {
    connected: number;
    healthy: number;
    warning: number;
    broken: number;
}

export interface UsageItem {
    used: number;
    limit: number | null;
}

export interface Usage {
    plan: string | null;
    fb_pages: UsageItem;
    ig_accounts: UsageItem;
    wa_numbers: UsageItem;
}

export interface MetaConfig {
    app_id: string | null;
    graph_version: string;
    flb_config_id: string | null;
    wa_es_config_id: string | null;
    facebook: boolean;
    instagram: boolean;
    whatsapp: boolean;
}

export interface TemplateComponents {
    header:
        | null
        | { format: 'TEXT'; text: string; example: string | null }
        | {
              format: 'IMAGE' | 'VIDEO' | 'DOCUMENT';
              example_media_id: string | null;
              example_url: string | null;
          };
    body: { text: string; examples: string[] };
    footer: null | { text: string };
    buttons: Array<{
        type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'OTP';
        text: string;
        url?: string;
        example?: string | null;
        phone_number?: string;
    }>;
    unsupported?: string[];
}

export interface WhatsappTemplate {
    id: string;
    channel_id: string;
    meta_template_id: string | null;
    name: string;
    language: string;
    category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
    status: string;
    rejected_reason: string | null;
    quality_rating: string;
    components: TemplateComponents;
    preview_text: string;
    sendable: boolean;
    status_updated_at: string | null;
    created_at: string | null;
}
