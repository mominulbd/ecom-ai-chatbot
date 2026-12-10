"use client";

import type { MessagingChannel, Playbook, QuickReply, WelcomePlaybookConfig } from "@ecom/contracts";
import { Braces, GripVertical, MessageSquareText, MousePointerClick, Plus, Sparkles, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useSetApiData } from "@/lib/query";
import { cn } from "@/lib/utils";
import { CHANNEL_BUBBLE, PhoneFrame } from "../shared/phone-frame";
import { SaveBar, useUnsavedChangesGuard } from "../shared/save-bar";
import { renderTemplate } from "./template";

const CHANNELS: MessagingChannel[] = ["messenger", "instagram", "whatsapp"];
const MAX_QR = 13;
const WHATSAPP_MAX_BUTTONS = 3;

type WelcomePlaybook = Extract<Playbook, { key: "welcome" }>;

function makePayload(title: string, i: number): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase()
    .slice(0, 24);
  return `WELCOME_${slug || `OPTION_${i + 1}`}`;
}

export function WelcomeEditor({ playbook, businessName, canEdit }: { playbook: WelcomePlaybook; businessName: string; canEdit: boolean }) {
  const t = useTranslations("ai.playbooks.welcome");
  const tp = useTranslations("ai.playbooks");
  const tc = useTranslations("ai.common");
  const fmt = useFormat();
  const toastError = useToastError();
  const setData = useSetApiData();
  const messageRef = React.useRef<HTMLTextAreaElement>(null);

  const [draft, setDraft] = React.useState<WelcomePlaybookConfig>(playbook.config);
  const baseJson = JSON.stringify(playbook.config);
  const lastBase = React.useRef(baseJson);
  React.useEffect(() => {
    // Adopt server changes unless the user is mid-edit.
    setDraft((d) => (JSON.stringify(d) === lastBase.current ? playbook.config : d));
    lastBase.current = baseJson;
  }, [baseJson, playbook.config]);

  const dirty = JSON.stringify(draft) !== baseJson;
  useUnsavedChangesGuard(dirty);
  const [previewChannel, setPreviewChannel] = React.useState<MessagingChannel>("messenger");

  const save = useApiMutation("updatePlaybook", {
    onSuccess: (pb) => {
      setData("listPlaybooks", undefined, (old) => (old ? { items: old.items.map((i) => (i.key === pb.key ? pb : i)) } : old));
      if (pb.key === "welcome") setDraft(pb.config);
      toast.success(tp("saved"));
    },
    onError: (e) => toastError(tp("saveFailed"), e),
  });

  const set = <K extends keyof WelcomePlaybookConfig>(k: K, v: WelcomePlaybookConfig[K]) => setDraft((d) => ({ ...d, [k]: v }));

  function insertVar(token: string) {
    const el = messageRef.current;
    const start = el?.selectionStart ?? draft.message.length;
    const end = el?.selectionEnd ?? draft.message.length;
    const next = `${draft.message.slice(0, start)}${token}${draft.message.slice(end)}`.slice(0, 1000);
    set("message", next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + token.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  function updateQr(i: number, title: string) {
    const next = draft.quickReplies.map((q, idx) => (idx === i ? { ...q, title } : q));
    set("quickReplies", next);
  }
  function addQr() {
    if (draft.quickReplies.length >= MAX_QR) return;
    set("quickReplies", [...draft.quickReplies, { title: "", payload: "" }]);
  }
  function removeQr(i: number) {
    set(
      "quickReplies",
      draft.quickReplies.filter((_, idx) => idx !== i),
    );
  }

  const messageError = !draft.message.trim() ? t("messageRequired") : null;
  const qrError = draft.quickReplies.some((q) => !q.title.trim()) ? t("qrEmpty") : null;
  const channelError = draft.channels.length === 0 ? t("channelRequired") : null;
  const invalid = messageError ?? qrError ?? channelError;

  function submit() {
    if (invalid) return;
    const used = new Set<string>();
    const quickReplies: QuickReply[] = draft.quickReplies.map((q, i) => {
      let payload = q.payload.trim() || makePayload(q.title, i);
      while (used.has(payload)) payload = `${payload}_${i + 1}`;
      used.add(payload);
      return { title: q.title.trim(), payload };
    });
    save.mutate({ params: { key: "welcome" }, body: { config: { ...draft, message: draft.message.trim(), quickReplies } } });
  }

  const visibleChannel = draft.channels.includes(previewChannel) ? previewChannel : (draft.channels[0] ?? "messenger");
  const palette = CHANNEL_BUBBLE[visibleChannel];
  const previewQrs = visibleChannel === "whatsapp" ? draft.quickReplies.slice(0, WHATSAPP_MAX_BUTTONS) : draft.quickReplies;
  const rendered = renderTemplate(draft.message, { name: t("sampleName"), business: businessName });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader icon={<MessageSquareText />} title={t("messageTitle")} description={t("messageDescription")} />
          <CardContent className="flex flex-col gap-3">
            <Field label={t("messageLabel")} required error={messageError}>
              <Textarea
                ref={messageRef}
                rows={5}
                maxLength={1000}
                showCount
                disabled={!canEdit}
                value={draft.message}
                onChange={(e) => set("message", e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-fg-tertiary">
                <Braces className="size-3.5" />
                {t("insert")}
              </span>
              {(["name", "business"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => insertVar(`{{${v}}}`)}
                  className="rounded-md border border-line bg-subtle px-2 py-1 font-mono text-xs text-fg-secondary transition-colors hover:border-brand/40 hover:text-brand-text focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50"
                >
                  {`{{${v}}}`} <span className="font-sans text-fg-tertiary">· {t(`vars.${v}`)}</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            icon={<MousePointerClick />}
            title={t("qrTitle")}
            description={t("qrDescription")}
            actions={
              <span className="text-xs text-fg-tertiary tabular">
                {fmt.number(draft.quickReplies.length)}/{fmt.number(MAX_QR)}
              </span>
            }
          />
          <CardContent className="flex flex-col gap-2.5">
            {draft.quickReplies.map((q, i) => (
              <div key={i} className="flex items-center gap-2">
                <GripVertical className="size-4 shrink-0 text-fg-disabled" aria-hidden />
                <Input
                  value={q.title}
                  maxLength={20}
                  disabled={!canEdit}
                  invalid={!q.title.trim()}
                  placeholder={t("qrPlaceholder")}
                  onChange={(e) => updateQr(i, e.target.value)}
                  containerClassName="flex-1"
                  trailing={<span className="text-11 text-fg-tertiary tabular">{fmt.number(20 - q.title.length)}</span>}
                  aria-label={t("qrLabel", { n: fmt.number(i + 1) })}
                />
                {canEdit ? <IconButton size="sm" variant="danger" label={tc("remove")} icon={<Trash2 />} onClick={() => removeQr(i)} /> : null}
              </div>
            ))}
            {canEdit && draft.quickReplies.length < MAX_QR ? (
              <Button type="button" variant="secondary" size="sm" leftIcon={<Plus />} onClick={addQr} className="w-fit">
                {t("qrAdd")}
              </Button>
            ) : null}
            {qrError ? <p className="text-xs text-danger-text">{qrError}</p> : null}
            {draft.channels.includes("whatsapp") && draft.quickReplies.length > WHATSAPP_MAX_BUTTONS ? (
              <Alert tone="info">{t("whatsappLimit", { n: fmt.number(WHATSAPP_MAX_BUTTONS) })}</Alert>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader icon={<Sparkles />} title={t("behaviourTitle")} description={t("behaviourDescription")} />
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("channels")}</span>
              <div className="flex flex-wrap gap-4">
                {CHANNELS.map((c) => (
                  <Checkbox
                    key={c}
                    disabled={!canEdit}
                    checked={draft.channels.includes(c)}
                    onCheckedChange={(v) => set("channels", v === true ? [...new Set([...draft.channels, c])] : draft.channels.filter((x) => x !== c))}
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        <ChannelIcon channel={c} size={16} />
                        {tc(`channels.${c}`)}
                      </span>
                    }
                  />
                ))}
              </div>
              {channelError ? <p className="text-xs text-danger-text">{channelError}</p> : null}
            </div>
            <div className="rounded-xl border border-line px-4 py-3">
              <Switch
                tone="ai"
                disabled={!canEdit}
                checked={draft.aiContinues}
                onCheckedChange={(v) => set("aiContinues", v)}
                label={t("aiContinues")}
                description={t("aiContinuesHint")}
              />
            </div>
            <p className="text-13 text-fg-tertiary">{t("onceNote")}</p>
          </CardContent>
        </Card>
      </div>

      <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{tp("preview")}</h3>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-0.5">
            {CHANNELS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={visibleChannel === c}
                aria-label={tc(`channels.${c}`)}
                onClick={() => setPreviewChannel(c)}
                className={cn(
                  "flex size-7 items-center justify-center rounded-md transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                  visibleChannel === c ? "bg-muted" : "opacity-60 hover:opacity-100",
                  !draft.channels.includes(c) && "opacity-30",
                )}
              >
                <ChannelIcon channel={c} size={15} />
              </button>
            ))}
          </div>
        </div>
        <PhoneFrame channel={visibleChannel} title={businessName} subtitle={tp("activeNow")} height="560px">
          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-4">
            <div className="flex justify-end">
              <div className={cn("max-w-[80%] rounded-2xl rounded-ee-md px-3.5 py-2 text-sm", palette.outgoing)}>{t("sampleCustomer")}</div>
            </div>
            <div className="flex flex-col items-start gap-1.5">
              <div className={cn("max-w-[88%] whitespace-pre-line rounded-2xl rounded-es-md px-3.5 py-2 text-sm leading-relaxed", palette.incoming)}>
                {rendered || <span className="text-fg-tertiary">{t("messageRequired")}</span>}
              </div>
              {previewQrs.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {previewQrs.map((q, i) => (
                    <span key={i} className="rounded-full border border-brand/40 bg-surface px-3 py-1 text-13 font-medium text-brand-text">
                      {q.title || "…"}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            {draft.aiContinues ? (
              <div className="mt-1 flex items-center gap-1.5 self-start rounded-full bg-ai-subtle px-2.5 py-1 text-11 text-ai-text">
                <Sparkles className="size-3" />
                {t("aiContinuesPreview")}
              </div>
            ) : null}
          </div>
        </PhoneFrame>
      </aside>

      <div className="lg:col-span-2">
        <SaveBar
          dirty={dirty}
          saving={save.isPending}
          invalidMessage={invalid}
          readOnly={!canEdit}
          onSave={submit}
          onDiscard={() => setDraft(playbook.config)}
        />
      </div>
    </div>
  );
}
