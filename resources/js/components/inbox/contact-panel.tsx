import { Link, router } from '@inertiajs/react';
import { Bot, Link2, ShoppingBag, Sparkles, UserRound } from 'lucide-react';
import * as React from 'react';
import {
    Avatar,
    Button,
    ChannelLogo,
    EmptyState,
    OrderStatusChip,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@/components/ui';
import type { OrderStatus } from '@/components/ui';
import { useT } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatNumber,
    formatPercent,
    formatRelativeShort,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    create as createOrder,
    show as showOrder,
} from '@/routes/commerce/orders';
import { tags as syncConversationTags } from '@/routes/inbox/conversations';
import {
    show as showCustomer,
    update as updateCustomer,
} from '@/routes/inbox/customers';
import { CourierRiskCard } from './courier-slot';
import { TagChips, TagPicker } from './tag-picker';
import type { Contact, ContactOrder, Conversation, Tag } from './types';
import { channelKind, handoffReasonLabel } from './utils';

export const LEAD_STAGES = [
    'new',
    'interested',
    'negotiating',
    'ordered',
    'repeat',
] as const;

export function createOrderUrl(
    conversation: { id: string } | null,
    contactId: string | null | undefined,
): string {
    const query: Record<string, string> = {};

    if (conversation) {
        query.conversation = conversation.id;
    }

    if (contactId) {
        query.contact = contactId;
    }

    return createOrder.url({ query });
}

export function LeadStageSegmented({
    contact,
    compact,
}: {
    contact: Contact;
    compact?: boolean;
}) {
    const t = useT();
    const [stage, setStage] = React.useState(contact.lead_stage);

    React.useEffect(() => setStage(contact.lead_stage), [contact.lead_stage]);

    return (
        <div
            className={cn(
                'grid gap-0.5 rounded-md bg-subtle p-0.5',
                compact ? 'grid-cols-5' : 'grid-cols-5',
            )}
            role="radiogroup"
            aria-label={t('inbox.panel.lead_stage')}
        >
            {LEAD_STAGES.map((s) => (
                <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={stage === s}
                    onClick={() => {
                        setStage(s);
                        router.patch(
                            updateCustomer.url(contact.id),
                            { lead_stage: s },
                            { preserveScroll: true, preserveState: true },
                        );
                    }}
                    className={cn(
                        'h-7 truncate rounded-sm px-1 text-label-sm',
                        stage === s
                            ? 'bg-surface text-brand-text shadow-xs'
                            : 'text-secondary hover:text-primary',
                    )}
                >
                    {t(`inbox.lead_stage.${s}`)}
                </button>
            ))}
        </div>
    );
}

export function OrderRow({ o }: { o: ContactOrder }) {
    return (
        <Link
            href={showOrder.url(o.id)}
            className="flex items-center gap-3 rounded-md px-1 py-2 hover:bg-hover"
        >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-subtle text-secondary">
                <ShoppingBag className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <span className="font-mono-id text-label text-primary">
                        #{o.number}
                    </span>
                    <OrderStatusChip status={o.status as OrderStatus} />
                </div>
                <div className="truncate text-caption text-secondary">
                    {o.items_summary ? `${o.items_summary} · ` : ''}
                    {o.created_at
                        ? formatDate(o.created_at, undefined, {
                              withYear: false,
                          })
                        : ''}
                </div>
            </div>
            <span className="text-label text-primary tabular">
                {o.total_formatted ?? formatBDT(o.total_minor)}
            </span>
        </Link>
    );
}

function Stat({
    label,
    value,
    tone,
}: {
    label: string;
    value: React.ReactNode;
    tone?: 'danger';
}) {
    return (
        <div className="flex flex-col gap-1 rounded-md bg-subtle px-2.5 py-2">
            <span className="truncate text-caption text-secondary">
                {label}
            </span>
            <span
                className={cn(
                    'truncate text-title tabular',
                    tone === 'danger' ? 'text-danger-text' : 'text-primary',
                )}
            >
                {value}
            </span>
        </div>
    );
}

function Section({
    title,
    action,
    children,
}: {
    title: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="flex flex-col gap-2.5 border-t border-subtle px-5 py-4">
            <div className="flex items-center justify-between">
                <h3 className="text-label text-secondary">{title}</h3>
                {action}
            </div>
            {children}
        </section>
    );
}

