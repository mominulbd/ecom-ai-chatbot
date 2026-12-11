import { Head, Link, router } from '@inertiajs/react';
import {
    MessageCircle,
    Pencil,
    Plus,
    ShoppingBag,
    Sparkles,
    StickyNote,
    Trash2,
} from 'lucide-react';
import * as React from 'react';
import {
    createOrderUrl,
    LEAD_STAGES,
    OrderRow,
} from '@/components/inbox/contact-panel';
import { CourierRiskCard } from '@/components/inbox/courier-slot';
import { TagChips, TagPicker } from '@/components/inbox/tag-picker';
import type {
    Contact,
    ContactOrder,
    Conversation,
    Note,
    Tag,
} from '@/components/inbox/types';
import { channelKind } from '@/components/inbox/utils';
import {
    Avatar,
    Button,
    ChannelLogo,
    EmptyState,
    Field,
    IconButton,
    Input,
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
    StatusPill,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    Textarea,
} from '@/components/ui';
import { t as translate, useT } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatDateTime,
    formatNumber,
    formatPercent,
    formatRelativeShort,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { show as showConversation } from '@/routes/inbox';
import {
    index as customersIndex,
    tags as syncContactTags,
    update,
} from '@/routes/inbox/customers';

type Props = {
    contact: Contact;
    orders: ContactOrder[];
    conversations: Conversation[];
    notes: Note[];
    tags: Tag[];
};

const ALL_STAGES = [...LEAD_STAGES, 'won', 'lost'] as const;

function Card({
    title,
    action,
    children,
    className,
}: {
    title?: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn(
                'rounded-lg border border-default bg-surface',
                className,
            )}
        >
            {title ? (
                <div className="flex items-center justify-between gap-2 border-b border-default px-5 py-4">
                    <h2 className="text-title text-primary">{title}</h2>
                    {action}
                </div>
            ) : null}
            {children}
        </section>
    );
}

