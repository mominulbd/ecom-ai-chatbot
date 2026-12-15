import type { Locale } from '@/i18n/locale-store';
import type { Auth } from './auth';

export type WorkspaceRole = 'owner' | 'admin' | 'agent' | (string & {});

/** The active workspace (`workspace` shared prop). */
export type CurrentWorkspace = {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    timezone: string;
    role: WorkspaceRole;
    plan?: string | null;
    status?: string;
    business_type?: string | null;
    default_locale?: 'bn' | 'en';
    onboarded_at?: string | null;
    [key: string]: unknown;
};

/** One entry of the `workspaces` shared prop (switcher list). */
export type WorkspaceSummary = {
    id: string;
    name: string;
    logo_url: string | null;
    role: WorkspaceRole;
    slug?: string;
    plan?: string | null;
};

export type FlashToast = {
    type: 'success' | 'info' | 'warning' | 'error';
    message: string;
    description?: string;
    /** Machine-readable error code (Latin), e.g. "META_TOKEN_EXPIRED". */
    code?: string;
};

export type ReverbConfig = {
    key: string;
    host: string;
    port: number | string;
    scheme: 'http' | 'https' | (string & {});
};

/** Props every Inertia page receives (HandleInertiaRequests::share). */
export type SharedProps = {
    name?: string;
    auth: Auth;
    workspace: CurrentWorkspace | null;
    workspaces: WorkspaceSummary[];
    locale: Locale;
    flash: { toast: FlashToast | null };
    features: Record<string, boolean>;
    reverb: ReverbConfig | null;
    sidebarOpen?: boolean;
    /** AI reply usage for the top-bar Usage Chip (optional, provided by the billing/workspace domain). */
    usage?: {
        used: number;
        limit: number;
        /** Billing extras for the sidebar plan card (optional). */
        remaining?: number | null;
        plan?: string;
        plan_name?: string;
        status?: string;
        days_left?: number;
        ai_active?: boolean;
    } | null;
    /** Active support impersonation (admin console), shown as a banner. */
    impersonation?: {
        workspace_name: string;
        ticket?: string | null;
        ends_at?: string | null;
        stop_url?: string;
    } | null;
    /**
     * Active platform incident (Admin → System health, "Show incident banner to tenants"). Tenant pages
     * only; `message` is already in the user's locale.
     */
    platform_incident?: {
        id: string;
        code: string;
        severity: 'minor' | 'major' | 'critical';
        title: string;
        message: string;
        message_en: string;
        message_bn: string;
        started_at: string;
    } | null;
    /** Sidebar badge counters (optional, provided by feature domains), e.g. { inbox: 24 }. */
    counters?: Record<string, number>;
};
