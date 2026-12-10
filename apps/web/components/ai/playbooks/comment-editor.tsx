"use client";

import type { CommentReplyDmPlaybookConfig, Playbook } from "@ecom/contracts";
import {
  EyeOff,
  Filter,
  Globe2,
  Inbox,
  LayoutList,
  MessageCircle,
  MessagesSquare,
  Plus,
  Send,
  Shuffle,
  Sparkles,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useSetApiData } from "@/lib/query";
import { cn } from "@/lib/utils";
import { OptionCards } from "../shared/option-cards";
import { CHANNEL_BUBBLE } from "../shared/phone-frame";
import { SaveBar, useUnsavedChangesGuard } from "../shared/save-bar";
import { TagInput } from "../shared/tag-input";
import { PostPicker } from "./post-picker";

type CommentPlaybook = Extract<Playbook, { key: "comment_reply_dm" }>;
type CommentChannel = CommentReplyDmPlaybookConfig["channels"][number];

const MAX_REPLIES = 10;
const COMMENT_CHANNELS: CommentChannel[] = ["fb_comments", "instagram"];

interface Draft extends Omit<CommentReplyDmPlaybookConfig, "privateMessage" | "postScope"> {
  sendDm: boolean;
  privateMessage: string;
  scope: "all" | "posts";
  postIds: string[];
}

function toDraft(c: CommentReplyDmPlaybookConfig): Draft {
  return {
    triggerKeywords: c.triggerKeywords,
    publicReplies: c.publicReplies,
    aiPublicReply: c.aiPublicReply,
    aiPrivateReply: c.aiPrivateReply,
    hideComment: c.hideComment,
    channels: c.channels,
    sendDm: c.privateMessage !== null,
    privateMessage: c.privateMessage ?? "",
    scope: c.postScope.type,
    postIds: c.postScope.type === "posts" ? c.postScope.postIds : [],
  };
}

function fromDraft(d: Draft): CommentReplyDmPlaybookConfig {
  return {
    triggerKeywords: d.triggerKeywords,
    postScope: d.scope === "all" ? { type: "all" } : { type: "posts", postIds: d.postIds },
    publicReplies: d.publicReplies.map((r) => r.trim()).filter(Boolean),
    aiPublicReply: d.aiPublicReply,
    privateMessage: d.sendDm ? d.privateMessage.trim() : null,
    aiPrivateReply: d.sendDm ? d.aiPrivateReply : false,
    hideComment: d.hideComment,
    channels: d.channels,
  };
}

