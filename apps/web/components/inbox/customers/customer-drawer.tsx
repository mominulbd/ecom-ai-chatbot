"use client";

import { BD_DISTRICTS, UpdateContactBody, findDistrict, type ContactDetail } from "@ecom/contracts";
import { CalendarDays, Clock, Mail, MapPin, MessageCircle, Pencil, Phone, ReceiptText, ShoppingBag, StickyNote, Wallet } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon, CHANNEL_LABEL } from "@/components/ui/channel-icon";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { cn } from "@/lib/utils";
import { ORDER_STATUS_TONE } from "../inbox-utils";

const NO_DISTRICT = "__none";

export function CustomerDrawer({ contactId, onClose }: { contactId: string | null; onClose: () => void }) {
  const t = useTranslations("inbox.customers.drawer");
  return (
    <Sheet open={contactId !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" width="lg" className="overflow-y-auto p-0">
        <SheetTitle className="sr-only">{t("title")}</SheetTitle>
        {contactId ? <DrawerBody contactId={contactId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function DrawerBody({ contactId }: { contactId: string }) {
  const t = useTranslations("inbox.customers.drawer");
  const tStatus = useTranslations("inbox.orderStatus");
  const fmt = useFormat();
  const contact = useApiQuery("getContact", { params: { contactId } });
  const [editing, setEditing] = React.useState(false);

  if (contact.isLoading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center gap-4">
          <Skeleton shape="circle" className="size-16" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Skeleton shape="block" className="h-16" />
          <Skeleton shape="block" className="h-16" />
          <Skeleton shape="block" className="h-16" />
        </div>
        <Skeleton shape="block" className="h-40" />
      </div>
    );
  }
  if (contact.isError || !contact.data) {
    return <ErrorState className="mt-16" error={contact.error} onRetry={() => void contact.refetch()} retrying={contact.isFetching} />;
  }

  const c = contact.data;
  const district = c.district ? findDistrict(c.district) : undefined;

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="border-b border-line bg-gradient-to-b from-brand-subtle/50 to-transparent px-6 pt-8 pb-5">
        <div className="flex items-center gap-4">
          <Avatar name={c.name} src={c.avatarUrl} size="xl" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold tracking-tight text-fg">{c.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {c.channels.map((ch) => (
                <Badge key={ch} size="sm" tone="outline" icon={<ChannelIcon channel={ch} size={12} />}>
                  {CHANNEL_LABEL[ch]}
                </Badge>
              ))}
            </div>
          </div>
          {!editing ? (
            <Button size="sm" variant="secondary" leftIcon={<Pencil />} onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
          ) : null}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Stat icon={<ShoppingBag />} label={t("stats.orders")} value={fmt.number(c.ordersCount)} />
          <Stat icon={<Wallet />} label={t("stats.spent")} value={fmt.bdt(c.totalSpentMinor)} />
          <Stat icon={<Clock />} label={t("stats.lastSeen")} value={c.lastSeenAt ? fmt.relative(c.lastSeenAt) : "—"} />
        </div>
      </div>

      {editing ? (
        <EditForm contact={c} onDone={() => setEditing(false)} />
      ) : (
        <Section title={t("profile")}>
          <dl className="flex flex-col gap-2.5 text-13">
            <Info icon={<Phone />} label={t("fields.phone")} value={c.phone} mono />
            <Info icon={<Mail />} label={t("fields.email")} value={c.email} />
            <Info icon={<MapPin />} label={t("fields.address")} value={[c.address, district ? district[fmt.locale] : c.district].filter(Boolean).join(", ") || null} />
            <Info icon={<CalendarDays />} label={t("fields.since")} value={fmt.date(c.createdAt, { withYear: true })} />
            {c.notes ? (
              <div className="mt-1 rounded-lg border border-warning/25 bg-warning-subtle/40 p-3">
                <p className="mb-1 flex items-center gap-1.5 text-11 font-medium text-warning-text">
                  <StickyNote className="size-3" />
                  {t("fields.notes")}
                </p>
                <p className="whitespace-pre-wrap text-13 text-fg">{c.notes}</p>
              </div>
            ) : null}
          </dl>
        </Section>
      )}

      <Section title={t("identities")}>
        {c.identities.length === 0 ? (
          <p className="text-xs text-fg-tertiary">{t("noIdentities")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {c.identities.map((i) => (
              <li key={i.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                <ChannelIcon channel={i.channel === "fb_comments" ? "facebook" : i.channel} variant="badge" size={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-13 font-medium text-fg">{i.username ? `@${i.username}` : i.channelName}</p>
                  <p className="truncate font-mono text-11 text-fg-tertiary">{i.externalUserId}</p>
                </div>
                {i.lastInboundAt ? <span className="text-11 text-fg-tertiary tabular">{fmt.relativeShort(i.lastInboundAt)}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("conversations")}>
        {c.conversations.length === 0 ? (
          <p className="text-xs text-fg-tertiary">{t("noConversations")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {c.conversations.map((conv) => (
              <li key={conv.id}>
                <Link href={`/inbox?c=${conv.id}`} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 transition-colors hover:bg-hover">
                  <ChannelIcon channel={conv.channel} size={18} />
                  <span className="min-w-0 flex-1 text-13 text-fg">{CHANNEL_LABEL[conv.channel]}</span>
                  <Badge size="sm" tone={conv.status === "open" ? "brand" : conv.status === "pending" ? "warning" : "neutral"}>
                    {t(`conversationStatus.${conv.status}`)}
                  </Badge>
                  <span className="text-11 text-fg-tertiary tabular">{conv.lastMessageAt ? fmt.relativeShort(conv.lastMessageAt) : ""}</span>
                  <MessageCircle className="size-4 text-fg-tertiary" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("orders")}>
        {c.recentOrders.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-6 text-center">
            <ReceiptText className="size-5 text-fg-tertiary" />
            <p className="text-xs text-fg-tertiary">{t("noOrders")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {c.recentOrders.map((o) => (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:bg-hover">
                  <span className="font-mono text-13 font-medium text-fg">#{o.number}</span>
                  <Badge size="sm" tone={ORDER_STATUS_TONE[o.status]}>
                    {tStatus(o.status)}
                  </Badge>
                  <span className="ms-auto text-11 text-fg-tertiary">{fmt.date(o.createdAt)}</span>
                  <span className="text-13 font-semibold text-fg tabular">{fmt.bdt(o.totalMinor)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line px-6 py-5 last:border-b-0">
      <h3 className="mb-3 text-11 font-semibold tracking-wide text-fg-tertiary uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-xs">
      <p className="flex items-center gap-1 text-11 text-fg-tertiary [&_svg]:size-3">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 truncate text-base font-semibold text-fg tabular">{value}</p>
    </div>
  );
}

function Info({ icon, label, value, mono }: { icon: React.ReactNode; label: string; value: string | null; mono?: boolean }) {
  const t = useTranslations("inbox.customers.drawer");
  return (
    <div className="flex items-center gap-3">
      <dt className="flex w-28 shrink-0 items-center gap-2 text-fg-tertiary [&_svg]:size-4">
        {icon}
        {label}
      </dt>
      <dd className={cn("min-w-0 flex-1 truncate", value ? "text-fg" : "text-fg-tertiary italic", mono && value && "font-mono text-xs")}>
        {value ?? t("notProvided")}
      </dd>
    </div>
  );
}

interface FormState {
  name: string;
  phone: string;
  email: string;
  address: string;
  district: string;
  notes: string;
}

function EditForm({ contact: c, onDone }: { contact: ContactDetail; onDone: () => void }) {
  const t = useTranslations("inbox.customers.drawer");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const setData = useSetApiData();
  const invalidate = useInvalidate();
  const update = useApiMutation("updateContact");
  const [form, setForm] = React.useState<FormState>({
    name: c.name,
    phone: c.phone ?? "",
    email: c.email ?? "",
    address: c.address ?? "",
    district: c.district ?? NO_DISTRICT,
    notes: c.notes ?? "",
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const districts = React.useMemo(() => sortedDistricts(fmt), [fmt]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = UpdateContactBody.safeParse({
      name: form.name,
      phone: form.phone.trim() ? form.phone : null,
      email: form.email.trim() ? form.email.trim() : null,
      address: form.address.trim() ? form.address : null,
      district: form.district === NO_DISTRICT ? null : form.district,
      notes: form.notes.trim() ? form.notes : null,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_");
        next[key] ??= t(`errors.${key}`);
      }
      setErrors(next);
      return;
    }
    setErrors({});
    try {
      const updated = await update.mutateAsync({ params: { contactId: c.id }, body: parsed.data });
      setData("getContact", { params: { contactId: c.id } }, () => updated);
      void invalidate("listContacts", "getConversation");
      toast.success(t("saved"));
      onDone();
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        const next: Record<string, string> = {};
        for (const key of Object.keys(error.fields)) next[key.split(".")[0] ?? key] = t.has(`errors.${key}`) ? t(`errors.${key}`) : errorMessage(error);
        setErrors(next);
      }
      toast.error(t("saveFailed"), { description: errorMessage(error) });
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4 border-b border-line px-6 py-5" noValidate>
      <Field label={t("fields.name")} error={errors.name} required>
        <Input value={form.name} onChange={(e) => set("name")(e.target.value)} maxLength={120} autoComplete="off" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("fields.phone")} error={errors.phone} hint={t("phoneHint")}>
          <Input value={form.phone} onChange={(e) => set("phone")(e.target.value)} inputMode="tel" placeholder="01XXXXXXXXX" className="font-mono" />
        </Field>
        <Field label={t("fields.email")} error={errors.email}>
          <Input value={form.email} onChange={(e) => set("email")(e.target.value)} type="email" inputMode="email" />
        </Field>
      </div>
      <Field label={t("fields.address")} error={errors.address}>
        <Textarea value={form.address} onChange={(e) => set("address")(e.target.value)} rows={2} maxLength={500} />
      </Field>
      <Field label={t("fields.district")} error={errors.district}>
        {(ids) => (
          <Select value={form.district} onValueChange={set("district")}>
            <SelectTrigger id={ids.id} aria-describedby={ids["aria-describedby"]} aria-invalid={ids["aria-invalid"]}>
              <SelectValue placeholder={t("districtPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_DISTRICT}>{t("districtNone")}</SelectItem>
              {districts.map((d) => (
                <SelectItem key={d.code} value={d.code}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field label={t("fields.notes")} error={errors.notes}>
        <Textarea value={form.notes} onChange={(e) => set("notes")(e.target.value)} rows={3} maxLength={2000} showCount />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          {t("cancel")}
        </Button>
        <Button type="submit" loading={update.isPending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

function sortedDistricts(fmt: Formatter): { code: string; label: string }[] {
  return BD_DISTRICTS.map((d) => ({ code: d.code, label: d[fmt.locale] })).sort((a, b) => a.label.localeCompare(b.label, fmt.locale === "bn" ? "bn" : "en"));
}
