"use client";

import { CreateNoteBody, SendMessageBody, type ConversationDetail, type Message, type QuickReply } from "@ecom/contracts";
import { AlertCircle, ImagePlus, Lock, MessageSquareReply, MessageSquareText, Paperclip, Plus, SendHorizontal, Sparkles, StickyNote, X } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { CountdownBadge } from "@/components/ui/countdown-badge";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { useApiMutation } from "@/lib/query";
import { cn } from "@/lib/utils";
import { formatBytes, newClientId } from "./inbox-utils";
import { SendTemplateDialog } from "./send-template-dialog";

type Mode = "reply" | "note";

interface PendingFile {
  key: string;
  file: File;
  previewUrl: string | null;
  status: "uploading" | "ready" | "failed";
  mediaAssetId: string | null;
}

const MAX_FILES = 10;
const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4,audio/mpeg,audio/mp4,audio/ogg,application/pdf";
/** WhatsApp interactive reply buttons allow 3; Messenger/Instagram quick replies allow 13. */
const quickReplyLimit = (channel: ConversationDetail["channel"]) => (channel === "whatsapp" ? 3 : 13);

export interface ComposerProps {
  conversation: ConversationDetail;
  /** Insert an optimistic message into the thread. */
  onOptimistic: (message: Message) => void;
  /** Replace the optimistic message with the server copy. */
  onSent: (message: Message) => void;
  /** Remove the optimistic message (send rejected before it was stored). */
  onRejected: (clientMessageId: string) => void;
  onNoteCreated: () => void;
  currentUser: { id: string; name: string; image: string | null };
}