export function CommentEditor({ playbook, businessName, canEdit }: { playbook: CommentPlaybook; businessName: string; canEdit: boolean }) {
  const t = useTranslations("ai.playbooks.comment");
  const tp = useTranslations("ai.playbooks");
  const tc = useTranslations("ai.common");
  const fmt = useFormat();
  const toastError = useToastError();
  const setData = useSetApiData();

  const baseJson = JSON.stringify(toDraft(playbook.config));
  const [draft, setDraft] = React.useState<Draft>(() => toDraft(playbook.config));
  const lastBase = React.useRef(baseJson);
  React.useEffect(() => {
    setDraft((d) => (JSON.stringify(d) === lastBase.current ? toDraft(playbook.config) : d));
    lastBase.current = baseJson;
  }, [baseJson, playbook.config]);

  const dirty = JSON.stringify(draft) !== baseJson;
  useUnsavedChangesGuard(dirty);
  const [variant, setVariant] = React.useState(0);

  const save = useApiMutation("updatePlaybook", {
    onSuccess: (pb) => {
      setData("listPlaybooks", undefined, (old) => (old ? { items: old.items.map((i) => (i.key === pb.key ? pb : i)) } : old));
      if (pb.key === "comment_reply_dm") setDraft(toDraft(pb.config));
      toast.success(tp("saved"));
    },
    onError: (e) => toastError(tp("saveFailed"), e),
  });

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const nonEmptyReplies = draft.publicReplies.filter((r) => r.trim());
  const repliesError = nonEmptyReplies.length === 0 ? t("replies.required") : null;
  const postsError = draft.scope === "posts" && draft.postIds.length === 0 ? t("posts.required") : null;
  const dmError = draft.sendDm && !draft.privateMessage.trim() ? t("dm.required") : null;
  const channelError = draft.channels.length === 0 ? t("channelRequired") : null;
  const invalid = repliesError ?? postsError ?? dmError ?? channelError;

  const previewReply = nonEmptyReplies.length ? nonEmptyReplies[variant % nonEmptyReplies.length] : null;
  const keywordSample = draft.triggerKeywords[0] ?? t("preview.sampleComment");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Alert tone="info" title={t("policyTitle")}>
          {t("policy")}
        </Alert>

        {/* Trigger */}
        <Card>
          <CardHeader icon={<Filter />} title={t("trigger.title")} description={t("trigger.description")} />
          <CardContent className="flex flex-col gap-5">
            <Field label={t("trigger.keywords")} hint={draft.triggerKeywords.length ? t("trigger.keywordsHint") : t("trigger.anyComment")}>
              {(props) => (
                <TagInput
                  {...props}
                  value={draft.triggerKeywords}
                  onChange={(v) => set("triggerKeywords", v)}
                  max={30}
                  maxLength={60}
                  disabled={!canEdit}
                  placeholder={t("trigger.keywordsPlaceholder")}
                />
              )}
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("trigger.channels")}</span>
              <div className="flex flex-wrap gap-4">
                {COMMENT_CHANNELS.map((c) => (
                  <Checkbox
                    key={c}
                    disabled={!canEdit}
                    checked={draft.channels.includes(c)}
                    onCheckedChange={(v) => set("channels", v === true ? [...new Set([...draft.channels, c])] : draft.channels.filter((x) => x !== c))}
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        <ChannelIcon channel={c === "fb_comments" ? "facebook" : "instagram"} size={16} />
                        {t(`trigger.channel.${c}`)}
                      </span>
                    }
                  />
                ))}
              </div>
              {channelError ? <p className="text-xs text-danger-text">{channelError}</p> : null}
            </div>
            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium">{t("posts.title")}</span>
              <OptionCards
                label={t("posts.title")}
                value={draft.scope}
                onChange={(v) => set("scope", v)}
                disabled={!canEdit}
                options={[
                  { value: "all", title: t("posts.all"), description: t("posts.allHint"), icon: <Globe2 /> },
                  { value: "posts", title: t("posts.specific"), description: t("posts.specificHint"), icon: <LayoutList /> },
                ]}
              />
              {draft.scope === "posts" ? (
                <div className="flex flex-col gap-2 rounded-xl border border-line bg-subtle/60 p-3">
                  <PostPicker value={draft.postIds} onChange={(ids) => set("postIds", ids)} disabled={!canEdit} />
                  {postsError ? <p className="text-xs text-danger-text">{postsError}</p> : null}
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Public replies */}
        <Card>
          <CardHeader
            icon={<MessagesSquare />}
            title={t("replies.title")}
            description={t("replies.description")}
            actions={
              <span className="text-xs text-fg-tertiary tabular">
                {fmt.number(draft.publicReplies.length)}/{fmt.number(MAX_REPLIES)}
              </span>
            }
          />
          <CardContent className="flex flex-col gap-3">
            {draft.publicReplies.map((r, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-11 font-semibold tabular text-fg-secondary">
                  {fmt.number(i + 1)}
                </span>
                <Textarea
                  rows={2}
                  autoResize
                  maxRows={4}
                  maxLength={300}
                  disabled={!canEdit}
                  value={r}
                  placeholder={t("replies.placeholder")}
                  onChange={(e) => set("publicReplies", draft.publicReplies.map((x, idx) => (idx === i ? e.target.value : x)))}
                  aria-label={t("replies.label", { n: fmt.number(i + 1) })}
                  className="flex-1"
                />
                {canEdit && draft.publicReplies.length > 1 ? (
                  <IconButton
                    size="sm"
                    variant="danger"
                    className="mt-1"
                    label={tc("remove")}
                    icon={<Trash2 />}
                    onClick={() => set("publicReplies", draft.publicReplies.filter((_, idx) => idx !== i))}
                  />
                ) : null}
              </div>
            ))}
            {canEdit && draft.publicReplies.length < MAX_REPLIES ? (
              <Button type="button" variant="secondary" size="sm" leftIcon={<Plus />} className="w-fit" onClick={() => set("publicReplies", [...draft.publicReplies, ""])}>
                {t("replies.add")}
              </Button>
            ) : null}
            {repliesError ? <p className="text-xs text-danger-text">{repliesError}</p> : null}
            {nonEmptyReplies.length === 1 ? <p className="text-xs text-warning-text">{t("replies.addMoreTip")}</p> : null}
            <div className="rounded-xl border border-line px-4 py-3">
              <Switch
                tone="ai"
                disabled={!canEdit}
                checked={draft.aiPublicReply}
                onCheckedChange={(v) => set("aiPublicReply", v)}
                label={t("replies.ai")}
                description={t("replies.aiHint")}
              />
            </div>
          </CardContent>
        </Card>

        {/* Private DM */}
        <Card>
          <CardHeader
            icon={<Inbox />}
            title={t("dm.title")}
            description={t("dm.description")}
            actions={<Switch checked={draft.sendDm} disabled={!canEdit} onCheckedChange={(v) => set("sendDm", v)} aria-label={t("dm.title")} />}
          />
          {draft.sendDm ? (
            <CardContent className="flex flex-col gap-4">
              <Field label={t("dm.message")} error={dmError} hint={draft.aiPrivateReply ? t("dm.messageHintAi") : t("dm.messageHint")}>
                <Textarea
                  rows={4}
                  maxLength={1000}
                  showCount
                  disabled={!canEdit}
                  value={draft.privateMessage}
                  placeholder={t("dm.placeholder")}
                  onChange={(e) => set("privateMessage", e.target.value)}
                />
              </Field>
              <div className="rounded-xl border border-line px-4 py-3">
                <Switch
                  tone="ai"
                  disabled={!canEdit}
                  checked={draft.aiPrivateReply}
                  onCheckedChange={(v) => set("aiPrivateReply", v)}
                  label={t("dm.ai")}
                  description={t("dm.aiHint")}
                />
              </div>
            </CardContent>
          ) : (
            <CardContent>
              <p className="text-13 text-fg-tertiary">{t("dm.off")}</p>
            </CardContent>
          )}
        </Card>

        {/* Moderation */}
        <Card>
          <CardContent className="pt-5">
            <Switch
              disabled={!canEdit}
              checked={draft.hideComment}
              onCheckedChange={(v) => set("hideComment", v)}
              label={
                <span className="inline-flex items-center gap-1.5">
                  <EyeOff className="size-4 text-fg-tertiary" />
                  {t("hide.title")}
                </span>
              }
              description={t("hide.description")}
            />
          </CardContent>
        </Card>
      </div>

      {/* Preview */}
      <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{tp("preview")}</h3>
          {nonEmptyReplies.length > 1 && !draft.aiPublicReply ? (
            <Button variant="ghost" size="xs" leftIcon={<Shuffle />} onClick={() => setVariant((v) => v + 1)}>
              {t("preview.shuffle")}
            </Button>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <div className="flex items-center gap-2.5 px-4 pt-4">
            <Avatar name={businessName} size="sm" />
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-semibold">{businessName}</span>
              <span className="text-11 text-fg-tertiary">{t("preview.postMeta")}</span>
            </div>
          </div>
          <p className="px-4 py-3 text-sm">{t("preview.postText")}</p>
          <div className="mx-4 flex aspect-[16/9] items-center justify-center rounded-lg bg-[linear-gradient(135deg,var(--brand-primary-subtle),var(--brand-accent-subtle))]">
            <span className="text-xs font-medium text-fg-tertiary">{t("preview.postImage")}</span>
          </div>
          <div className="flex items-center gap-4 border-b border-line px-4 py-2.5 text-xs text-fg-tertiary">
            <span className="flex items-center gap-1">
              <ThumbsUp className="size-3.5" />
              {fmt.number(128)}
            </span>
            <span className="flex items-center gap-1">
              <MessageCircle className="size-3.5" />
              {fmt.number(24)}
            </span>
          </div>
          <div className="flex flex-col gap-3 px-4 py-3">
            <div className={cn("flex items-start gap-2", draft.hideComment && "opacity-50")}>
              <Avatar name={t("preview.commenter")} size="xs" />
              <div className="flex flex-col gap-0.5">
                <div className="rounded-2xl bg-muted px-3 py-1.5">
                  <span className="block text-xs font-semibold">{t("preview.commenter")}</span>
                  <span className="text-13">{keywordSample}</span>
                </div>
                {draft.hideComment ? (
                  <span className="flex items-center gap-1 ps-2 text-[10px] text-fg-tertiary">
                    <EyeOff className="size-3" />
                    {t("preview.hidden")}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex items-start gap-2 ps-8">
              <Avatar name={businessName} size="xs" />
              <div className="rounded-2xl bg-muted px-3 py-1.5">
                <span className="flex items-center gap-1 text-xs font-semibold">
                  {businessName}
                  {draft.aiPublicReply ? (
                    <Badge size="sm" tone="ai" icon={<Sparkles />}>
                      AI
                    </Badge>
                  ) : null}
                </span>
                <span className="text-13">{draft.aiPublicReply ? t("preview.aiPublic") : (previewReply ?? "…")}</span>
              </div>
            </div>
          </div>
        </div>

        {draft.sendDm ? (
          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
              <Send className="size-3.5 text-fg-tertiary" />
              <span className="text-xs font-medium text-fg-secondary">{t("preview.dmHeader")}</span>
            </div>
            <div className="flex flex-col items-start gap-2 px-4 py-3">
              <div className={cn("max-w-[90%] whitespace-pre-line rounded-2xl rounded-es-md px-3.5 py-2 text-sm leading-relaxed", CHANNEL_BUBBLE.messenger.incoming)}>
                {draft.privateMessage.trim() || "…"}
              </div>
              {draft.aiPrivateReply ? (
                <span className="flex items-center gap-1 rounded-full bg-ai-subtle px-2.5 py-1 text-11 text-ai-text">
                  <Sparkles className="size-3" />
                  {t("preview.aiTakesOver")}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </aside>

      <div className="lg:col-span-2">
        <SaveBar
          dirty={dirty}
          saving={save.isPending}
          invalidMessage={invalid}
          readOnly={!canEdit}
          onSave={() => {
            if (invalid) return;
            save.mutate({ params: { key: "comment_reply_dm" }, body: { config: fromDraft(draft) } });
          }}
          onDiscard={() => setDraft(toDraft(playbook.config))}
        />
      </div>
    </div>
  );
}
