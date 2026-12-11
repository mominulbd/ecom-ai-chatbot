/**
 * Minimal Facebook JS SDK loader + WhatsApp Embedded Signup helpers.
 * The SDK is loaded once per page; FB.login must be called from a user gesture (click) so the popup opens.
 */
export interface FbLoginResponse {
    status?: string;
    authResponse?: { code?: string; accessToken?: string } | null;
}

export interface FbSdk {
    init(opts: {
        appId: string;
        autoLogAppEvents?: boolean;
        xfbml?: boolean;
        version: string;
    }): void;
    login(
        cb: (res: FbLoginResponse) => void,
        opts: Record<string, unknown>,
    ): void;
}

declare global {
    interface Window {
        FB?: FbSdk;
        fbAsyncInit?: () => void;
    }
}

let loading: Promise<FbSdk> | null = null;

export function loadFacebookSdk(
    appId: string,
    version: string,
    locale: 'bn' | 'en',
): Promise<FbSdk> {
    if (typeof window === 'undefined')
        return Promise.reject(new Error('browser only'));
    if (window.FB) return Promise.resolve(window.FB);
    if (loading) return loading;
    loading = new Promise<FbSdk>((resolve, reject) => {
        const timer = window.setTimeout(() => {
            loading = null;
            reject(new Error('Facebook SDK load timeout'));
        }, 15_000);
        window.fbAsyncInit = () => {
            if (!window.FB) return;
            window.FB.init({
                appId,
                autoLogAppEvents: true,
                xfbml: false,
                version,
            });
            window.clearTimeout(timer);
            resolve(window.FB);
        };
        const script = document.createElement('script');
        script.src = `https://connect.facebook.net/${locale === 'bn' ? 'bn_IN' : 'en_US'}/sdk.js`;
        script.async = true;
        script.defer = true;
        script.crossOrigin = 'anonymous';
        script.onerror = () => {
            window.clearTimeout(timer);
            loading = null;
            reject(new Error('Facebook SDK failed to load'));
        };
        document.body.appendChild(script);
    });
    return loading;
}

export interface EmbeddedSignupSession {
    phoneNumberId: string;
    wabaId: string;
    businessId?: string;
    coexistence: boolean;
}

export type EmbeddedSignupMessage =
    | { kind: 'finish'; session: EmbeddedSignupSession }
    | { kind: 'cancel'; step: string | null; error: string | null };

/** Parses `message` events posted by Embedded Signup (origin *.facebook.com, type WA_EMBEDDED_SIGNUP). */
export function parseEmbeddedSignupMessage(
    event: MessageEvent,
): EmbeddedSignupMessage | null {
    let host: string;
    try {
        host = new URL(event.origin).hostname;
    } catch {
        return null;
    }
    if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return null;
    let data: unknown = event.data;
    if (typeof data === 'string') {
        try {
            data = JSON.parse(data);
        } catch {
            return null;
        }
    }
    if (!data || typeof data !== 'object') return null;
    const d = data as {
        type?: string;
        event?: string;
        data?: Record<string, string | undefined>;
    };
    if (d.type !== 'WA_EMBEDDED_SIGNUP') return null;
    const payload = d.data ?? {};
    if (d.event === 'CANCEL')
        return {
            kind: 'cancel',
            step: payload['current_step'] ?? null,
            error: payload['error_message'] ?? null,
        };
    if (
        d.event === 'FINISH' ||
        d.event === 'FINISH_ONLY_WABA' ||
        d.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
    ) {
        const phoneNumberId = payload['phone_number_id'];
        const wabaId = payload['waba_id'];
        if (!phoneNumberId || !wabaId)
            return {
                kind: 'cancel',
                step: d.event,
                error: 'missing_phone_number',
            };
        return {
            kind: 'finish',
            session: {
                phoneNumberId,
                wabaId,
                ...(payload['business_id']
                    ? { businessId: payload['business_id'] }
                    : {}),
                coexistence:
                    d.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
            },
        };
    }
    return null;
}
