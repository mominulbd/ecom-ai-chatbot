import { Info, PlayCircle } from 'lucide-react';
import type * as React from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { useT } from '@/i18n';

/**
 * Settings page header (Figma 15): H1 + description + actions, then an info banner with the
 * "watch video" link (bg/info-subtle, radius 12).
 */
export function SettingsPageHeader({
    title,
    description,
    actions,
    info,
    videoHref,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    info?: React.ReactNode;
    videoHref?: string | null;
}) {
    const t = useT();

    return (
        <>
            <PageHeader
                title={title}
                description={description}
                actions={actions}
            />
            {info ? (
                <div className="flex flex-col gap-2 rounded-lg bg-info-subtle px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                        <Info
                            className="mt-0.5 size-4 shrink-0 text-info"
                            aria-hidden
                        />
                        <p className="text-body-sm text-primary">{info}</p>
                    </div>
                    {videoHref ? (
                        <a
                            href={videoHref}
                            className="inline-flex shrink-0 items-center gap-1 ps-7 text-label text-link hover:underline sm:ps-0"
                        >
                            <PlayCircle className="size-4" aria-hidden />
                            {t('workspace.settings.watch_video')}
                        </a>
                    ) : null}
                </div>
            ) : null}
        </>
    );
}
