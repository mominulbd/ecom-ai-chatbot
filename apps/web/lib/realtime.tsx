"use client";

/**
 * Centrifugo realtime client.
 *
 * <RealtimeProvider> (mounted in the app shell) opens ONE websocket per tab using a short-lived
 * connection token from GET /api/v1/realtime/token. Private channels get subscription tokens from
 * POST /api/v1/realtime/subscribe-token (the API checks membership before signing).
 *
 *   useRealtimeChannel(RT_CHANNELS.inbox(workspaceId), InboxEvent, (evt) => { ... });
 *
 * Payloads are zod-validated against @ecom/contracts; invalid publications are dropped (logged in dev).
 * After a reconnect where history recovery failed, `onResync` fires so callers can refetch via REST.
 */
import { Centrifuge, type Subscription } from "centrifuge";
import * as React from "react";
import type { z } from "zod";
import { api } from "./api";

export type RealtimeState = "disconnected" | "connecting" | "connected";

interface RealtimeContextValue {
  client: Centrifuge | null;
  state: RealtimeState;
}

/** Reference counts per client+channel so several components can share one subscription. */
const subscriptionRefs = new WeakMap<Centrifuge, Map<string, number>>();

const RealtimeContext = React.createContext<RealtimeContextValue>({ client: null, state: "disconnected" });

export function RealtimeProvider({ enabled = true, children }: { enabled?: boolean; children: React.ReactNode }) {
  const [client, setClient] = React.useState<Centrifuge | null>(null);
  const [state, setState] = React.useState<RealtimeState>("disconnected");

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let centrifuge: Centrifuge | null = null;

    (async () => {
      try {
        setState("connecting");
        const first = await api.call("realtimeToken");
        if (cancelled) return;
        let initialToken: string | null = first.token;
        centrifuge = new Centrifuge(first.url, {
          // The first token is reused once; refreshes fetch a new one from the API.
          getToken: async () => {
            if (initialToken) {
              const t = initialToken;
              initialToken = null;
              return t;
            }
            const next = await api.call("realtimeToken");
            return next.token;
          },
          minReconnectDelay: 500,
          maxReconnectDelay: 20_000,
        });
        centrifuge.on("connecting", () => setState("connecting"));
        centrifuge.on("connected", () => setState("connected"));
        centrifuge.on("disconnected", () => setState("disconnected"));
        centrifuge.connect();
        setClient(centrifuge);
      } catch (error) {
        if (process.env.NODE_ENV !== "production") console.warn("[realtime] could not connect", error);
        if (!cancelled) setState("disconnected");
      }
    })();

    return () => {
      cancelled = true;
      centrifuge?.disconnect();
      setClient(null);
      setState("disconnected");
    };
  }, [enabled]);

  const value = React.useMemo(() => ({ client, state }), [client, state]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

/** Connection state for "Live" indicators. */
export function useRealtimeState(): RealtimeState {
  return React.useContext(RealtimeContext).state;
}

/**
 * Subscribe to a private Centrifugo channel. Pass `null` as channel to skip.
 * The handler may change between renders without resubscribing.
 */
export function useRealtimeChannel<S extends z.ZodType>(
  channel: string | null | undefined,
  schema: S,
  onEvent: (event: z.infer<S>) => void,
  options: { onResync?: () => void } = {},
): void {
  const { client } = React.useContext(RealtimeContext);
  const handlerRef = React.useRef(onEvent);
  const resyncRef = React.useRef(options.onResync);
  React.useEffect(() => {
    handlerRef.current = onEvent;
    resyncRef.current = options.onResync;
  });

  React.useEffect(() => {
    if (!client || !channel) return;
    const refs = subscriptionRefs.get(client) ?? new Map<string, number>();
    subscriptionRefs.set(client, refs);
    let sub: Subscription | null = client.getSubscription(channel);
    const created = !sub;
    sub ??= client.newSubscription(channel, {
      getToken: async () => (await api.call("realtimeSubscribeToken", { body: { channel } })).token,
      recoverable: true,
      positioned: true,
    });

    const onPublication = (ctx: { data: unknown }) => {
      const parsed = schema.safeParse(ctx.data);
      if (parsed.success) handlerRef.current(parsed.data);
      else if (process.env.NODE_ENV !== "production") console.warn(`[realtime] dropped invalid event on ${channel}`, parsed.error.issues);
    };
    const onSubscribed = (ctx: { wasRecovering: boolean; recovered: boolean }) => {
      if (ctx.wasRecovering && !ctx.recovered) resyncRef.current?.();
    };

    sub.on("publication", onPublication);
    sub.on("subscribed", onSubscribed);
    refs.set(channel, (refs.get(channel) ?? 0) + 1);
    if (created) sub.subscribe();

    return () => {
      sub?.removeListener("publication", onPublication);
      sub?.removeListener("subscribed", onSubscribed);
      const left = (refs.get(channel) ?? 1) - 1;
      if (left <= 0) {
        refs.delete(channel);
        if (sub) {
          sub.unsubscribe();
          client.removeSubscription(sub);
        }
      } else {
        refs.set(channel, left);
      }
    };
  }, [client, channel, schema]);
}
