import { Head, Link } from '@inertiajs/react';
import { UserX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChannelLogo } from '@/components/ui/channel-icon';
import { t as translate, useT } from '@/i18n';
import channelRoutes from '@/routes/channels';

/** Instagram connect failure (Figma 41:60992 personal account, generic error). Success redirects to the overview. */
export default function ConnectInstagram({
    error,
}: {
    error: { code: string; message: string } | null;
}) {
    const t = useT();
    const personal = error?.code === 'INSTAGRAM_PERSONAL_ACCOUNT';
    return (
        <>
            <Head title={t('channels.connect.instagram.title')} />
            <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 px-4 py-8">
                <div className="flex items-center gap-3">
                    <ChannelLogo channel="instagram" size={40} />
                    <h1 className="text-h2 text-primary">
                        {t('channels.connect.instagram.title')}
                    </h1>
                </div>
                <Card className="flex flex-col gap-4 p-6">
                    {personal ? (
                        <div className="flex flex-col items-start gap-3">
                            <span className="flex size-12 items-center justify-center rounded-full bg-warning-subtle text-warning-text">
                                <UserX aria-hidden className="size-6" />
                            </span>
                            <h2 className="text-h3 text-primary">
                                {t('channels.connect.instagram.personal_title')}
                            </h2>
                            <p className="text-body text-secondary">
                                {t('channels.connect.instagram.personal_body')}
                            </p>
                        </div>
                    ) : (
                        <Alert
                            type="error"
                            title={t('channels.connect.instagram.failed')}
                            description={error?.message}
                        />
                    )}
                    <div className="flex gap-2">
                        <Button asChild>
                            <a href={channelRoutes.instagram.connect().url}>
                                {t('channels.connect.instagram.retry')}
                            </a>
                        </Button>
                        <Button variant="secondary" asChild>
                            <Link href={channelRoutes.index().url}>
                                {t('channels.connect.instagram.back')}
                            </Link>
                        </Button>
                    </div>
                </Card>
            </div>
        </>
    );
}

ConnectInstagram.layout = () => ({
    breadcrumbs: [
        { label: translate('channels.title'), href: channelRoutes.index().url },
        { label: translate('channels.connect.instagram.title'), href: '#' },
    ],
});
