/** JSON calls to web routes (session + CSRF) for widgets that don't navigate (quote, pickers, uploads, CSV preview). */
function xsrf(): string {
    const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);

    return m ? decodeURIComponent(m[1]) : '';
}

export class HttpError extends Error {
    constructor(
        message: string,
        public status: number,
        public body: {
            message?: string;
            code?: string;
            errors?: Record<string, string[]>;
        } | null,
    ) {
        super(message);
    }
}

export async function http<T>(
    url: string,
    options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
    const isForm = options.body instanceof FormData;
    const res = await fetch(url, {
        method: options.method ?? (options.body ? 'POST' : 'GET'),
        credentials: 'same-origin',
        signal: options.signal,
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrf(),
            ...(options.body && !isForm
                ? { 'Content-Type': 'application/json' }
                : {}),
        },
        body: options.body
            ? isForm
                ? (options.body as FormData)
                : JSON.stringify(options.body)
            : undefined,
    });
    const text = await res.text();
    const json = text
        ? (() => {
              try {
                  return JSON.parse(text);
              } catch {
                  return null;
              }
          })()
        : null;

    if (!res.ok) {
        throw new HttpError(json?.message ?? res.statusText, res.status, json);
    }

    return json as T;
}
