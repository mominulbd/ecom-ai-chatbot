"use client";

import { CommentPrivateReplyBody, CommentReplyBody, type Comment, type CommentIntent, type CommentPage } from "@ecom/contracts";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { AlertTriangle, Bot, CornerDownRight, Eye, EyeOff, Lock, MessageCircle, Send, Sparkles, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Tooltip } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import type { Formatter } from "@/hooks/use-format";
import { useApiMutation } from "@/lib/query";
import { cn } from "@/lib/utils";
import { PRIVATE_REPLY_WINDOW_MS } from "../inbox-utils";

const INTENT_TONE: Record<CommentIntent, BadgeTone> = {
  price_query: "brand",
  order_intent: "success",
  product_question: "info",
  complaint: "danger",
  praise: "neutral",
  spam: "warning",
  other: "neutral",
};

/** Replace a comment in every cached comments list (all filters / posts). */
export function usePatchComment() {
  const qc = useQueryClient();
  return React.useCallback(
    (updated: Comment) => {
      qc.setQueriesData<InfiniteData<CommentPage, string | null>>({ queryKey: ["listComments"] }, (old) => {
        if (!old || !Array.isArray((old as { pages?: unknown }).pages)) return old;
        return { ...old, pages: old.pages.map((p) => ({ ...p, items: p.items.map((c) => (c.id === updated.id ? updated : c)) })) };
      });
    },
    [qc],
  );
}

type Composer = null | "public" | "private";

