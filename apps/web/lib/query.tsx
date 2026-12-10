"use client";

/**
 * React Query integration for the typed API client.
 *
 *   const kpis = useApiQuery("homeKpis", { query: { range } });
 *   const send = useApiMutation("sendMessage", { onSuccess: () => invalidate("listMessages") });
 *   send.mutate({ params: { conversationId }, body });
 *
 * Query keys are `[endpointKey, workspaceId, params, query]`, so switching workspace never
 * shows another tenant's cached data, and `invalidate("listConversations")` hits every variant.
 */
import type { EndpointKey, EndpointResponse } from "@ecom/contracts";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseMutationOptions,
  type UseQueryOptions,
} from "@tanstack/react-query";
import * as React from "react";
import { api, getApiWorkspace, type CallArgs, type CallArgsTuple } from "./api";
import { ApiError } from "./api-error";

export function apiQueryKey<K extends EndpointKey>(key: K, args?: Partial<CallArgs<K>>, workspaceId?: string | null): QueryKey {
  const a = (args ?? {}) as { params?: unknown; query?: unknown; workspaceId?: string | null };
  return [key, a.workspaceId ?? workspaceId ?? getApiWorkspace() ?? null, a.params ?? null, a.query ?? null];
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname.startsWith("/login")) return;
  const next = encodeURIComponent(`${pathname}${search}`);
  window.location.assign(`/login?next=${next}`);
}

function makeQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ApiError && error.kind === "unauthenticated") redirectToLogin();
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (error instanceof ApiError && error.kind === "unauthenticated") redirectToLogin();
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          if (error instanceof ApiError) {
            if (["unauthenticated", "forbidden", "notFound", "validation", "invalidResponse"].includes(error.kind)) return false;
            if (error.kind === "rateLimited") return failureCount < 2;
          }
          return failureCount < 2;
        },
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
      mutations: { retry: false },
    },
  });
}

let browserClient: QueryClient | undefined;
function getQueryClient(): QueryClient {
  if (typeof window === "undefined") return makeQueryClient();
  browserClient ??= makeQueryClient();
  return browserClient;
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(getQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

type ApiQueryOptions<K extends EndpointKey, TData> = Omit<
  UseQueryOptions<EndpointResponse<K>, ApiError, TData, QueryKey>,
  "queryKey" | "queryFn"
>;

/** Typed GET (or any idempotent) endpoint as a React Query. */
export function useApiQuery<K extends EndpointKey, TData = EndpointResponse<K>>(
  key: K,
  ...rest: [...CallArgsTuple<K>, options?: ApiQueryOptions<K, TData>]
) {
  const args = rest[0] as CallArgs<K> | undefined;
  const options = rest[1] as ApiQueryOptions<K, TData> | undefined;
  return useQuery<EndpointResponse<K>, ApiError, TData, QueryKey>({
    queryKey: apiQueryKey(key, args),
    queryFn: ({ signal }) => (api.call as (k: K, a: unknown) => Promise<EndpointResponse<K>>)(key, { ...(args ?? {}), signal }),
    ...options,
  });
}

type ApiMutationOptions<K extends EndpointKey, TContext> = Omit<
  UseMutationOptions<EndpointResponse<K>, ApiError, CallArgs<K>, TContext>,
  "mutationFn"
>;

/** Typed mutation; variables are the call args (`{ params, body, query }`). */
export function useApiMutation<K extends EndpointKey, TContext = unknown>(key: K, options?: ApiMutationOptions<K, TContext>) {
  return useMutation<EndpointResponse<K>, ApiError, CallArgs<K>, TContext>({
    mutationKey: [key],
    mutationFn: (args) => (api.call as (k: K, a: unknown) => Promise<EndpointResponse<K>>)(key, args),
    ...options,
  });
}

/** Invalidate every cached variant of one or more endpoints (current workspace and others). */
export function useInvalidate() {
  const qc = useQueryClient();
  return React.useCallback(
    (...keys: EndpointKey[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] }))).then(() => undefined),
    [qc],
  );
}

/** Write a response into the cache (e.g. after a mutation returns the updated entity). */
export function useSetApiData() {
  const qc = useQueryClient();
  return React.useCallback(
    <K extends EndpointKey>(key: K, args: Partial<CallArgs<K>> | undefined, updater: (old: EndpointResponse<K> | undefined) => EndpointResponse<K> | undefined) =>
      qc.setQueryData<EndpointResponse<K>>(apiQueryKey(key, args), updater),
    [qc],
  );
}