/** Right contact panel (Figma 04 Inbox, 312 px): customer, orders and AI info tabs. */
export function ContactPanel({
    conversation,
    contact,
    orders,
    allTags,
}: {
    conversation: Conversation;
    contact: Contact | null;
    orders: ContactOrder[];
    allTags: Tag[];
}) {
    const t = useT();

    if (!contact) {
        return (
            <EmptyState
                size="sm"
                icon={<UserRound />}
                title={t('inbox.panel.customer')}
            />
        );
    }

    const convTags = conversation.tags ?? [];
    const setTags = (ids: string[]) =>
        router.put(
            syncConversationTags.url(conversation.id),
            { tag_ids: ids },
            { preserveScroll: true, preserveState: true },
        );
    const fields = Object.entries(contact.custom_fields ?? {}).filter(
        ([, v]) => v,
    );
    const identities = contact.identities ?? [];

    return (
        <Tabs
            defaultValue="customer"
            className="flex h-full min-h-0 flex-col gap-0"
        >
            <TabsList className="shrink-0 px-5 pt-2">
                <TabsTrigger value="customer">
                    {t('inbox.panel.customer')}
                </TabsTrigger>
                <TabsTrigger value="orders">
                    {t('inbox.panel.orders')}
                </TabsTrigger>
                <TabsTrigger value="ai">{t('inbox.panel.ai_info')}</TabsTrigger>
            </TabsList>
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
                <TabsContent value="customer" className="mt-0">
                    <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
                        <div className="flex items-start gap-3">
                            <Avatar
                                name={contact.name}
                                src={contact.avatar_url}
                                size="lg"
                                channel={channelKind(conversation.channel_type)}
                            />
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-title text-primary">
                                    {contact.name}
                                </div>
                                {contact.phone ? (
                                    <div className="text-body-sm text-secondary tabular">
                                        {contact.phone}
                                    </div>
                                ) : null}
                                <div className="text-caption text-tertiary">
                                    {[
                                        [contact.area, contact.district]
                                            .filter(Boolean)
                                            .join(', '),
                                        contact.created_at
                                            ? t('inbox.panel.since', {
                                                  date: formatDate(
                                                      contact.created_at,
                                                  ),
                                              })
                                            : null,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </div>
                            </div>
                        </div>
                        {identities.length > 1 ? (
                            <div className="flex items-center gap-2 rounded-md border border-default px-3 py-2 text-label-sm text-secondary">
                                <span className="flex gap-1">
                                    {identities.map((i) => (
                                        <ChannelLogo
                                            key={i.id}
                                            channel={channelKind(
                                                i.channel_type,
                                            )}
                                            size={14}
                                        />
                                    ))}
                                </span>
                                <span className="flex-1 truncate">
                                    {t('inbox.panel.merged', {
                                        count: formatNumber(identities.length),
                                    })}
                                </span>
                                <Link2 className="size-3.5" />
                            </div>
                        ) : null}
                        <div className="grid grid-cols-2 gap-2">
                            <Button asChild size="sm">
                                <a
                                    href={createOrderUrl(
                                        conversation,
                                        contact.id,
                                    )}
                                >
                                    <ShoppingBag />
                                    {t('inbox.panel.create_order')}
                                </a>
                            </Button>
                            <Button asChild size="sm" variant="secondary">
                                <Link href={showCustomer.url(contact.id)}>
                                    <UserRound />
                                    {t('inbox.panel.profile')}
                                </Link>
                            </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <Stat
                                label={t('inbox.panel.total_spent')}
                                value={formatBDT(
                                    contact.total_spent_minor ?? 0,
                                )}
                            />
                            <Stat
                                label={t('inbox.panel.orders_count')}
                                value={formatNumber(contact.orders_count ?? 0)}
                            />
                            <Stat
                                label={t('inbox.panel.refused')}
                                value={formatNumber(
                                    contact.returned_count ?? 0,
                                )}
                                tone={
                                    (contact.returned_count ?? 0) > 0
                                        ? 'danger'
                                        : undefined
                                }
                            />
                        </div>
                    </div>
                    <Section title={t('inbox.panel.lead_stage')}>
                        <LeadStageSegmented contact={contact} />
                    </Section>
                    <Section title={t('inbox.panel.fraud')}>
                        <CourierRiskCard contact={contact} />
                    </Section>
                    <Section title={t('inbox.panel.tags')}>
                        <div className="flex flex-wrap gap-1.5">
                            <TagChips
                                tags={convTags}
                                onRemove={(id) =>
                                    setTags(
                                        convTags
                                            .filter((x) => x.id !== id)
                                            .map((x) => x.id),
                                    )
                                }
                            />
                            <TagPicker
                                all={allTags}
                                selected={convTags}
                                onChange={setTags}
                            />
                        </div>
                    </Section>
                    <Section
                        title={t('inbox.panel.custom_fields')}
                        action={
                            <Link
                                href={showCustomer.url(contact.id)}
                                className="text-label-sm text-link hover:underline"
                            >
                                {t('inbox.panel.edit')}
                            </Link>
                        }
                    >
                        {fields.length === 0 ? (
                            <p className="text-caption text-tertiary">
                                {t('inbox.panel.no_fields')}
                            </p>
                        ) : (
                            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-body-sm">
                                {fields.map(([k, v]) => (
                                    <React.Fragment key={k}>
                                        <dt className="text-secondary">{k}</dt>
                                        <dd className="truncate text-end text-primary">
                                            {v}
                                        </dd>
                                    </React.Fragment>
                                ))}
                            </dl>
                        )}
                    </Section>
                    <Section
                        title={t('inbox.panel.order_history', {
                            count: formatNumber(orders.length),
                        })}
                        action={
                            orders.length > 0 ? (
                                <Link
                                    href={showCustomer.url(contact.id)}
                                    className="text-label-sm text-link hover:underline"
                                >
                                    {t('inbox.panel.see_all')}
                                </Link>
                            ) : null
                        }
                    >
                        {orders.length === 0 ? (
                            <p className="text-caption text-tertiary">
                                {t('inbox.panel.no_orders')}
                            </p>
                        ) : (
                            orders
                                .slice(0, 3)
                                .map((o) => <OrderRow key={o.id} o={o} />)
                        )}
                    </Section>
                </TabsContent>
                <TabsContent value="orders" className="mt-0 px-4 py-3">
                    {orders.length === 0 ? (
                        <EmptyState
                            size="sm"
                            icon={<ShoppingBag />}
                            title={t('inbox.panel.no_orders')}
                            actions={
                                <Button asChild size="sm">
                                    <a
                                        href={createOrderUrl(
                                            conversation,
                                            contact.id,
                                        )}
                                    >
                                        {t('inbox.panel.create_order')}
                                    </a>
                                </Button>
                            }
                        />
                    ) : (
                        <>
                            <div className="mb-2 flex items-center justify-between px-1 text-caption text-secondary">
                                <span>{t('inbox.panel.success_rate')}</span>
                                <span className="text-label text-primary">
                                    {contact.delivery_success_rate != null
                                        ? formatPercent(
                                              contact.delivery_success_rate,
                                              undefined,
                                              { ratio: true },
                                          )
                                        : t('inbox.panel.not_set')}
                                </span>
                            </div>
                            {orders.map((o) => (
                                <OrderRow key={o.id} o={o} />
                            ))}
                        </>
                    )}
                </TabsContent>
                <TabsContent
                    value="ai"
                    className="mt-0 flex flex-col gap-4 px-5 py-4"
                >
                    <div className="flex flex-col gap-1">
                        <span className="text-label text-secondary">
                            {t('inbox.panel.ai_status')}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-body text-primary">
                            <Bot className="size-4 text-accent" />
                            {conversation.ai_mode === 'ai'
                                ? t('inbox.thread.ai_agent')
                                : t('inbox.thread.human')}
                        </span>
                    </div>
                    {conversation.handoff_reason ? (
                        <div className="flex flex-col gap-1">
                            <span className="text-label text-secondary">
                                {t('inbox.panel.handoff_reason')}
                            </span>
                            <span className="text-body text-primary">
                                {handoffReasonLabel(
                                    t,
                                    conversation.handoff_reason,
                                )}
                            </span>
                            {conversation.handoff_at ? (
                                <span className="text-caption text-tertiary">
                                    {formatRelativeShort(
                                        conversation.handoff_at,
                                    )}
                                </span>
                            ) : null}
                        </div>
                    ) : null}
                    <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1 text-label text-secondary">
                            <Sparkles className="size-3.5 text-accent" />
                            {t('inbox.panel.summary')}
                        </span>
                        <p className="text-body whitespace-pre-wrap text-primary">
                            {conversation.handoff_summary ??
                                conversation.summary ??
                                t('inbox.panel.no_summary')}
                        </p>
                    </div>
                    {identities.length > 0 ? (
                        <div className="flex flex-col gap-1.5">
                            <span className="text-label text-secondary">
                                {t('inbox.panel.identities')}
                            </span>
                            {identities.map((i) => (
                                <div
                                    key={i.id}
                                    className="flex items-center gap-2 text-body-sm"
                                >
                                    <ChannelLogo
                                        channel={channelKind(i.channel_type)}
                                        size={16}
                                    />
                                    <span className="min-w-0 flex-1 truncate text-primary">
                                        {i.username ??
                                            i.channel_name ??
                                            i.external_user_id}
                                    </span>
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
                    ) : null}
                </TabsContent>
            </div>
        </Tabs>
    );
}
