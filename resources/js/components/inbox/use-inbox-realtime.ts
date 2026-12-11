import * as React from 'react';
import { echo, echoIsConfigured } from '@/lib/echo';

type Handler = (payload: never) => void;

/**
 * Subscribes to Inbox broadcast events on a private channel (`workspace.{id}` / `conversation.{id}`).
 * Events use `broadcastAs()` names, so they are listened to with a leading dot. No-op when Reverb is not configured.
 */
export function useInboxChannel(
    channel: string | null,
    handlers: Record<string, Handler>,
): void {
    const ref = React.useRef(handlers);
    ref.current = handlers;
    const events = Object.keys(handlers).join('|');

    React.useEffect(() => {
        if (!channel || !echoIsConfigured()) {
            return;
        }

        const ch = echo().private(channel);
        const names = events.split('|').filter(Boolean);
        const bound = names.map((name) => {
            const fn = (payload: unknown) =>
                (ref.current[name] as (p: unknown) => void | undefined)?.(
                    payload,
                );
            ch.listen(`.${name}`, fn);

            return [name, fn] as const;
        });

        return () => {
            bound.forEach(([name, fn]) => ch.stopListening(`.${name}`, fn));
        };
    }, [channel, events]);
}

/**
 * Agent collision hints: whispers `typing` on the conversation channel and reports who else is typing.
 */
export function useTypingWhisper(
    conversationId: string | null,
    me: { id: string; name: string } | null,
) {
    const [typing, setTyping] = React.useState<{
        id: string;
        name: string;
    } | null>(null);
    const lastSent = React.useRef(0);

    React.useEffect(() => {
        setTyping(null);

        if (!conversationId || !echoIsConfigured()) {
            return;
        }

        const ch = echo().private(`conversation.${conversationId}`);
        let timer: number | undefined;
        const onWhisper = (e: { user_id: string; name: string }) => {
            if (e.user_id === me?.id) {
                return;
            }

            setTyping({ id: e.user_id, name: e.name });
            window.clearTimeout(timer);
            timer = window.setTimeout(() => setTyping(null), 5000);
        };
        ch.listenForWhisper('typing', onWhisper);

        return () => {
            window.clearTimeout(timer);
            ch.stopListeningForWhisper('typing', onWhisper);
        };
    }, [conversationId, me?.id]);

    const notifyTyping = React.useCallback(() => {
        if (
            !conversationId ||
            !me ||
            !echoIsConfigured() ||
            Date.now() - lastSent.current < 2500
        ) {
            return;
        }

        lastSent.current = Date.now();

        try {
            echo()
                .private(`conversation.${conversationId}`)
                .whisper('typing', { user_id: me.id, name: me.name });
        } catch {
            /* socket not connected yet */
        }
    }, [conversationId, me]);

    return { typing, notifyTyping };
}
