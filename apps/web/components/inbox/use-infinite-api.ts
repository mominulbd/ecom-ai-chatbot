"use client";

/**
 * Cursor-paginated (keyset) endpoints as React Query infinite queries.
 *
 * Keys start with the endpoint key so `useInvalidate()("listConversations")` and the shell's
 * RealtimeBridge invalidations refetch these lists too. The "infinite" marker keeps the cache
 * entry apart from plain `useApiQuery` entries for the same endpoint (different data shape).
 */
import type { EndpointKey, EndpointQuery, EndpointResponse, Page } from "@ecom/contracts";
import { useInfiniteQuery, useQueryClient, type InfiniteData, type QueryKey } from "@tanstack/react-query";
import * as React from "react";
import { api, getApiWorkspace } from "@/lib/api";
import type { ApiError } from "@/lib/api-error";

/** Endpoints whose response is `{ items, nextCursor }`. */
type PagedKey = {
  [K in EndpointKey]: EndpointResponse<K> extends Page<unknown> ? K : never;
}[EndpointKey];

type ItemOf<K extends PagedKey> = EndpointResponse<K> extends Page<infer T> ? T : never;

export type InfinitePages<K extends PagedKey> = InfiniteData<EndpointResponse<K>, string | null>;

export function infiniteKey<K extends PagedKey>(key: K, params: unknown, query: unknown): QueryKey {
  return [key, getApiWorkspace() ?? null, params ?? null, query ?? null, "infinite"];
}

interface Options {
  enabled?: boolean;
  staleTime?: number;
  refetchInterval?: number | false;
}

/** Infinite list over a paged endpoint. `params` only for endpoints with path params. */
export function useApiInfinite<K extends PagedKey>(
  key: K,
  args: { params?: Record<string, string>; query?: Omit<NonNullable<EndpointQuery<K>>, "cursor"> },
  options: Options = {},
) {
  const queryKey = infiniteKey(key, args.params, args.query);
  const result = useInfiniteQuery<EndpointResponse<K>, ApiError, InfinitePages<K>, QueryKey, string | null>({
    queryKey,
    initialPageParam: null,
    queryFn: ({ pageParam, signal }) =>
      (api.call as (k: K, a: unknown) => Promise<EndpointResponse<K>>)(key, {
        params: args.params,
        query: { ...(args.query ?? {}), ...(pageParam ? { cursor: pageParam } : {}) },
        signal,
      }),
    getNextPageParam: (last) => (last as Page<unknown>).nextCursor ?? undefined,
    enabled: options.enabled,
    staleTime: options.staleTime,
    refetchInterval: options.refetchInterval,
  });

  const items = React.useMemo(() => {
    const out: ItemOf<K>[] = [];
    const seen = new Set<string>();
    for (const p of result.data?.pages ?? []) {
      for (const item of (p as Page<ItemOf<K>>).items) {
        const id = (item as { id?: string }).id;
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        out.push(item);
      }
    }
    return out;
  }, [result.data]);

  return { ...result, items, queryKey };
}

/** Patch items across every cached page of an infinite list (realtime updates, optimistic UI). */
export function useUpdateInfinite() {
  const qc = useQueryClient();
  return React.useCallback(
    <T extends { id: string }>(queryKey: QueryKey, updater: (items: T[], pageIndex: number) => T[]) => {
      qc.setQueryData<InfiniteData<Page<T>, string | null>>(queryKey, (old) => {
        if (!old) return old;
        return { ...old, pages: old.pages.map((p, i) => ({ ...p, items: updater(p.items, i) })) };
      });
    },
    [qc],
  );
}