function InfoCard({ contact }: { contact: Contact }) {
    const t = useT();
    const [editing, setEditing] = React.useState(false);
    const [saving, setSaving] = React.useState(false);
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    const [form, setForm] = React.useState(() => ({
        name: contact.name,
        phone: contact.phone ?? '',
        email: contact.email ?? '',
        address: contact.address ?? '',
        district: contact.district ?? '',
        notes: contact.notes ?? '',
        fields: Object.entries(contact.custom_fields ?? {}).map(([k, v]) => ({
            k,
            v: v ?? '',
        })),
    }));
    const set = (patch: Partial<typeof form>) =>
        setForm((f) => ({ ...f, ...patch }));

    const save = () => {
        setSaving(true);
        router.patch(
            update.url(contact.id),
            {
                name: form.name,
                phone: form.phone || null,
                email: form.email || null,
                address: form.address || null,
                district: form.district || null,
                notes: form.notes || null,
                custom_fields: Object.fromEntries(
                    form.fields
                        .filter((f) => f.k.trim())
                        .map((f) => [f.k.trim(), f.v]),
                ),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setEditing(false);
                    setErrors({});
                },
                onError: (e) => setErrors(e),
                onFinish: () => setSaving(false),
            },
        );
    };

    const rows: [string, React.ReactNode][] = [
        [
            t('inbox.panel.phone'),
            contact.phone ? (
                <span className="font-mono-id">{contact.phone}</span>
            ) : null,
        ],
        [t('inbox.panel.email'), contact.email],
        [t('inbox.panel.address'), contact.address],
        [
            t('inbox.panel.district'),
            [contact.area, contact.district].filter(Boolean).join(', ') || null,
        ],
        ...Object.entries(contact.custom_fields ?? {}).map(
            ([k, v]) => [k, v] as [string, React.ReactNode],
        ),
        [t('inbox.customers.notes_field'), contact.notes],
    ];

    return (
        <Card
            title={t('inbox.customers.info')}
            action={
                !editing ? (
                    <IconButton
                        size="sm"
                        label={t('inbox.customers.edit')}
                        icon={<Pencil />}
                        onClick={() => setEditing(true)}
                    />
                ) : null
            }
        >
            {editing ? (
                <div className="flex flex-col gap-3 p-5">
                    <Field
                        label={t('inbox.customers.name')}
                        error={errors.name}
                    >
                        <Input
                            value={form.name}
                            onChange={(e) => set({ name: e.target.value })}
                        />
                    </Field>
                    <Field label={t('inbox.panel.phone')} error={errors.phone}>
                        <Input
                            value={form.phone}
                            inputMode="tel"
                            onChange={(e) => set({ phone: e.target.value })}
                        />
                    </Field>
                    <Field label={t('inbox.panel.email')} error={errors.email}>
                        <Input
                            value={form.email}
                            type="email"
                            onChange={(e) => set({ email: e.target.value })}
                        />
                    </Field>
                    <Field
                        label={t('inbox.panel.address')}
                        error={errors.address}
                    >
                        <Textarea
                            rows={2}
                            value={form.address}
                            onChange={(e) => set({ address: e.target.value })}
                        />
                    </Field>
                    <Field
                        label={t('inbox.panel.district')}
                        error={errors.district}
                    >
                        <Input
                            value={form.district}
                            onChange={(e) => set({ district: e.target.value })}
                        />
                    </Field>
                    <div className="flex flex-col gap-2">
                        <span className="text-label text-primary">
                            {t('inbox.panel.custom_fields')}
                        </span>
                        {form.fields.map((f, i) => (
                            <div key={i} className="flex gap-2">
                                <Input
                                    aria-label={t('inbox.customers.field_name')}
                                    placeholder={t(
                                        'inbox.customers.field_name',
                                    )}
                                    value={f.k}
                                    onChange={(e) =>
                                        set({
                                            fields: form.fields.map((x, j) =>
                                                j === i
                                                    ? {
                                                          ...x,
                                                          k: e.target.value,
                                                      }
                                                    : x,
                                            ),
                                        })
                                    }
                                />
                                <Input
                                    aria-label={t(
                                        'inbox.customers.field_value',
                                    )}
                                    placeholder={t(
                                        'inbox.customers.field_value',
                                    )}
                                    value={f.v}
                                    onChange={(e) =>
                                        set({
                                            fields: form.fields.map((x, j) =>
                                                j === i
                                                    ? {
                                                          ...x,
                                                          v: e.target.value,
                                                      }
                                                    : x,
                                            ),
                                        })
                                    }
                                />
                                <IconButton
                                    size="sm"
                                    label={t('inbox.panel.cancel')}
                                    icon={<Trash2 />}
                                    onClick={() =>
                                        set({
                                            fields: form.fields.filter(
                                                (_, j) => j !== i,
                                            ),
                                        })
                                    }
                                />
                            </div>
                        ))}
                        <Button
                            size="sm"
                            variant="ghost"
                            leadingIcon={<Plus />}
                            className="self-start"
                            onClick={() =>
                                set({
                                    fields: [...form.fields, { k: '', v: '' }],
                                })
                            }
                        >
                            {t('inbox.customers.add_field')}
                        </Button>
                    </div>
                    <Field
                        label={t('inbox.customers.notes_field')}
                        error={errors.notes}
                    >
                        <Textarea
                            rows={2}
                            value={form.notes}
                            onChange={(e) => set({ notes: e.target.value })}
                        />
                    </Field>
                    <div className="flex gap-2">
                        <Button size="sm" loading={saving} onClick={save}>
                            {t('inbox.panel.save')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditing(false)}
                        >
                            {t('inbox.panel.cancel')}
                        </Button>
                    </div>
                </div>
            ) : (
                <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-3 p-5 text-body-sm">
                    {rows.map(([k, v]) => (
                        <React.Fragment key={k}>
                            <dt className="text-secondary">{k}</dt>
                            <dd className="break-words text-primary">
                                {v || (
                                    <span className="text-tertiary">
                                        {t('inbox.panel.not_set')}
                                    </span>
                                )}
                            </dd>
                        </React.Fragment>
                    ))}
                </dl>
            )}
        </Card>
    );
}

type Activity = {
    at: string;
    kind: 'conversation' | 'order' | 'note';
    node: React.ReactNode;
};

