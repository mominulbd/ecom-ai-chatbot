/** Minimal same-origin JSON fetch for web routes (session cookie + XSRF token). */
function xsrfToken(): string | null {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : null;
}

export async function jsonFetch<T>(
    url: string,
    init: { method?: 'GET' | 'POST'; body?: unknown } = {},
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

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    return (await response.json()) as T;
}
