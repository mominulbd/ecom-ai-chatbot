"use client";

import { CreateNoteBody, findDistrict, type ConversationDetail } from "@ecom/contracts";
import {
  AtSign,
  CalendarDays,
  Copy,
  ExternalLink,
  Hand,
  Mail,
  MapPin,
  Phone,
  Plus,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  StickyNote,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon, CHANNEL_LABEL } from "@/components/ui/channel-icon";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useApiQuery, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { AssignMenu, TagChip, TagPicker, fire, type ConversationActions } from "./conversation-actions";
import { ORDER_STATUS_TONE } from "./inbox-utils";

function Section({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("border-b border-line px-4 py-4 last:border-b-0", className)}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-11 font-semibold tracking-wide text-fg-tertiary uppercase">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function FieldRow({ icon, label, value, copyable, mono }: { icon: React.ReactNode; label: string; value: string | null; copyable?: boolean; mono?: boolean }) {
  const t = useTranslations("inbox.panel");
  return (
    <div className="group flex min-h-8 items-center gap-2.5 text-13">
      <span className="flex size-4 shrink-0 items-center justify-center text-fg-tertiary [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <span className="sr-only">{label}</span>
      {value ? (
        <span className={cn("min-w-0 flex-1 truncate text-fg", mono && "font-mono text-xs")} title={value}>
          {value}
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-fg-tertiary italic">{t("notProvided", { field: label })}</span>
      )}
      {copyable && value ? (
        <IconButton
          size="xs"
          label={t("copy")}
          icon={<Copy />}
          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => {
            void navigator.clipboard.writeText(value).then(() => toast.success(t("copied")));
          }}
        />
      ) : null}
    </div>
  );
}

