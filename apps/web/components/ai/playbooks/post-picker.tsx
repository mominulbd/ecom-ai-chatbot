"use client";

import { Check, Hash, ImageOff, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { cn } from "@/lib/utils";

interface PostOption {
  externalId: string;
  channel: "fb_comments" | "instagram";
  preview: string | null;
  thumbnailUrl: string | null;
  permalink: string | null;
  comments: number;
}

export interface PostPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  max?: number;
}

/**
 * Choose posts for the comment playbook. Recent posts are derived from recent comments (the posts people are
 * actually commenting on); any other post can be added by its id.
 */
export function PostPicker({ value, onChange, disabled, max = 50 }: PostPickerProps) {
  const t = useTranslations("ai.playbooks.comment.posts");
  const fmt = useFormat();
  const [manual, setManual] = React.useState("");
  const comments = useApiQuery("listComments", { query: { limit: 100, status: "all" } }, { staleTime: 60_000, retry: false });

  const posts = React.useMemo<PostOption[]>(() => {
    const map = new Map<string, PostOption>();
    for (const c of comments.data?.items ?? []) {
      const prev = map.get(c.post.externalId);
      if (prev) prev.comments += 1;
      else
        map.set(c.post.externalId, {
          externalId: c.post.externalId,
          channel: c.channel,
          preview: c.post.preview,
          thumbnailUrl: c.post.thumbnailUrl,
          permalink: c.post.permalink,
          comments: 1,
        });
    }
    return [...map.values()];
  }, [comments.data]);

  const selected = new Set(value);
  const extra = value.filter((id) => !posts.some((p) => p.externalId === id));

  function toggle(id: string) {
    if (disabled) return;
    if (selected.has(id)) onChange(value.filter((v) => v !== id));
    else if (value.length < max) onChange([...value, id]);
  }

  function addManual() {
    const id = manual.trim();
    if (!id || selected.has(id) || value.length >= max) return;
    onChange([...value, id]);
    setManual("");
  }

  return (
    <div className="flex flex-col gap-3">
      {comments.isPending ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} shape="block" className="h-16 rounded-xl" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-3 text-13 text-fg-tertiary">{comments.error ? t("loadFailed") : t("noRecent")}</p>
      ) : (
        <div className="grid max-h-80 gap-2 overflow-y-auto pe-1 sm:grid-cols-2">
          {posts.map((p) => {
            const on = selected.has(p.externalId);
            return (
              <button
                key={p.externalId}
                type="button"
                disabled={disabled}
                aria-pressed={on}
                onClick={() => toggle(p.externalId)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-2.5 text-start transition-colors focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-60",
                  on ? "border-brand bg-brand-subtle/60" : "border-line hover:bg-hover",
                )}
              >
                <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                  {p.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Meta CDN thumbnail
                    <img src={p.thumbnailUrl} alt="" className="size-full object-cover" loading="lazy" />
                  ) : (
                    <ImageOff className="size-4 text-fg-tertiary" />
                  )}
                  <span className="absolute bottom-0.5 end-0.5">
                    <ChannelIcon channel={p.channel === "instagram" ? "instagram" : "facebook"} variant="badge" size={14} />
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="line-clamp-2 text-13 text-fg">{p.preview || t("untitled")}</span>
                  <span className="truncate font-mono text-11 text-fg-tertiary">{p.externalId}</span>
                </span>
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-md border",
                    on ? "border-brand bg-brand text-white" : "border-line-strong",
                  )}
                  aria-hidden
                >
                  {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {extra.length ? (
        <div className="flex flex-wrap gap-1.5">
          {extra.map((id) => (
            <Badge key={id} tone="outline" onRemove={disabled ? undefined : () => toggle(id)} removeLabel={t("remove")}>
              <span className="font-mono">{id}</span>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2">
        <Input
          value={manual}
          disabled={disabled || value.length >= max}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addManual();
            }
          }}
          leadingIcon={<Hash />}
          placeholder={t("manualPlaceholder")}
          containerClassName="flex-1"
          className="font-mono"
          aria-label={t("manualPlaceholder")}
        />
        <Button type="button" variant="secondary" leftIcon={<Plus />} onClick={addManual} disabled={disabled || !manual.trim()}>
          {t("add")}
        </Button>
      </div>
      <p className="text-xs text-fg-tertiary">{t("selected", { n: fmt.number(value.length), max: fmt.number(max) })}</p>
    </div>
  );
}
