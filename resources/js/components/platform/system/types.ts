/** Admin → System health props (App\Http\Controllers\Web\Platform\SystemHealthController). */

export type HealthState = 'healthy' | 'degraded' | 'broken' | 'unknown';

export type ServiceCheck = {
    key: string;
    name: string;
    status: HealthState;
    metric: string;
    detail: string;
    value: number | null;
    uptime_30d: number | null;
    spark: number[];
};

export type QueueRow = {
    name: string;
    status: HealthState;
    depth: number | null;
    wait_seconds: number | null;
    failed_1h: number;
    failed_24h: number;
};

export type LlmProvider = {
    key: string;
    name: string;
    status: HealthState;
    primary: boolean;
    configured: boolean;
    calls_1h: number;
    error_rate: number | null;
    p95_ms: number | null;
    detail: string;
};

export type Fallback = {
    primary: string;
    chain: string[];
    active: boolean;
    serving_pct: number;
    provider: string | null;
} | null;

export type Dependency = {
    key: string;
    name: string;
    status: HealthState;
    detail: string;
};

export type HealthSnapshot = {
    checked_at: string;
    overall: HealthState;
    services: ServiceCheck[];
    queues: QueueRow[];
    providers: LlmProvider[];
    fallback: Fallback;
    dependencies: Dependency[];
};

export type HistoryDay = {
    date: string;
    state: 'ok' | 'minor' | 'major' | 'none';
    uptime: number | null;
};

export type HealthHistory = {
    days: HistoryDay[];
    overall: number | null;
    incidents: number;
};

export type IncidentSeverity = 'minor' | 'major' | 'critical';

export type IncidentUpdate = {
    id: string;
    kind: 'detected' | 'update' | 'banner' | 'resolved';
    body: string;
    user: string | null;
    created_at: string;
};

export type Incident = {
    id: string;
    code: string;
    title: string;
    message_en: string;
    message_bn: string;
    severity: IncidentSeverity;
    status: 'active' | 'resolved';
    show_banner: boolean;
    started_at: string;
    resolved_at: string | null;
    duration_minutes: number;
    declared_by?: string | null;
    updates?: IncidentUpdate[];
};

export type HealthLinks = {
    grafana: string | null;
    sentry: string | null;
    horizon: string | null;
    runbooks: string | null;
    status_page: string | null;
};