export function ContactPanel({ conversation, actions }: { conversation: ConversationDetail; actions: ConversationActions }) {
  const t = useTranslations("inbox.panel");
  const fmt = useFormat();
  const c = conversation.contactDetail;
  const district = c.district ? findDistrict(c.district) : undefined;
  const districtLabel = district ? district[fmt.locale] : c.district;

  return (
    <div className="flex flex-col">
      {/* Profile */}
      <div className="flex flex-col items-center gap-3 border-b border-line bg-gradient-to-b from-brand-subtle/40 to-transparent px-4 pt-6 pb-4 text-center">
        <Avatar name={c.name} src={c.avatarUrl} channel={conversation.channel} size="xl" />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-fg">{c.name}</p>
          <p className="mt-0.5 flex items-center justify-center gap-1.5 text-xs text-fg-tertiary">
            <ChannelIcon channel={conversation.channel} size={12} />
            {CHANNEL_LABEL[conversation.channel]} · <span className="truncate">{conversation.channelName}</span>
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2">
          <div className="rounded-lg border border-line bg-surface px-3 py-2 text-start">
            <p className="flex items-center gap-1 text-11 text-fg-tertiary">
              <ShoppingBag className="size-3" />
              {t("orders")}
            </p>
            <p className="text-base font-semibold text-fg tabular">{fmt.number(c.ordersCount)}</p>
          </div>
          <div className="rounded-lg border border-line bg-surface px-3 py-2 text-start">
            <p className="flex items-center gap-1 text-11 text-fg-tertiary">
              <Wallet className="size-3" />
              {t("totalSpent")}
            </p>
            <p className="text-base font-semibold text-fg tabular">{fmt.bdt(c.totalSpentMinor)}</p>
          </div>
        </div>
        <Link href={`/customers?contact=${c.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-fg-link hover:underline">
          {t("openProfile")}
          <ExternalLink className="size-3" />
        </Link>
      </div>

      {/* AI handoff */}
      {conversation.handoffReason || conversation.handoffSummary ? (
        <Section title={t("handoff.title")}>
          <div className="flex flex-col gap-2.5 rounded-xl border border-warning/30 bg-warning-subtle/50 p-3">
            {conversation.handoffReason ? (
              <p className="flex items-start gap-2 text-13 font-medium text-warning-text">
                <Hand className="mt-0.5 size-4 shrink-0" />
                <span>{conversation.handoffReason}</span>
              </p>
            ) : null}
            {conversation.handoffSummary ? (
              <div className="rounded-lg bg-surface/80 p-2.5">
                <p className="mb-1 flex items-center gap-1 text-11 font-medium text-ai-text">
                  <Sparkles className="size-3" />
                  {t("handoff.summary")}
                </p>
                <p className="whitespace-pre-wrap text-13 leading-relaxed text-fg">{conversation.handoffSummary}</p>
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}

      {/* Details */}
      <Section title={t("details")}>
        <div className="flex flex-col">
          <FieldRow icon={<Phone />} label={t("phone")} value={c.phone} copyable mono />
          <FieldRow icon={<Mail />} label={t("email")} value={c.email} copyable />
          <FieldRow icon={<MapPin />} label={t("address")} value={[c.address, districtLabel].filter(Boolean).join(", ") || null} copyable />
          {c.externalUsername ? <FieldRow icon={<AtSign />} label={t("username")} value={c.externalUsername} mono /> : null}
          <FieldRow icon={<CalendarDays />} label={t("firstSeen")} value={t("firstSeenValue", { date: fmt.date(c.firstSeenAt, { withYear: true }) })} />
        </div>
      </Section>

      {/* Conversation */}
      <Section title={t("conversation")}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-13">
            <span className="flex items-center gap-2 text-fg-secondary">
              <UserRound className="size-4 text-fg-tertiary" />
              {t("assignee")}
            </span>
            <AssignMenu conversation={conversation} actions={actions} />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-13 text-fg-secondary">{t("tags")}</span>
              <TagPicker
                conversation={conversation}
                actions={actions}
                trigger={
                  <Button size="xs" variant="ghost" leftIcon={<Plus />}>
                    {t("addTag")}
                  </Button>
                }
              />
            </div>
            {conversation.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {conversation.tags.map((tag) => (
                  <TagChip
                    key={tag.id}
                    tag={tag}
                    removeLabel={t("removeTag", { name: tag.name })}
                    onRemove={() => fire(actions.setTags(conversation.tags.filter((x) => x.id !== tag.id).map((x) => x.id)))}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-fg-tertiary">{t("noTags")}</p>
            )}
          </div>
        </div>
      </Section>

      <OrdersSection contactId={c.id} />
      <NotesSection conversationId={conversation.id} />
    </div>
  );
}

function OrdersSection({ contactId }: { contactId: string }) {
  const t = useTranslations("inbox.panel");
  const tStatus = useTranslations("inbox.orderStatus");
  const fmt = useFormat();
  const orders = useApiQuery("listOrders", { query: { contactId, limit: 5 } });

  return (
    <Section
      title={t("recentOrders")}
      action={
        <Link href={`/customers?contact=${contactId}`} className="text-11 font-medium text-fg-link hover:underline">
          {t("viewAll")}
        </Link>
      }
    >
      {orders.isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : orders.isError ? (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-danger-subtle px-3 py-2 text-xs text-danger-text">
          {t("ordersFailed")}
          <Button size="xs" variant="ghost" onClick={() => void orders.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : (orders.data?.items.length ?? 0) === 0 ? (
        <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-4 text-center">
          <ReceiptText className="size-5 text-fg-tertiary" />
          <p className="text-xs text-fg-tertiary">{t("noOrders")}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {orders.data?.items.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 transition-colors hover:bg-hover">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-13">
                    <span className="font-mono font-medium text-fg">#{o.number}</span>
                    <Badge size="sm" tone={ORDER_STATUS_TONE[o.status]}>
                      {tStatus(o.status)}
                    </Badge>
                  </p>
                  <p className="mt-0.5 truncate text-11 text-fg-tertiary">
                    {o.firstItemName ?? ""}
                    {o.itemCount > 1 ? ` +${fmt.digits(o.itemCount - 1)}` : ""} · {fmt.date(o.createdAt)}
                  </p>
                </div>
                <span className="text-13 font-semibold text-fg tabular">{fmt.bdt(o.totalMinor)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function NotesSection({ conversationId }: { conversationId: string }) {
  const t = useTranslations("inbox.panel.notes");
  const fmt = useFormat();
  const toastError = useToastError();
  const { me, can } = useSession();
  const setData = useSetApiData();
  const notes = useApiQuery("listNotes", { params: { conversationId } });
  const createNote = useApiMutation("createNote");
  const deleteNote = useApiMutation("deleteNote");
  const [adding, setAdding] = React.useState(false);
  const [body, setBody] = React.useState("");

  async function add() {
    const parsed = CreateNoteBody.safeParse({ body });
    if (!parsed.success) return;
    try {
      const note = await createNote.mutateAsync({ params: { conversationId }, body: parsed.data });
      setData("listNotes", { params: { conversationId } }, (old) =>
        old ? { items: old.items.some((n) => n.id === note.id) ? old.items : [note, ...old.items] } : { items: [note] },
      );
      setBody("");
      setAdding(false);
    } catch (error) {
      toastError(t("addFailed"), error);
    }
  }

  async function remove(noteId: string) {
    try {
      await deleteNote.mutateAsync({ params: { conversationId, noteId } });
      setData("listNotes", { params: { conversationId } }, (old) => (old ? { items: old.items.filter((n) => n.id !== noteId) } : old));
    } catch (error) {
      toastError(t("deleteFailed"), error);
    }
  }

  const items = [...(notes.data?.items ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Section
      title={t("title")}
      action={
        !adding ? (
          <Button size="xs" variant="ghost" leftIcon={<Plus />} onClick={() => setAdding(true)}>
            {t("add")}
          </Button>
        ) : null
      }
    >
      {adding ? (
        <div className="mb-3 flex flex-col gap-2 rounded-xl border border-warning/40 bg-warning-subtle/40 p-2">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
            rows={3}
            autoFocus
            placeholder={t("placeholder")}
            className="w-full resize-none bg-transparent px-1.5 py-1 text-13 text-fg placeholder:text-fg-tertiary focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void add();
              }
            }}
          />
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={() => setAdding(false)}>
              {t("cancel")}
            </Button>
            <Button size="xs" onClick={() => void add()} disabled={!body.trim()} loading={createNote.isPending}>
              {t("save")}
            </Button>
          </div>
        </div>
      ) : null}

      {notes.isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-14 w-full" />
        </div>
      ) : notes.isError ? (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-danger-subtle px-3 py-2 text-xs text-danger-text">
          {t("loadFailed")}
          <Button size="xs" variant="ghost" onClick={() => void notes.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : items.length === 0 && !adding ? (
        <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-4 text-center">
          <StickyNote className="size-5 text-fg-tertiary" />
          <p className="text-xs text-fg-tertiary">{t("empty")}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((n) => (
            <li key={n.id} className="group rounded-xl border border-warning/25 bg-warning-subtle/30 p-2.5">
              <div className="mb-1 flex items-center gap-2">
                <Avatar name={n.author?.name ?? "?"} src={n.author?.image} size="xs" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-fg">{n.author?.name ?? t("unknownAuthor")}</span>
                <span className="text-11 text-fg-tertiary tabular">{fmt.relative(n.createdAt)}</span>
                {n.author?.id === me.user.id || can("owner", "admin") ? (
                  <IconButton
                    size="xs"
                    variant="danger"
                    label={t("delete")}
                    icon={<Trash2 />}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    loading={deleteNote.isPending && deleteNote.variables?.params.noteId === n.id}
                    onClick={() => void remove(n.id)}
                  />
                ) : null}
              </div>
              <p className="whitespace-pre-wrap break-words text-13 leading-relaxed text-fg">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
