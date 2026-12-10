"use client";

import type { Comment, CommentChannel, EndpointQuery } from "@ecom/contracts";
import { ArrowLeft, Cable, ExternalLink, ImageIcon, Layers, MessageSquareText, SearchX } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { useApiInfinite } from "../use-infinite-api";
import { CommentCard } from "./comment-card";

type StatusFilter = "all" | "unreplied" | "replied" | "hidden" | "failed";
const STATUSES: StatusFilter[] = ["unreplied", "all", "replied", "hidden", "failed"];

interface PostSummary {
  externalId: string;
  channel: CommentChannel;
  channelName: string;
  permalink: string | null;
  preview: string | null;
  thumbnailUrl: string | null;
  total: number;
  unreplied: number;
  latestAt: string;
}

// Fallback while GET /comments/posts (endpoints.listCommentPosts) is loading or unavailable: derive the rail from
// the most recent loaded comments.
function summarizePosts(comments: Comment[]): PostSummary[] {
  const map = new Map<string, PostSummary>();
  for (const c of comments) {
    const s = map.get(c.post.externalId) ?? {
      externalId: c.post.externalId,
      channel: c.channel,
      channelName: c.channelName,
      permalink: c.post.permalink,
      preview: c.post.preview,
      thumbnailUrl: c.post.thumbnailUrl,
      total: 0,
      unreplied: 0,
      latestAt: c.commentedAt,
    };
    s.total += 1;
    if (!c.publicReply && !c.privateReply && !c.isHidden) s.unreplied += 1;
    if (c.commentedAt > s.latestAt) s.latestAt = c.commentedAt;
    map.set(c.post.externalId, s);
  }
  return [...map.values()].sort((a, b) => b.latestAt.localeCompare(a.latestAt));
}

/** Top-level comments with their loaded replies (parentExternalId → parent.externalId). */
function threadComments(comments: Comment[]): { root: Comment; replies: Comment[] }[] {
  const byExternal = new Map(comments.map((c) => [c.externalId, c]));
  const replies = new Map<string, Comment[]>();
  const roots: Comment[] = [];
  for (const c of comments) {
    if (c.parentExternalId && byExternal.has(c.parentExternalId)) {
      const arr = replies.get(c.parentExternalId) ?? [];
      arr.push(c);
      replies.set(c.parentExternalId, arr);
    } else {
      roots.push(c);
    }
  }
  return roots.map((root) => ({
    root,
    replies: (replies.get(root.externalId) ?? []).sort((a, b) => a.commentedAt.localeCompare(b.commentedAt)),
  }));
}