export function Composer({ conversation, onOptimistic, onSent, onRejected, onNoteCreated, currentUser }: ComposerProps) {
  const t = useTranslations("inbox.composer");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const [mode, setMode] = React.useState<Mode>("reply");
  const [text, setText] = React.useState("");
  const [files, setFiles] = React.useState<PendingFile[]>([]);
  const [quickReplies, setQuickReplies] = React.useState<QuickReply[]>([]);
  const [windowOpen, setWindowOpen] = React.useState(conversation.window.isOpen);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Drafts are kept per conversation for the session.
  const draftKey = `inbox:draft:${conversation.id}`;
  React.useEffect(() => {
    setText(sessionStorage.getItem(draftKey) ?? "");
    setFiles([]);
    setQuickReplies([]);
    setMode("reply");
  }, [draftKey]);
  React.useEffect(() => {
    if (text) sessionStorage.setItem(draftKey, text);
    else sessionStorage.removeItem(draftKey);
  }, [draftKey, text]);

  React.useEffect(() => {
    setWindowOpen(conversation.window.isOpen && (!conversation.window.expiresAt || new Date(conversation.window.expiresAt).getTime() > Date.now()));
  }, [conversation.window.isOpen, conversation.window.expiresAt]);

  // Revoke preview URLs on unmount.
  const filesRef = React.useRef(files);
  filesRef.current = files;
  React.useEffect(() => () => filesRef.current.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl)), []);

  const send = useApiMutation("sendMessage");
  const createNote = useApiMutation("createNote");

  const replyBlocked = mode === "reply" && !windowOpen;
  const isWhatsApp = conversation.channel === "whatsapp";
  const [templateOpen, setTemplateOpen] = React.useState(false);
  const uploading = files.some((f) => f.status === "uploading");
  const readyIds = files.filter((f) => f.status === "ready" && f.mediaAssetId).map((f) => f.mediaAssetId as string);
  const canSend =
    mode === "note"
      ? text.trim().length > 0 && !createNote.isPending
      : !replyBlocked && !uploading && (text.trim().length > 0 || readyIds.length > 0);

  async function uploadFile(pf: PendingFile) {
    try {
      const up = await api.call("createUpload", {
        body: { fileName: pf.file.name.slice(0, 255), contentType: pf.file.type || "application/octet-stream", sizeBytes: pf.file.size, purpose: "message_attachment" },
      });
      const res = await fetch(up.uploadUrl, { method: up.method, headers: up.headers, body: pf.file });
      if (!res.ok) throw new Error(`upload ${res.status}`);
      const asset = await api.call("completeUpload", { params: { mediaId: up.mediaAssetId } });
      setFiles((prev) => prev.map((f) => (f.key === pf.key ? { ...f, status: asset.status === "failed" ? "failed" : "ready", mediaAssetId: asset.id } : f)));
    } catch (error) {
      setFiles((prev) => prev.map((f) => (f.key === pf.key ? { ...f, status: "failed" } : f)));
      toast.error(t("uploadFailed", { name: pf.file.name }), error instanceof ApiError ? { description: errorMessage(error) } : undefined);
    }
  }

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list);
    const room = MAX_FILES - files.length;
    if (incoming.length > room) toast.warning(t("tooManyFiles", { max: fmt.number(MAX_FILES) }));
    const accepted: PendingFile[] = [];
    for (const file of incoming.slice(0, Math.max(0, room))) {
      if (file.size > MAX_BYTES) {
        toast.error(t("fileTooLarge", { name: file.name }));
        continue;
      }
      accepted.push({
        key: newClientId(),
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
        status: "uploading",
        mediaAssetId: null,
      });
    }
    if (accepted.length === 0) return;
    setFiles((prev) => [...prev, ...accepted]);
    accepted.forEach((pf) => void uploadFile(pf));
  }

  function removeFile(key: string) {
    setFiles((prev) => {
      const f = prev.find((x) => x.key === key);
      if (f?.previewUrl) URL.revokeObjectURL(f.previewUrl);
      return prev.filter((x) => x.key !== key);
    });
  }

  async function submit() {
    if (!canSend) return;
    if (mode === "note") {
      const parsed = CreateNoteBody.safeParse({ body: text });
      if (!parsed.success) return;
      try {
        await createNote.mutateAsync({ params: { conversationId: conversation.id }, body: parsed.data });
        setText("");
        onNoteCreated();
      } catch (error) {
        toast.error(t("noteFailed"), { description: errorMessage(error) });
      }
      return;
    }

    const clientMessageId = newClientId();
    const body = {
      clientMessageId,
      text: text.trim() || undefined,
      attachmentMediaIds: readyIds.length ? readyIds : undefined,
      quickReplies: quickReplies.length ? quickReplies : undefined,
    };
    const parsed = SendMessageBody.safeParse(body);
    if (!parsed.success) {
      toast.error(t("invalid"));
      return;
    }

    const nowIso = new Date().toISOString();
    const sentFiles = files.filter((f) => f.status === "ready");
    onOptimistic({
      id: clientMessageId,
      conversationId: conversation.id,
      direction: "outbound",
      senderType: "agent",
      sender: currentUser,
      content:
        sentFiles.length > 0
          ? {
              type: "media",
              text: body.text ?? null,
              attachments: sentFiles.map((f) => ({
                kind: f.file.type.startsWith("image/") ? "image" : f.file.type.startsWith("video/") ? "video" : f.file.type.startsWith("audio/") ? "audio" : "file",
                mediaAssetId: f.mediaAssetId,
                url: f.previewUrl,
                mimeType: f.file.type || null,
                fileName: f.file.name,
                sizeBytes: f.file.size,
                durationSec: null,
              })),
            }
          : { type: "text", text: body.text ?? "", quickReplies: body.quickReplies },
      text: body.text ?? null,
      deliveryStatus: "pending",
      error: null,
      ai: null,
      clientMessageId,
      sentAt: nowIso,
      createdAt: nowIso,
    });

    const previous = { text, files, quickReplies };
    setText("");
    setFiles([]);
    setQuickReplies([]);
    textareaRef.current?.focus();

    try {
      const msg = await send.mutateAsync({ params: { conversationId: conversation.id }, body: parsed.data, idempotencyKey: clientMessageId });
      onSent(msg);
      // Object URLs used by the optimistic bubble are no longer needed once the server copy arrives.
      sentFiles.forEach((f) => f.previewUrl && setTimeout(() => URL.revokeObjectURL(f.previewUrl as string), 30_000));
    } catch (error) {
      onRejected(clientMessageId);
      setText(previous.text);
      setFiles(previous.files);
      setQuickReplies(previous.quickReplies);
      if (error instanceof ApiError && error.code === "CHANNEL_WINDOW_CLOSED") setWindowOpen(false);
      toast.error(t("sendFailed"), { description: errorMessage(error) });
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  }

  const limit = quickReplyLimit(conversation.channel);

  return (
    <div className="border-t border-line bg-surface px-3 pt-2 pb-3 sm:px-4">
      {/* Mode tabs + window badge */}
      <div className="mb-2 flex items-center gap-1">
        <ModeTab active={mode === "reply"} onClick={() => setMode("reply")} icon={<MessageSquareReply />} label={t("reply")} />
        <ModeTab active={mode === "note"} onClick={() => setMode("note")} icon={<StickyNote />} label={t("note")} tone="note" />
        <div className="ms-auto flex items-center gap-2">
          {conversation.window.lastCustomerMessageAt ? (
            <CountdownBadge size="sm" expiresAt={conversation.window.expiresAt} onExpire={() => setWindowOpen(false)} />
          ) : (
            <span className="inline-flex h-5 items-center gap-1 rounded-full bg-muted px-2 text-11 text-fg-tertiary">
              <Lock className="size-3" />
              {t("noWindow")}
            </span>
          )}
        </div>
      </div>

      <SendTemplateDialog
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        conversation={conversation}
        currentUser={currentUser}
        onOptimistic={onOptimistic}
        onSent={onSent}
        onRejected={onRejected}
      />

      {replyBlocked && isWhatsApp ? (
        <div className="flex flex-col gap-3 rounded-xl border border-brand/20 bg-brand-subtle/50 p-3.5 sm:flex-row sm:items-center">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-ch-whatsapp shadow-xs">
            <MessageSquareText className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-fg">{conversation.window.lastCustomerMessageAt ? t("windowClosed.title") : t("windowClosed.neverTitle")}</p>
            <p className="text-13 text-fg-secondary">{t("windowClosed.whatsappTemplate")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" variant="ghost" leftIcon={<StickyNote />} onClick={() => setMode("note")}>
              {t("windowClosed.addNote")}
            </Button>
            <Button size="sm" leftIcon={<MessageSquareText />} onClick={() => setTemplateOpen(true)}>
              {t("windowClosed.sendTemplate")}
            </Button>
          </div>
        </div>
      ) : replyBlocked ? (
        <div className="flex flex-col gap-3 rounded-xl border border-danger/20 bg-danger-subtle/60 p-3.5 sm:flex-row sm:items-center">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-danger-text shadow-xs">
            <Lock className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-fg">{conversation.window.lastCustomerMessageAt ? t("windowClosed.title") : t("windowClosed.neverTitle")}</p>
            <p className="text-13 text-fg-secondary">
              {conversation.window.lastCustomerMessageAt
                ? conversation.channel === "whatsapp"
                  ? t("windowClosed.whatsapp")
                  : t("windowClosed.messenger")
                : t("windowClosed.neverDescription")}
            </p>
          </div>
          <Button size="sm" variant="secondary" leftIcon={<StickyNote />} onClick={() => setMode("note")}>
            {t("windowClosed.addNote")}
          </Button>
        </div>
      ) : (
        <div
          className={cn(
            "rounded-xl border bg-surface shadow-xs transition-[border-color,box-shadow] focus-within:shadow-focus",
            mode === "note" ? "border-warning/40 bg-warning-subtle/40 focus-within:border-warning" : "border-line focus-within:border-brand",
          )}
          onDragOver={(e) => {
            if (mode === "reply" && e.dataTransfer.types.includes("Files")) e.preventDefault();
          }}
          onDrop={(e) => {
            if (mode !== "reply" || e.dataTransfer.files.length === 0) return;
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
        >
          {mode === "reply" && files.length > 0 ? (
            <div className="flex flex-wrap gap-2 px-3 pt-3">
              {files.map((f) => (
                <div key={f.key} className="group relative">
                  {f.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.previewUrl} alt={f.file.name} className="size-16 rounded-lg border border-line object-cover" />
                  ) : (
                    <div className="flex h-16 w-40 flex-col justify-center rounded-lg border border-line bg-muted px-2.5 text-11">
                      <span className="truncate font-medium text-fg">{f.file.name}</span>
                      <span className="text-fg-tertiary">{formatBytes(f.file.size)}</span>
                    </div>
                  )}
                  {f.status === "uploading" ? (
                    <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-surface/70">
                      <Spinner />
                    </span>
                  ) : f.status === "failed" ? (
                    <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-danger-subtle/80 text-danger-text">
                      <AlertCircle className="size-5" />
                    </span>
                  ) : null}
                  <button
                    type="button"
                    aria-label={t("removeFile", { name: f.file.name })}
                    onClick={() => removeFile(f.key)}
                    className="absolute -end-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-inverse text-fg-inverse shadow-sm"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {mode === "reply" && quickReplies.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 px-3 pt-3">
              {quickReplies.map((q, i) => (
                <span key={`${q.title}-${i}`} className="inline-flex h-7 items-center gap-1 rounded-full border border-brand/40 bg-brand-subtle/50 ps-3 pe-1 text-xs font-medium text-brand-text">
                  {q.title}
                  <button
                    type="button"
                    aria-label={t("quickReplies.remove", { title: q.title })}
                    onClick={() => setQuickReplies((prev) => prev.filter((_, j) => j !== i))}
                    className="flex size-5 items-center justify-center rounded-full hover:bg-brand-subtle"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const el = e.currentTarget;
              el.style.height = "auto";
              el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
            }}
            onKeyDown={onKeyDown}
            onPaste={(e) => {
              if (mode !== "reply") return;
              const pasted = Array.from(e.clipboardData.files);
              if (pasted.length) {
                e.preventDefault();
                addFiles(pasted);
              }
            }}
            rows={2}
            maxLength={4000}
            placeholder={mode === "note" ? t("notePlaceholder") : t("placeholder", { channel: conversation.channelName })}
            aria-label={mode === "note" ? t("notePlaceholder") : t("replyLabel")}
            className="block max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-3.5 py-3 text-sm text-fg placeholder:text-fg-tertiary focus:outline-none"
          />

          <div className="flex items-center gap-1 px-2 pb-2">
            {mode === "reply" ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPT}
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <IconButton size="sm" label={t("attach")} icon={<Paperclip />} onClick={() => fileInputRef.current?.click()} tooltipSide="top" />
                <IconButton
                  size="sm"
                  label={t("attachImage")}
                  icon={<ImagePlus />}
                  tooltipSide="top"
                  onClick={() => {
                    const el = fileInputRef.current;
                    if (!el) return;
                    el.accept = "image/jpeg,image/png,image/webp,image/gif";
                    el.click();
                    setTimeout(() => (el.accept = ACCEPT), 0);
                  }}
                />
                <QuickRepliesPopover value={quickReplies} onChange={setQuickReplies} limit={limit} />
                {isWhatsApp ? (
                  <IconButton size="sm" label={t("sendTemplate")} icon={<MessageSquareText />} onClick={() => setTemplateOpen(true)} tooltipSide="top" />
                ) : null}
              </>
            ) : (
              <span className="flex items-center gap-1.5 px-1.5 text-11 text-warning-text">
                <Lock className="size-3" />
                {t("noteHint")}
              </span>
            )}

            <div className="ms-auto flex items-center gap-2">
              {mode === "reply" && conversation.aiMode === "ai" ? (
                <Tooltip content={t("takesOverHint")}>
                  <span className="hidden items-center gap-1 text-11 text-ai-text sm:inline-flex">
                    <Sparkles className="size-3" />
                    {t("takesOver")}
                  </span>
                </Tooltip>
              ) : (
                <span className="hidden items-center gap-1 text-11 text-fg-tertiary md:inline-flex">
                  <Kbd>Enter</Kbd> {t("toSend")} · <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> {t("newLine")}
                </span>
              )}
              <Button
                size="sm"
                variant={mode === "note" ? "secondary" : "primary"}
                onClick={() => void submit()}
                disabled={!canSend}
                loading={mode === "note" && createNote.isPending}
                rightIcon={mode === "reply" ? <SendHorizontal className="rtl:rotate-180" /> : undefined}
              >
                {mode === "note" ? t("addNote") : t("send")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModeTab({ active, onClick, icon, label, tone }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; tone?: "note" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none [&_svg]:size-3.5",
        active ? (tone === "note" ? "bg-warning-subtle text-warning-text" : "bg-brand-subtle text-brand-text") : "text-fg-tertiary hover:bg-hover hover:text-fg",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

/** Quick-reply buttons attached to the outgoing message (customer taps one instead of typing). */
function QuickRepliesPopover({ value, onChange, limit }: { value: QuickReply[]; onChange: (next: QuickReply[]) => void; limit: number }) {
  const t = useTranslations("inbox.composer.quickReplies");
  const fmt = useFormat();
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const full = value.length >= limit;

  function add() {
    const v = title.trim();
    if (!v || full) return;
    if (value.some((q) => q.title === v)) {
      setTitle("");
      return;
    }
    onChange([...value, { title: v.slice(0, 20), payload: v }]);
    setTitle("");
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content={t("label")} side="top">
        <PopoverTrigger asChild>
          <IconButton size="sm" label={t("label")} icon={<Plus />} tooltip={false} variant={value.length ? "secondary" : "ghost"} />
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="start" side="top" className="w-80">
        <p className="text-sm font-semibold text-fg">{t("title")}</p>
        <p className="mt-0.5 text-xs text-fg-secondary">{t("description", { max: fmt.number(limit) })}</p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input size="sm" value={title} maxLength={20} onChange={(e) => setTitle(e.target.value)} placeholder={t("placeholder")} disabled={full} autoFocus />
          <Button size="sm" type="submit" variant="secondary" disabled={!title.trim() || full}>
            {t("add")}
          </Button>
        </form>
        {value.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {value.map((q, i) => (
              <span key={`${q.title}-${i}`} className="inline-flex h-7 items-center gap-1 rounded-full border border-brand/40 ps-3 pe-1 text-xs font-medium text-brand-text">
                {q.title}
                <button
                  type="button"
                  aria-label={t("remove", { title: q.title })}
                  onClick={() => onChange(value.filter((_, j) => j !== i))}
                  className="flex size-5 items-center justify-center rounded-full hover:bg-brand-subtle"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <p className="mt-3 text-11 text-fg-tertiary tabular">{t("count", { count: fmt.number(value.length), max: fmt.number(limit) })}</p>
      </PopoverContent>
    </Popover>
  );
}