export function CommentCard({ comment: c, fmt, replies, nested }: { comment: Comment; fmt: Formatter; replies?: Comment[]; nested?: boolean }) {
  const t = useTranslations("comments.card");
  const tIntent = useTranslations("comments.intent");
  const toastError = useToastError();
  const patch = usePatchComment();
  const [composer, setComposer] = React.useState<Composer>(null);
  const [publicText, setPublicText] = React.useState("");
  const [privateText, setPrivateText] = React.useState("");

  const reply = useApiMutation("replyComment", { onSuccess: patch });
  const privateReply = useApiMutation("privateReplyComment", { onSuccess: patch });
  const hide = useApiMutation("hideComment", { onSuccess: patch });
  const suggest = useApiMutation("suggestCommentReply");

  const ageMs = Date.now() - new Date(c.commentedAt).getTime();
  const privateExpired = ageMs > PRIVATE_REPLY_WINDOW_MS;
  const canPrivate = !c.privateReply && !privateExpired && !nested;
  const privateBlockedReason = c.privateReply ? t("privateAlreadySent") : privateExpired ? t("privateExpired") : null;

  async function runSuggest() {
    try {
      const s = await suggest.mutateAsync({ params: { commentId: c.id } });
      if (!c.publicReply) setPublicText(s.publicReply);
      if (s.privateReply && canPrivate) setPrivateText(s.privateReply);
      if (!composer) setComposer(c.publicReply ? "private" : "public");
    } catch (error) {
      toastError(t("suggestFailed"), error);
    }
  }

  async function sendPublic() {
    const parsed = CommentReplyBody.safeParse({ text: publicText });
    if (!parsed.success) return;
    try {
      await reply.mutateAsync({ params: { commentId: c.id }, body: parsed.data });
      setPublicText("");
      setComposer(null);
      toast.success(t("publicSent"));
    } catch (error) {
      toastError(t("publicFailed"), error);
    }
  }

  async function sendPrivate() {
    const parsed = CommentPrivateReplyBody.safeParse({ text: privateText });
    if (!parsed.success) return;
    try {
      await privateReply.mutateAsync({ params: { commentId: c.id }, body: parsed.data });
      setPrivateText("");
      setComposer(null);
      toast.success(t("privateSent"));
    } catch (error) {
      toastError(t("privateFailed"), error);
    }
  }

  async function toggleHidden() {
    try {
      await hide.mutateAsync({ params: { commentId: c.id }, body: { hidden: !c.isHidden } });
      toast.success(c.isHidden ? t("unhidden") : t("hidden"));
    } catch (error) {
      toastError(t("hideFailed"), error);
    }
  }

  return (
    <div className={cn("flex gap-3", nested && "ms-11")}>
      <Avatar name={c.author.name} size={nested ? "sm" : "md"} />
      <div className="min-w-0 flex-1">
        <div className={cn("rounded-2xl rounded-ss-md border px-3.5 py-2.5", c.isHidden ? "border-dashed border-line bg-muted/60" : "border-line bg-surface")}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {c.author.contactId ? (
              <Link href={`/customers?contact=${c.author.contactId}`} className="text-13 font-semibold text-fg hover:underline">
                {c.author.name}
              </Link>
            ) : (
              <span className="text-13 font-semibold text-fg">{c.author.name}</span>
            )}
            <span className="text-11 text-fg-tertiary tabular">{fmt.relative(c.commentedAt)}</span>
            {c.intent ? (
              <Badge size="sm" tone={INTENT_TONE[c.intent]}>
                {tIntent(c.intent)}
              </Badge>
            ) : null}
            {c.isHidden ? (
              <Badge size="sm" tone="neutral" icon={<EyeOff />}>
                {t("hiddenBadge")}
              </Badge>
            ) : null}
          </div>
          <p className={cn("mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed", c.isHidden ? "text-fg-tertiary" : "text-fg")}>{c.text}</p>
        </div>

        {/* Status strip: public + private reply */}
        <div className="mt-2 flex flex-col gap-1.5">
          {c.publicReply ? (
            <div className="flex gap-2">
              <CornerDownRight className="mt-1.5 size-4 shrink-0 text-fg-tertiary" />
              <div className={cn("min-w-0 flex-1 rounded-xl px-3 py-2", c.publicReply.by === "ai" ? "bg-ai-subtle/70" : "bg-brand-subtle/50")}>
                <p className={cn("flex items-center gap-1.5 text-11 font-medium", c.publicReply.by === "ai" ? "text-ai-text" : "text-brand-text")}>
                  {c.publicReply.by === "ai" ? <Sparkles className="size-3" /> : <UserRound className="size-3" />}
                  {c.publicReply.by === "ai" ? t("publicByAi") : t("publicByAgent")}
                  <span className="font-normal text-fg-tertiary tabular">· {fmt.relative(c.publicReply.at)}</span>
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-13 text-fg">{c.publicReply.text}</p>
              </div>
            </div>
          ) : null}
          {c.privateReply ? (
            <div className="flex gap-2">
              <Lock className="mt-1.5 size-4 shrink-0 text-fg-tertiary" />
              <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2">
                <p className="flex flex-wrap items-center gap-1.5 text-11 font-medium text-fg-secondary">
                  {c.privateReply.by === "ai" ? <Bot className="size-3 text-ai-text" /> : <UserRound className="size-3" />}
                  {c.privateReply.by === "ai" ? t("privateByAi") : t("privateByAgent")}
                  <span className="font-normal text-fg-tertiary tabular">· {fmt.relative(c.privateReply.at)}</span>
                  {c.privateReply.conversationId ? (
                    <Link href={`/inbox?c=${c.privateReply.conversationId}`} className="ms-auto inline-flex items-center gap-1 text-fg-link hover:underline">
                      <MessageCircle className="size-3" />
                      {t("openConversation")}
                    </Link>
                  ) : null}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-13 text-fg">{c.privateReply.text}</p>
              </div>
            </div>
          ) : null}
          {c.error ? (
            <div className="flex items-start gap-2 rounded-lg bg-danger-subtle px-3 py-2 text-xs text-danger-text">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 flex-1">{t("error", { reason: c.error })}</span>
            </div>
          ) : null}
        </div>

        {/* Actions */}
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Button size="xs" variant="ghost" leftIcon={<CornerDownRight />} onClick={() => setComposer(composer === "public" ? null : "public")}>
            {c.publicReply ? t("replyAgain") : t("reply")}
          </Button>
          {!nested ? (
            <Tooltip content={privateBlockedReason ?? t("privateHint")}>
              <span>
                <Button size="xs" variant="ghost" leftIcon={<Lock />} disabled={!canPrivate} onClick={() => setComposer(composer === "private" ? null : "private")}>
                  {t("privateReply")}
                </Button>
              </span>
            </Tooltip>
          ) : null}
          <Button size="xs" variant="ghost" leftIcon={c.isHidden ? <Eye /> : <EyeOff />} loading={hide.isPending} onClick={() => void toggleHidden()}>
            {c.isHidden ? t("unhide") : t("hide")}
          </Button>
          <Button size="xs" variant="ai-subtle" leftIcon={<Sparkles />} loading={suggest.isPending} onClick={() => void runSuggest()}>
            {t("aiSuggest")}
          </Button>
          <span className="ms-auto hidden items-center gap-1 text-11 text-fg-tertiary sm:inline-flex">
            <ChannelIcon channel={c.channel === "fb_comments" ? "facebook" : "instagram"} size={12} />
            {c.channelName}
          </span>
        </div>

        {composer ? (
          <InlineComposer
            kind={composer}
            value={composer === "public" ? publicText : privateText}
            onChange={composer === "public" ? setPublicText : setPrivateText}
            onCancel={() => setComposer(null)}
            onSubmit={() => void (composer === "public" ? sendPublic() : sendPrivate())}
            pending={composer === "public" ? reply.isPending : privateReply.isPending}
            authorName={c.author.name}
          />
        ) : null}

        {replies && replies.length > 0 ? (
          <div className="mt-3 flex flex-col gap-3">
            {replies.map((r) => (
              <CommentCard key={r.id} comment={r} fmt={fmt} nested />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function InlineComposer({
  kind,
  value,
  onChange,
  onCancel,
  onSubmit,
  pending,
  authorName,
}: {
  kind: "public" | "private";
  value: string;
  onChange: (v: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
  pending: boolean;
  authorName: string;
}) {
  const t = useTranslations("comments.composer");
  return (
    <div className={cn("mt-2 rounded-xl border bg-surface shadow-xs focus-within:shadow-focus", kind === "private" ? "border-brand/30" : "border-line")}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-11 font-medium text-fg-secondary">
        {kind === "public" ? <CornerDownRight className="size-3" /> : <Lock className="size-3" />}
        {kind === "public" ? t("publicTitle", { name: authorName }) : t("privateTitle", { name: authorName })}
        <button type="button" onClick={onCancel} aria-label={t("cancel")} className="ms-auto rounded p-0.5 text-fg-tertiary hover:bg-hover hover:text-fg">
          <X className="size-3.5" />
        </button>
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        maxLength={2000}
        autoFocus
        placeholder={kind === "public" ? t("publicPlaceholder") : t("privatePlaceholder", { name: authorName })}
        className="block w-full resize-none bg-transparent px-3 py-2 text-sm text-fg placeholder:text-fg-tertiary focus:outline-none"
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <p className="text-11 text-fg-tertiary">{kind === "private" ? t("privateRule") : t("publicRule")}</p>
        <Button size="xs" onClick={onSubmit} disabled={!value.trim()} loading={pending} rightIcon={<Send className="rtl:rotate-180" />}>
          {kind === "public" ? t("sendPublic") : t("sendPrivate")}
        </Button>
      </div>
    </div>
  );
}
