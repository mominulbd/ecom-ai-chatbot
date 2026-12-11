/** Shapes of the workspace settings props (App\Http\Resources\Workspace\*). */

export type WorkspaceProfile = {
    district: string | null;
    address: string | null;
    postcode: string | null;
    facebook_page: string | null;
    whatsapp: string | null;
    email: string | null;
    dbid: string | null;
    trade_license: string | null;
    bin: string | null;
};

export type RegionPreferences = {
    digits: 'auto' | 'bn' | 'latin';
    time_format: '12h' | '24h';
    date_format: 'd_mmm_yyyy' | 'd_mmmm_yyyy' | 'dd_mm_yyyy' | 'yyyy_mm_dd';
    currency_display: 'symbol' | 'code';
    week_start: 'saturday' | 'sunday' | 'monday';
    weekend: 'none' | 'friday' | 'saturday' | 'sunday';
    ai_reply_languages: ('bn' | 'banglish' | 'en')[];
};

export type WorkspaceSettings = {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    business_type: string | null;
    phone: string | null;
    timezone: string;
    default_locale: 'bn' | 'en';
    plan: string;
    status: string;
    profile: WorkspaceProfile;
    district_label: string | null;
    region: RegionPreferences;
    created_at: string | null;
    updated_at: string | null;
};

export type SettingsAbilities = { manage: boolean; delete: boolean };

export type NotificationChannel = 'in_app' | 'email' | 'push' | 'sms';

export type NotificationPreferencesData = {
    events: Record<string, Record<NotificationChannel, boolean | null>>;
    quiet_hours: {
        enabled: boolean;
        from: string;
        to: string;
        allow_critical: boolean;
    };
    groups: Record<string, string[]>;
    critical: string[];
    sms_events: string[];
};

export type UsageSummary = {
    period: '7d' | '30d' | '90d';
    from: string;
    to: string;
    ai_replies: number;
    messages_in: number;
    messages_out: number;
    calls: number;
    failed_calls: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd_micros: number;
    by_provider: {
        provider: string;
        calls: number;
        replies: number;
        input_tokens: number;
        output_tokens: number;
        cost_usd_micros: number;
    }[];
    by_purpose: { purpose: string; calls: number; cost_usd_micros: number }[];
    daily: { day: string; ai_replies: number; cost_usd_micros: number }[];
};
