/**
 * Realtime (Laravel Reverb via Echo).
 *
 * `configureRealtime()` runs once from app.tsx with the `reverb` shared prop, falling back to the
 * VITE_REVERB_* env vars. Feature code then uses the @laravel/echo-react hooks, re-exported here:
 *
 *   import { useEcho } from '@/lib/echo';
 *   useEcho(`workspace.${workspace.id}`, 'Inbox.MessageReceived', (e) => { … });
 *
 * Private channels authorise through POST /broadcasting/auth (session cookie + CSRF, handled by Echo).
 */
import { configureEcho } from '@laravel/echo-react';
import Pusher from 'pusher-js';
import type { ReverbConfig } from '@/types';

export {
    echo,
    echoIsConfigured,
    useChannel,
    useConnectionStatus,
    useEcho,
    useEchoModel,
    useEchoNotification,
    useEchoPresence,
    useEchoPublic,
} from '@laravel/echo-react';

let configured = false;

export function configureRealtime(config?: ReverbConfig | null): boolean {
    if (configured || typeof window === 'undefined') {
        return configured;
    }

    const env = import.meta.env;
    const key = config?.key || env.VITE_REVERB_APP_KEY;

    if (!key) {
        return false;
    }

    const scheme = String(config?.scheme || env.VITE_REVERB_SCHEME || 'https');
    const port = Number(
        config?.port || env.VITE_REVERB_PORT || (scheme === 'https' ? 443 : 80),
    );

    (window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;

    configureEcho({
        broadcaster: 'reverb',
        key,
        wsHost:
            config?.host || env.VITE_REVERB_HOST || window.location.hostname,
        wsPort: port,
        wssPort: port,
        forceTLS: scheme === 'https',
        enabledTransports: ['ws', 'wss'],
    });

    configured = true;

    return true;
}
