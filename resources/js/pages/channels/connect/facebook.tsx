import { Head, Link, useForm } from '@inertiajs/react';
import { CircleCheck, Instagram, TriangleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChannelLogo } from '@/components/ui/channel-icon';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Stepper } from '@/components/ui/stepper';
import { Switch } from '@/components/ui/switch';
import { t as translate, useT } from '@/i18n';
import { cn } from '@/lib/utils';
import channelRoutes from '@/routes/channels';

type PageOption = {
    id: string;
    name: string;
    category: string | null;
    picture_url: string | null;
    instagram: { ig_user_id: string; username: string } | null;
    already_connected: boolean;
    connected_elsewhere: boolean;
    missing_permissions: string[];
};

type Props = {
    session: string | null;
    pages: PageOption[];
    missing_permissions: string[];
    error: { code: string; message: string } | null;
};

/** Facebook page picker (Figma 41:1260), missing permission (41:1575) and failure states. */
export default function ConnectFacebook({
    session,
    pages,
    missing_permissions,
    error,
}: Props) {
    const t = useT();
    const selectable = pages.filter(
        (p) =>
            !p.connected_elsewhere &&
            !p.missing_permissions.includes('page_access_token'),
    );
    const form = useForm({
        session: session ?? '',
        page_ids: selectable
            .filter((p) => !p.already_connected)
            .map((p) => p.id),
        enable_comments: true,
    });
    const toggle = (id: string, on: boolean) =>
        form.setData(
            'page_ids',
            on
                ? [...form.data.page_ids, id]
                : form.data.page_ids.filter((x) => x !== id),
        );

    return (
        <>
            <Head title={t('channels.connect.facebook.title')} />
            <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 py-8">
                <div className="flex items-center gap-3">
                    <ChannelLogo channel="facebook" size={40} />
                    <h1 className="text-h2 text-primary">
                        {t('channels.connect.facebook.title')}
                    </h1>
                </div>
                <Stepper
                    steps={[
                        {
                            title: t('channels.connect.facebook.steps.login'),
                            status: 'complete',
                        },
                        {
                            title: t('channels.connect.facebook.steps.pages'),
                            status: 'current',
                        },
                        {
                            title: t('channels.connect.facebook.steps.done'),
                            status: 'upcoming',
                        },
                    ]}
                />

                {error ? (
                    <Card className="flex flex-col gap-4 p-6">
                        <Alert
                            type="error"
                            title={t('channels.connect.facebook.failed')}
                            description={error.message}
                        />
                        <div className="flex gap-2">
                            <Button asChild>
                                <a href={channelRoutes.facebook.connect().url}>
                                    {t('channels.connect.facebook.retry')}
                                </a>
                            </Button>
                            <Button variant="secondary" asChild>
                                <Link href={channelRoutes.index().url}>
                                    {t('channels.connect.instagram.back')}
                                </Link>
                            </Button>
                        </div>
                    </Card>
                ) : pages.length === 0 ? (
                    <EmptyState
                        icon={<TriangleAlert />}
                        tone="warning"
                        title={t('channels.connect.facebook.no_pages')}
                        description={t(
                            'channels.connect.facebook.no_pages_body',
                        )}
                        actions={
                            <Button asChild>
                                <a href={channelRoutes.facebook.connect().url}>
                                    {t('channels.connect.facebook.retry')}
                                </a>
                            </Button>
                        }
                    />
                ) : (
                    <form
                        className="flex flex-col gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post(channelRoutes.facebook.pages().url);
                        }}
                    >
                        {missing_permissions.length > 0 ? (
                            <Alert
                                type="warning"
                                title={t(
                                    'channels.connect.facebook.missing_title',
                                )}
                                description={t(
                                    'channels.connect.facebook.missing_body',
                                    { list: missing_permissions.join(', ') },
                                )}
                                action={
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        asChild
                                    >
                                        <a
                                            href={
                                                channelRoutes.facebook.connect()
                                                    .url
                                            }
                                        >
                                            {t(
                                                'channels.connect.facebook.retry',
                                            )}
                                        </a>
                                    </Button>
                                }
                            />
                        ) : null}
                        <div>
                            <h2 className="text-h3 text-primary">
                                {t('channels.connect.facebook.pick_title')}
                            </h2>
                            <p className="text-body-sm text-secondary">
                                {t('channels.connect.facebook.pick_body')}
                            </p>
                        </div>
                        <ul className="flex flex-col divide-y divide-default overflow-hidden rounded-lg border border-default bg-surface">
                            {pages.map((p) => {
                                const disabled = !selectable.includes(p);
                                const checked = form.data.page_ids.includes(
                                    p.id,
                                );
                                return (
                                    <li key={p.id}>
                                        <label
                                            className={cn(
                                                'flex items-center gap-3 px-4 py-3',
                                                disabled
                                                    ? 'opacity-60'
                                                    : 'cursor-pointer hover:bg-hover',
                                            )}
                                        >
                                            <Checkbox
                                                checked={checked}
                                                disabled={disabled}
                                                onCheckedChange={(v) =>
                                                    toggle(p.id, v === true)
                                                }
                                            />
                                            <Avatar
                                                name={p.name}
                                                src={p.picture_url ?? undefined}
                                                size="md"
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-label-lg text-primary">
                                                    {p.name}
                                                </span>
                                                <span className="flex flex-wrap items-center gap-2 text-body-sm text-secondary">
                                                    {p.category}
                                                    {p.instagram ? (
                                                        <span className="inline-flex items-center gap-1">
                                                            <Instagram
                                                                aria-hidden
                                                                className="size-3.5"
                                                            />
                                                            {t(
                                                                'channels.connect.facebook.linked_instagram',
                                                                {
                                                                    username:
                                                                        p
                                                                            .instagram
                                                                            .username,
                                                                },
                                                            )}
                                                        </span>
                                                    ) : null}
                                                </span>
                                                {p.missing_permissions.length >
                                                0 ? (
                                                    <span className="block text-caption text-warning-text">
                                                        {p.missing_permissions.join(
                                                            ', ',
                                                        )}
                                                    </span>
                                                ) : null}
                                            </span>
                                            {p.already_connected ? (
                                                <Badge
                                                    tone="success"
                                                    size="sm"
                                                    icon={<CircleCheck />}
                                                >
                                                    {t(
                                                        'channels.connect.facebook.already',
                                                    )}
                                                </Badge>
                                            ) : null}
                                            {p.connected_elsewhere ? (
                                                <Badge tone="warning" size="sm">
                                                    {t(
                                                        'channels.connect.facebook.elsewhere',
                                                    )}
                                                </Badge>
                                            ) : null}
                                        </label>
                                    </li>
                                );
                            })}
                        </ul>
                        {form.errors.page_ids ? (
                            <p className="text-body-sm text-danger-text">
                                {form.errors.page_ids}
                            </p>
                        ) : null}
                        <Switch
                            checked={form.data.enable_comments}
                            onCheckedChange={(v) =>
                                form.setData('enable_comments', v)
                            }
                            label={t('channels.connect.facebook.comments')}
                        />
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="secondary" asChild>
                                <Link href={channelRoutes.index().url}>
                                    {t('core.common.cancel')}
                                </Link>
                            </Button>
                            <Button
                                type="submit"
                                loading={form.processing}
                                disabled={form.data.page_ids.length === 0}
                            >
                                {t('channels.connect.facebook.submit', {
                                    count: form.data.page_ids.length,
                                })}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </>
    );
}

ConnectFacebook.layout = () => ({
    breadcrumbs: [
        { label: translate('channels.title'), href: channelRoutes.index().url },
        { label: translate('channels.connect.facebook.title'), href: '#' },
    ],
});
