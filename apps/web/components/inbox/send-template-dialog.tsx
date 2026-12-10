"use client";

import {
  SendTemplateMessageBody,
  checkTemplateParameters,
  renderTemplateText,
  type ConversationDetail,
  type Message,
  type TemplateSendParameters,
  type WhatsAppTemplate,
} from "@ecom/contracts";
import { CheckCircle2, FileText, MessageSquareText, Plus, Send, Upload, UserRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { TemplatePreview, TemplateText } from "@/components/whatsapp-templates/template-preview";
import { HEADER_ACCEPT, uploadMessageMedia } from "@/components/whatsapp-templates/upload";
import { useErrorMessage } from "@/hooks/use-api-error";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { newClientId } from "./inbox-utils";

export interface SendTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversation: ConversationDetail;
  currentUser: { id: string; name: string; image: string | null };
  onOptimistic: (message: Message) => void;
  onSent: (message: Message) => void;
  onRejected: (clientMessageId: string) => void;
}

interface Values {
  header: string[];
  body: string[];
  buttons: Record<number, string>;
}

const emptyValues = (tpl: WhatsAppTemplate | null): Values => ({
  header: Array.from({ length: tpl?.variables.header ?? 0 }, () => ""),
  body: Array.from({ length: tpl?.variables.body ?? 0 }, () => ""),
  buttons: {},
});

