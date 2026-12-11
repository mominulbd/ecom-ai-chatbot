/** Same-origin JSON calls to the couriers web endpoints (session cookie + XSRF). Errors carry the API's message/code. */
export class CourierApiError extends Error {
    constructor(
        message: string,
        public status: number,
        public code: string | null,
        public errors: Record<string, string[]> = {},
    ) {
        super(message);
    }
}

function xsrfToken(): string | null {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : null;
}

export async function courierFetch<T>(
    url: string,
    init: {
        method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
        body?: unknown;
    } = {},
): Promise<T> {
    const token = xsrfToken();
    const response = await fetch(url, {
        method: init.method ?? 'GET',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(init.body !== undefined
                ? { 'Content-Type': 'application/json' }
                : {}),
            ...(token ? { 'X-XSRF-TOKEN': token } : {}),
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });

    if (response.status === 204) {
        return undefined as T;
    }

    const json = (await response.json().catch(() => ({}))) as {
        message?: string;
        code?: string;
        errors?: Record<string, string[]>;
    };

    if (!response.ok) {
        throw new CourierApiError(
            json.message ?? `HTTP ${response.status}`,
            response.status,
            json.code ?? null,
            json.errors ?? {},
        );
    }

    return json as T;
}