export function CommentsView() {
  const t = useTranslations("comments");
  const fmt = useFormat();
  const { workspaceId } = useSession();
  const [status, setStatus] = React.useState<StatusFilter>("unreplied");
  const [channel, setChannel] = React.useState<CommentChannel | "all">("all");
  const [q, setQ] = React.useState("");
  const [post, setPost] = React.useState<string | null>(null);

  type Q = Omit<NonNullable<EndpointQuery<"listComments">>, "cursor">;
  const baseQuery: Q = React.useMemo(
    () => ({ limit: 100, status, ...(channel !== "all" ? { channel } : {}), ...(q ? { q } : {}) }),
    [status, channel, q],
  );
  const postQuery: Q = React.useMemo(() => ({ ...baseQuery, limit: 50, ...(post ? { postExternalId: post } : {}) }), [baseQuery, post]);

  const all = useApiInfinite("listComments", { query: baseQuery }, { enabled: Boolean(workspaceId) });
  const scoped = useApiInfinite("listComments", { query: postQuery }, { enabled: Boolean(workspaceId) && post !== null });
  const stream = post ? scoped : all;

  const postsQuery = useApiQuery(
    "listCommentPosts",
    { query: { limit: 100, ...(channel !== "all" ? { channel } : {}), ...(q ? { q } : {}) } },
    { enabled: Boolean(workspaceId) },
  );
  const posts = React.useMemo<PostSummary[]>(
    () =>
      postsQuery.data
        ? postsQuery.data.items.map((p) => ({
            externalId: p.externalId,
            channel: p.channel,
            channelName: p.channelName,
            permalink: p.permalink,
            preview: p.preview,
            thumbnailUrl: p.thumbnailUrl,
            total: p.totalComments,
            unreplied: p.unrepliedComments,
            latestAt: p.lastCommentAt,
          }))
        : summarizePosts(all.items),
    [postsQuery.data, all.items],
  );
  const threads = React.useMemo(() => threadComments(stream.items), [stream.items]);
  const selectedPost = post ? posts.find((p) => p.externalId === post) : undefined;

  // Group threads by post when showing all posts.
  const grouped = React.useMemo(() => {
    if (post) return null;
    const out = new Map<string, { root: Comment; replies: Comment[] }[]>();
    for (const th of threads) {
      const arr = out.get(th.root.post.externalId) ?? [];
      arr.push(th);
      out.set(th.root.post.externalId, arr);
    }
    return out;
  }, [threads, post]);

  const sentinel = React.useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = stream;
  React.useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const filtered = q !== "" || channel !== "all" || status !== "all";

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[480px] overflow-hidden bg-surface lg:h-[calc(100dvh-4rem)]">
      {/* Posts rail */}
      <aside className={cn("w-full shrink-0 flex-col border-e border-line lg:flex lg:w-[320px]", post ? "hidden" : "flex")} aria-label={t("posts.title")}>
        <div className="flex flex-col gap-3 border-b border-line px-4 pt-4 pb-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-fg">{t("title")}</h1>
            <p className="text-xs text-fg-tertiary">{t("subtitle")}</p>
          </div>
          <SearchInput size="sm" onDebouncedChange={(v) => setQ(v.trim())} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} />
          <SegmentedControl<CommentChannel | "all">
            size="sm"
            label={t("channelLabel")}
            value={channel}
            onValueChange={setChannel}
            options={[
              { value: "all", label: t("channels.all") },
              { value: "fb_comments", label: "Facebook", icon: <ChannelIcon channel="facebook" size={12} /> },
              { value: "instagram", label: "Instagram", icon: <ChannelIcon channel="instagram" size={12} /> },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <button
            type="button"
            onClick={() => setPost(null)}
            className={cn(
              "mb-1 flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-start transition-colors",
              post === null ? "bg-brand-subtle/70 text-brand-text" : "text-fg hover:bg-hover",
            )}
          >
            <span className="flex size-11 items-center justify-center rounded-lg bg-muted text-fg-secondary">
              <Layers className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-13 font-medium">{t("posts.all")}</span>
              <span className="block text-11 text-fg-tertiary">{t("posts.allHint", { count: fmt.number(all.items.length) })}</span>
            </span>
          </button>
          {all.isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-2.5 py-2.5">
                <Skeleton shape="block" className="size-11 rounded-lg" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))
          ) : all.isError ? (
            <ErrorState size="sm" error={all.error} onRetry={() => void all.refetch()} retrying={all.isRefetching} />
          ) : (
            posts.map((p) => (
              <button
                key={p.externalId}
                type="button"
                onClick={() => setPost(p.externalId)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-start transition-colors",
                  post === p.externalId ? "bg-brand-subtle/70" : "hover:bg-hover",
                )}
              >
                <PostThumb url={p.thumbnailUrl} channel={p.channel} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-13 text-fg">{p.preview ?? t("posts.untitled")}</span>
                  <span className="mt-0.5 flex items-center gap-2 text-11 text-fg-tertiary tabular">
                    {t("posts.comments", { count: fmt.number(p.total) })}
                    <span>·</span>
                    {fmt.relativeShort(p.latestAt)}
                  </span>
                </span>
                {p.unreplied > 0 ? (
                  <span className="min-w-5 rounded-full bg-warning-subtle px-1.5 text-center text-[11px] font-semibold leading-5 text-warning-text tabular">
                    {fmt.number(p.unreplied)}
                  </span>
                ) : null}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Comment stream */}
      <section className={cn("min-w-0 flex-1 flex-col", post ? "flex" : "hidden lg:flex")}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-3 sm:px-5">
          {post ? <IconButton className="lg:hidden" label={t("back")} icon={<ArrowLeft className="rtl:rotate-180" />} onClick={() => setPost(null)} /> : null}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-fg">{selectedPost ? (selectedPost.preview ?? t("posts.untitled")) : t("posts.all")}</p>
            {selectedPost ? (
              <p className="flex items-center gap-1.5 text-11 text-fg-tertiary">
                <ChannelIcon channel={selectedPost.channel === "fb_comments" ? "facebook" : "instagram"} size={12} />
                {selectedPost.channelName}
                {selectedPost.permalink ? (
                  <a href={selectedPost.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-fg-link hover:underline">
                    · {t("posts.viewPost")}
                    <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="w-full overflow-x-auto sm:w-auto">
            <SegmentedControl<StatusFilter>
              size="sm"
              label={t("statusLabel")}
              value={status}
              onValueChange={setStatus}
              options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-canvas px-3 py-5 sm:px-6">
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {stream.isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton shape="circle" className="size-10" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton shape="block" className="h-20 w-full rounded-2xl" />
                    <Skeleton className="h-6 w-64" />
                  </div>
                </div>
              ))
            ) : stream.isError ? (
              <ErrorState error={stream.error} onRetry={() => void stream.refetch()} retrying={stream.isRefetching} className="mt-10" />
            ) : threads.length === 0 ? (
              filtered ? (
                <EmptyState
                  className="mt-10"
                  tone={status === "unreplied" ? "brand" : "neutral"}
                  icon={status === "unreplied" ? <MessageSquareText /> : <SearchX />}
                  title={status === "unreplied" ? t("empty.allCaughtUp") : t("empty.noResults")}
                  description={status === "unreplied" ? t("empty.allCaughtUpHint") : t("empty.noResultsHint")}
                />
              ) : (
                <EmptyState
                  className="mt-10"
                  icon={<Cable />}
                  title={t("empty.title")}
                  description={t("empty.description")}
                  actions={
                    <Link href="/channels" className={buttonVariants({ size: "md" })}>
                      {t("empty.cta")}
                    </Link>
                  }
                />
              )
            ) : grouped ? (
              [...grouped.entries()].map(([postId, list]) => {
                const first = list[0]?.root;
                if (!first) return null;
                return (
                  <article key={postId} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
                    <button
                      type="button"
                      onClick={() => setPost(postId)}
                      className="flex w-full items-center gap-3 border-b border-line bg-subtle/50 px-4 py-3 text-start hover:bg-hover"
                    >
                      <PostThumb url={first.post.thumbnailUrl} channel={first.channel} small />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 text-13 font-medium text-fg">{first.post.preview ?? t("posts.untitled")}</span>
                        <span className="text-11 text-fg-tertiary">{first.channelName}</span>
                      </span>
                      <span className="text-11 text-fg-tertiary tabular">{t("posts.comments", { count: fmt.number(list.length) })}</span>
                    </button>
                    <div className="flex flex-col gap-5 p-4">
                      {list.map(({ root, replies }) => (
                        <CommentCard key={root.id} comment={root} replies={replies} fmt={fmt} />
                      ))}
                    </div>
                  </article>
                );
              })
            ) : (
              threads.map(({ root, replies }) => (
                <div key={root.id} className="rounded-2xl border border-line bg-surface p-4 shadow-xs">
                  <CommentCard comment={root} replies={replies} fmt={fmt} />
                </div>
              ))
            )}
            {stream.hasNextPage ? (
              <div ref={sentinel} className="flex h-12 items-center justify-center">
                {stream.isFetchingNextPage ? <Spinner /> : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function PostThumb({ url, channel, small }: { url: string | null; channel: CommentChannel; small?: boolean }) {
  return (
    <span className={cn("relative shrink-0 overflow-hidden rounded-lg bg-muted", small ? "size-9" : "size-11")}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        <span className="flex size-full items-center justify-center text-fg-tertiary">
          <ImageIcon className="size-4" />
        </span>
      )}
      <span className="absolute -end-0.5 -bottom-0.5">
        <ChannelIcon channel={channel === "fb_comments" ? "facebook" : "instagram"} variant="badge" size={14} />
      </span>
    </span>
  );
}