/** Customer profile (Figma 09 Contacts profile 35:33722). */
export default function CustomerShow({
    contact,
    orders,
    conversations,
    notes,
    tags,
}: Props) {
    const t = useT();
    const identities = contact.identities ?? [];
    const contactTags = contact.tags ?? [];
    const setTags = (ids: string[]) =>
        router.put(
            syncContactTags.url(contact.id),
            { tag_ids: ids },
            { preserveScroll: true, preserveState: true },
        );
    const latestConversation = conversations[0] ?? null;
    const counted = orders.filter((o) =>
        ['confirmed', 'packed', 'shipped', 'delivered'].includes(o.status),
    );
    const avg = counted.length
        ? Math.round((contact.total_spent_minor ?? 0) / counted.length / 100) *
          100
        : 0;

    const conversationNode = (c: Conversation) => (
        <Link
            key={c.id}
            href={showConversation.url(c.id)}
            className="flex gap-3 rounded-md p-2 hover:bg-hover"
        >
            <span className="mt-0.5">
                <ChannelLogo channel={channelKind(c.channel_type)} size={20} />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <span className="text-label text-primary">
                        {t(`inbox.channel.${c.channel_type}`)}
                    </span>
                    <StatusPill
                        status={
                            c.status === 'closed'
                                ? 'resolved'
                                : c.ai_mode === 'ai'
                                  ? 'ai'
                                  : 'human'
                        }
                    />
                    <span className="ms-auto text-caption text-tertiary">
                        {c.last_message_at
                            ? formatRelativeShort(c.last_message_at)
                            : ''}
                    </span>
                </div>
                <p className="mt-1 line-clamp-2 rounded-md bg-subtle px-3 py-2 text-body-sm text-secondary">
                    {c.summary ??
                        c.last_message_preview ??
                        t('inbox.list.no_preview')}
                </p>
            </div>
        </Link>
    );

    const noteNode = (n: Note) => (
        <div key={n.id} className="flex gap-3 p-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-warning-subtle text-warning-text">
                <StickyNote className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-label text-primary">
                    {t('inbox.customers.notes')} · {n.author?.name}
                    <span className="ms-auto text-caption text-tertiary">
                        {formatDateTime(n.created_at)}
                    </span>
                </div>
                <p className="mt-1 rounded-md bg-subtle px-3 py-2 text-body-sm whitespace-pre-wrap text-primary">
                    {n.body}
                </p>
            </div>
        </div>
    );

    const activity: Activity[] = [
        ...conversations.map((c) => ({
            at: c.last_message_at ?? c.created_at ?? '',
            kind: 'conversation' as const,
            node: conversationNode(c),
        })),
        ...orders.map((o) => ({
            at: o.created_at ?? '',
            kind: 'order' as const,
            node: <OrderRow key={o.id} o={o} />,
        })),
        ...notes.map((n) => ({
            at: n.created_at,
            kind: 'note' as const,
            node: noteNode(n),
        })),
    ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    const stats: [string, React.ReactNode, string?][] = [
        [
            t('inbox.customers.lifetime'),
            formatBDT(contact.total_spent_minor ?? 0),
        ],
        [
            t('inbox.customers.total_orders'),
            formatNumber(contact.orders_count ?? 0),
        ],
        [t('inbox.customers.avg_order'), formatBDT(avg)],
        [
            t('inbox.customers.delivery_success'),
            contact.delivery_success_rate != null
                ? formatPercent(contact.delivery_success_rate, undefined, {
                      ratio: true,
                  })
                : t('inbox.panel.not_set'),
            contact.delivery_success_rate != null &&
            contact.delivery_success_rate < 0.6
                ? 'text-danger-text'
                : undefined,
        ],
        [
            t('inbox.customers.last_order'),
            orders[0]?.created_at
                ? formatDate(orders[0].created_at, undefined, {
                      withYear: false,
                  })
                : t('inbox.panel.not_set'),
        ],
    ];

    const tabCount = (n: number) => (
        <span className="ms-1 rounded-full bg-subtle px-1.5 text-label-sm text-secondary tabular">
            {formatNumber(n)}
        </span>
    );

    return (
        <>
            <Head title={contact.name} />
            <Card>
                <div className="flex flex-wrap items-start gap-4 p-6">
                    <Avatar
                        name={contact.name}
                        src={contact.avatar_url}
                        size="xl"
                    />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-h3 text-primary">
                                {contact.name}
                            </h1>
                            {contactTags.slice(0, 3).map((tag) => (
                                <span
                                    key={tag.id}
                                    className="inline-flex h-6 items-center rounded-full bg-brand-subtle px-2 text-label-sm text-brand-text"
                                >
                                    {tag.name}
                                </span>
                            ))}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 text-body-sm text-secondary">
                            {contact.phone ? (
                                <span className="font-mono-id">
                                    {contact.phone}
                                </span>
                            ) : null}
                            {contact.district ? (
                                <span>
                                    {[contact.area, contact.district]
                                        .filter(Boolean)
                                        .join(', ')}
                                </span>
                            ) : null}
                            {contact.created_at ? (
                                <span>
                                    {t('inbox.customers.since', {
                                        date: formatDate(contact.created_at),
                                    })}
                                </span>
                            ) : null}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" asChild>
                            <a
                                href={createOrderUrl(
                                    latestConversation,
                                    contact.id,
                                )}
                            >
                                <ShoppingBag />
                                {t('inbox.customers.create_order')}
                            </a>
                        </Button>
                        {latestConversation ? (
                            <Button asChild>
                                <Link
                                    href={showConversation.url(
                                        latestConversation.id,
                                    )}
                                >
                                    <MessageCircle />
                                    {t('inbox.customers.message')}
                                </Link>
                            </Button>
                        ) : null}
                    </div>
                </div>
                <dl className="grid grid-cols-2 border-t border-default sm:grid-cols-3 lg:grid-cols-5">
                    {stats.map(([label, value, tone]) => (
                        <div
                            key={label}
                            className="flex flex-col gap-1 border-default px-6 py-4 not-last:border-e"
                        >
                            <dt className="text-caption text-secondary">
                                {label}
                            </dt>
                            <dd
                                className={cn(
                                    'text-h4 tabular',
                                    tone ?? 'text-primary',
                                )}
                            >
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>
            </Card>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[320px_1fr_320px]">
                <div className="flex flex-col gap-6">
                    <Card title={t('inbox.customers.identities')}>
                        <div className="flex flex-col gap-1 p-3">
                            <p className="px-2 pb-1 text-caption text-secondary">
                                {t('inbox.customers.identities_hint', {
                                    count: formatNumber(identities.length),
                                })}
                            </p>
                            {identities.map((i) => (
                                <div
                                    key={i.id}
                                    className="flex items-center gap-3 rounded-md px-2 py-2"
                                >
                                    <ChannelLogo
                                        channel={channelKind(i.channel_type)}
                                        size={28}
                                        plate
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate text-label text-primary">
                                            {i.username ?? contact.name}
                                        </div>
                                        <div className="truncate font-mono-id text-caption text-secondary">
                                            {i.channel_name ??
                                                t(
                                                    `inbox.channel.${i.channel_type}`,
                                                )}{' '}
                                            · ••••{i.external_user_id.slice(-4)}
                                        </div>
                                    </div>
                                    {i.last_inbound_at ? (
                                        <span className="text-caption text-tertiary">
                                            {formatRelativeShort(
                                                i.last_inbound_at,
                                            )}
                                        </span>
                                    ) : null}
                                </div>
                            ))}
                        </div>
                    </Card>
                    <InfoCard contact={contact} />
                    <Card title={t('inbox.customers.tags_stage')}>
                        <div className="flex flex-col gap-4 p-5">
                            <div className="flex flex-wrap gap-1.5">
                                <TagChips
                                    tags={contactTags}
                                    onRemove={(id) =>
                                        setTags(
                                            contactTags
                                                .filter((x) => x.id !== id)
                                                .map((x) => x.id),
                                        )
                                    }
                                />
                                <TagPicker
                                    all={tags}
                                    selected={contactTags}
                                    onChange={setTags}
                                />
                            </div>
                            <Field label={t('inbox.panel.lead_stage')}>
                                <Select
                                    value={contact.lead_stage ?? 'new'}
                                    onValueChange={(v) =>
                                        router.patch(
                                            update.url(contact.id),
                                            { lead_stage: v },
                                            {
                                                preserveScroll: true,
                                                preserveState: true,
                                            },
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {ALL_STAGES.map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {t(`inbox.lead_stage.${s}`)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>
                    </Card>
                </div>

                <Card className="min-w-0">
                    <Tabs defaultValue="all" className="gap-0">
                        <TabsList className="px-5 pt-2">
                            <TabsTrigger value="all">
                                {t('inbox.customers.activity')}
                                {tabCount(activity.length)}
                            </TabsTrigger>
                            <TabsTrigger value="conversations">
                                {t('inbox.customers.conversations')}
                                {tabCount(conversations.length)}
                            </TabsTrigger>
                            <TabsTrigger value="orders">
                                {t('inbox.customers.orders')}
                                {tabCount(orders.length)}
                            </TabsTrigger>
                            <TabsTrigger value="notes">
                                {t('inbox.customers.notes')}
                                {tabCount(notes.length)}
                            </TabsTrigger>
                        </TabsList>
                        <div className="p-4">
                            {latestConversation?.summary ? (
                                <div className="mb-4 rounded-md bg-accent-subtle/60 p-4">
                                    <div className="mb-1 flex items-center gap-1.5 text-label text-accent-text">
                                        <Sparkles className="size-4" />
                                        {t('inbox.panel.summary')}
                                    </div>
                                    <p className="text-body-sm text-primary">
                                        {latestConversation.summary}
                                    </p>
                                </div>
                            ) : null}
                            <TabsContent
                                value="all"
                                className="mt-0 flex flex-col gap-1"
                            >
                                {activity.length === 0 ? (
                                    <EmptyState
                                        size="sm"
                                        icon={<MessageCircle />}
                                        title={t(
                                            'inbox.customers.no_conversations',
                                        )}
                                    />
                                ) : (
                                    activity.map((a) => a.node)
                                )}
                            </TabsContent>
                            <TabsContent
                                value="conversations"
                                className="mt-0 flex flex-col gap-1"
                            >
                                {conversations.length === 0 ? (
                                    <EmptyState
                                        size="sm"
                                        icon={<MessageCircle />}
                                        title={t(
                                            'inbox.customers.no_conversations',
                                        )}
                                    />
                                ) : (
                                    conversations.map(conversationNode)
                                )}
                            </TabsContent>
                            <TabsContent
                                value="orders"
                                className="mt-0 flex flex-col gap-1"
                            >
                                {orders.length === 0 ? (
                                    <EmptyState
                                        size="sm"
                                        icon={<ShoppingBag />}
                                        title={t('inbox.panel.no_orders')}
                                    />
                                ) : (
                                    orders.map((o) => (
                                        <OrderRow key={o.id} o={o} />
                                    ))
                                )}
                            </TabsContent>
                            <TabsContent
                                value="notes"
                                className="mt-0 flex flex-col gap-1"
                            >
                                {notes.length === 0 ? (
                                    <EmptyState
                                        size="sm"
                                        icon={<StickyNote />}
                                        title={t('inbox.panel.no_notes')}
                                    />
                                ) : (
                                    notes.map(noteNode)
                                )}
                            </TabsContent>
                        </div>
                    </Tabs>
                </Card>

                <div className="flex flex-col gap-6">
                    <Card title={t('inbox.customers.delivery_risk')}>
                        <div className="p-4">
                            <CourierRiskCard contact={contact} />
                        </div>
                    </Card>
                    <Card title={t('inbox.customers.purchase_history')}>
                        <div className="flex flex-col p-3">
                            {orders.length === 0 ? (
                                <p className="px-2 py-3 text-caption text-tertiary">
                                    {t('inbox.panel.no_orders')}
                                </p>
                            ) : (
                                orders
                                    .slice(0, 8)
                                    .map((o) => <OrderRow key={o.id} o={o} />)
                            )}
                        </div>
                    </Card>
                </div>
            </div>
        </>
    );
}

CustomerShow.layout = (props: Props) => ({
    breadcrumbs: [
        {
            label: translate('inbox.customers.title'),
            href: customersIndex.url(),
        },
        { label: props.contact.name },
    ],
    content: 'wide',
});