/** Picker of APPROVED WhatsApp templates + variable form + live preview. Works inside and outside the 24 h window. */
export function SendTemplateDialog({ open, onOpenChange, conversation, currentUser, onOptimistic, onSent, onRejected }: SendTemplateDialogProps) {
  const t = useTranslations("inbox.templates");
  const tv = useTranslations("channels.templates.validation");
  const tc = useTranslations("common.actions");
  const errorMessage = useErrorMessage();
  const { can } = useSession();

  const templates = useApiQuery(
    "listWhatsAppTemplates",
    { query: { channelConnectionId: conversation.channelConnectionId, sendable: "true" } },
    { enabled: open },
  );
  const items = React.useMemo(() => templates.data?.items ?? [], [templates.data]);
  const [q, setQ] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const [values, setValues] = React.useState<Values>(emptyValues(null));
  const [headerMedia, setHeaderMedia] = React.useState<{ id: string; previewUrl: string | null; fileName: string } | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setQ("");
    setShowErrors(false);
  }, [open]);
  React.useEffect(() => {
    if (!selectedId && items[0]) setSelectedId(items[0].id);
  }, [items, selectedId]);
  React.useEffect(() => {
    setValues(emptyValues(selected));
    setHeaderMedia(null);
    setShowErrors(false);
  }, [selected]);

  const send = useApiMutation("sendTemplateMessage");

  const parameters: TemplateSendParameters = {
    header: values.header.map((v) => v.trim()),
    body: values.body.map((v) => v.trim()),
    buttons: (selected?.variables.buttons ?? []).map((b) => ({ index: b.index, value: (values.buttons[b.index] ?? "").trim() })),
  };
  const mediaHeader = selected?.components.header && selected.components.header.format !== "TEXT" ? selected.components.header : null;
  const parsed = selected
    ? SendTemplateMessageBody.safeParse({ clientMessageId: "00000000-0000-4000-8000-000000000000", templateId: selected.id, parameters, headerMediaId: headerMedia?.id ?? null })
    : null;
  const paramErrors = selected ? checkTemplateParameters(selected.components, parameters) : {};
  const missingMedia = Boolean(mediaHeader && !headerMedia && !mediaHeader.exampleMediaId);
  const valid = Boolean(parsed?.success) && Object.keys(paramErrors).length === 0 && !missingMedia;
  const fieldError = (value: string) => (showErrors && !value.trim() ? tv("required") : showErrors && /[\n\t]| {5,}/.test(value) ? tv("param_whitespace") : undefined);

  const needle = q.trim().toLowerCase();
  const visible = items.filter((i) => !needle || i.name.includes(needle) || i.components.body.text.toLowerCase().includes(needle));
  const contactFirstName = conversation.contact.name.split(/\s+/)[0] ?? "";

  async function onPickFile(file: File) {
    setUploading(true);
    try {
      const asset = await uploadMessageMedia(file);
      setHeaderMedia({ id: asset.id, previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null, fileName: file.name });
    } catch (e) {
      toast.error(t("uploadFailed"), e instanceof ApiError ? { description: errorMessage(e) } : undefined);
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (!selected) return;
    setShowErrors(true);
    if (!valid) return;
    const clientMessageId = newClientId();
    const text = renderTemplateText(selected.components, parameters);
    const nowIso = new Date().toISOString();
    onOptimistic({
      id: clientMessageId,
      conversationId: conversation.id,
      direction: "outbound",
      senderType: "agent",
      sender: currentUser,
      content: { type: "template", name: selected.name, language: selected.language, text },
      text,
      deliveryStatus: "pending",
      error: null,
      ai: null,
      clientMessageId,
      sentAt: nowIso,
      createdAt: nowIso,
    });
    onOpenChange(false);
    try {
      const msg = await send.mutateAsync({
        params: { conversationId: conversation.id },
        body: { clientMessageId, templateId: selected.id, parameters, headerMediaId: headerMedia?.id ?? null },
        idempotencyKey: clientMessageId,
      });
      onSent(msg);
      toast.success(t("sent", { name: selected.name }));
    } catch (e) {
      onRejected(clientMessageId);
      onOpenChange(true);
      toast.error(t("sendFailed"), { description: errorMessage(e) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" closeLabel={tc("close")}>
        <DialogHeader icon={<MessageSquareText />}>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{conversation.window.isOpen ? t("descriptionOpen") : t("descriptionClosed")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="p-0">
          {templates.isPending ? (
            <div className="grid gap-4 p-5 md:grid-cols-[260px_1fr]">
              <div className="flex flex-col gap-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} shape="block" className="h-16 rounded-lg" />
                ))}
              </div>
              <Skeleton shape="block" className="h-72 rounded-xl" />
            </div>
          ) : templates.isError ? (
            <ErrorState size="sm" error={templates.error} onRetry={() => void templates.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              size="md"
              icon={<FileText />}
              title={t("emptyTitle")}
              description={can("owner", "admin") ? t("emptyManager") : t("emptyAgent")}
              actions={
                can("owner", "admin") ? (
                  <Link href={`/channels/whatsapp/templates/new?channel=${conversation.channelConnectionId}`} className={buttonVariants({})}>
                    <Plus />
                    {t("create")}
                  </Link>
                ) : null
              }
            />
          ) : (
            <div className="grid md:grid-cols-[280px_1fr]">
              <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto border-line p-4 md:border-e">
                <SearchInput size="sm" value={q} onValueChange={setQ} placeholder={t("search")} />
                <ul className="flex flex-col gap-1.5" role="listbox" aria-label={t("listLabel")}>
                  {visible.map((tpl) => (
                    <li key={tpl.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={tpl.id === selectedId}
                        onClick={() => setSelectedId(tpl.id)}
                        className={cn(
                          "flex w-full flex-col gap-1 rounded-lg border px-3 py-2.5 text-start transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                          tpl.id === selectedId ? "border-brand bg-brand-subtle/40" : "border-transparent hover:bg-hover",
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-mono text-13 font-semibold text-fg">{tpl.name}</span>
                          {tpl.id === selectedId ? <CheckCircle2 className="ms-auto size-3.5 shrink-0 text-brand" /> : null}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Badge size="sm" tone={tpl.category === "MARKETING" ? "brand" : "info"}>
                            {t(`category.${tpl.category}`)}
                          </Badge>
                          <Badge size="sm" tone="outline">
                            {tpl.language}
                          </Badge>
                        </span>
                        <span className="line-clamp-2 text-xs text-fg-secondary">
                          <TemplateText text={tpl.components.body.text} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {selected ? (
                <div className="grid max-h-[60vh] gap-5 overflow-y-auto p-5 lg:grid-cols-2">
                  <div className="flex flex-col gap-4">
                    {selected.category === "MARKETING" ? <p className="rounded-lg bg-warning-subtle px-3 py-2 text-xs text-warning-text">{t("marketingNote")}</p> : null}
                    {mediaHeader ? (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-fg">{t("headerMedia")}</span>
                        <input
                          ref={fileRef}
                          type="file"
                          accept={HEADER_ACCEPT[mediaHeader.format]}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void onPickFile(f);
                            e.target.value = "";
                          }}
                        />
                        <div className={cn("flex items-center gap-3 rounded-lg border p-3", showErrors && missingMedia ? "border-danger" : "border-line")}>
                          <Upload className="size-4 text-fg-tertiary" />
                          <span className="min-w-0 flex-1 truncate text-13 text-fg-secondary">
                            {headerMedia ? headerMedia.fileName : mediaHeader.exampleMediaId ? t("headerSample") : t("headerMissing")}
                          </span>
                          <Button size="xs" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                            {headerMedia || mediaHeader.exampleMediaId ? t("replace") : t("upload")}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    {values.header.map((v, i) => (
                      <Field key={`h${i}`} label={t("headerVariable")} error={fieldError(v)}>
                        <Input
                          value={v}
                          maxLength={60}
                          placeholder={selected.components.header?.format === "TEXT" ? (selected.components.header.example ?? "") : ""}
                          onChange={(e) => setValues((p) => ({ ...p, header: p.header.map((x, j) => (j === i ? e.target.value : x)) }))}
                        />
                      </Field>
                    ))}
                    {values.body.map((v, i) => (
                      <Field
                        key={`b${i}`}
                        label={<span className="font-mono">{`{{${i + 1}}}`}</span>}
                        error={fieldError(v)}
                        labelAside={
                          contactFirstName && !v ? (
                            <button
                              type="button"
                              onClick={() => setValues((p) => ({ ...p, body: p.body.map((x, j) => (j === i ? conversation.contact.name : x)) }))}
                              className="inline-flex items-center gap-1 text-xs font-medium text-brand-text hover:underline"
                            >
                              <UserRound className="size-3" />
                              {t("useContactName")}
                            </button>
                          ) : undefined
                        }
                      >
                        <Input
                          value={v}
                          maxLength={1024}
                          placeholder={selected.components.body.examples[i] ?? ""}
                          onChange={(e) => setValues((p) => ({ ...p, body: p.body.map((x, j) => (j === i ? e.target.value : x)) }))}
                        />
                      </Field>
                    ))}
                    {selected.variables.buttons.map((b) => {
                      const button = selected.components.buttons[b.index];
                      const value = values.buttons[b.index] ?? "";
                      return (
                        <Field
                          key={`btn${b.index}`}
                          label={b.type === "URL" ? t("buttonUrl", { text: button?.text ?? "" }) : t("buttonCode")}
                          hint={button?.type === "URL" ? <span className="font-mono">{button.url.replace(/\{\{\s*1\s*\}\}$/, value || "…")}</span> : undefined}
                          error={fieldError(value)}
                        >
                          <Input className="font-mono" value={value} onChange={(e) => setValues((p) => ({ ...p, buttons: { ...p.buttons, [b.index]: e.target.value } }))} />
                        </Field>
                      );
                    })}
                    {values.header.length + values.body.length + selected.variables.buttons.length === 0 && !mediaHeader ? (
                      <p className="rounded-lg bg-muted px-3 py-2.5 text-13 text-fg-secondary">{t("noVariables")}</p>
                    ) : null}
                    {showErrors && Object.keys(paramErrors).some((k) => paramErrors[k]?.includes("too_long")) ? <p className="text-xs text-danger-text">{tv("too_long")}</p> : null}
                  </div>
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium text-fg">{t("preview")}</span>
                    <TemplatePreview
                      compact
                      components={selected.components}
                      values={{ header: values.header, body: values.body }}
                      headerMediaUrl={headerMedia?.previewUrl ?? null}
                    />
                  </div>
                </div>
              ) : (
                <EmptyState size="sm" tone="neutral" icon={<FileText />} title={t("pick")} />
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button leftIcon={<Send />} disabled={!selected || uploading} loading={send.isPending} onClick={() => void submit()}>
            {t("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
