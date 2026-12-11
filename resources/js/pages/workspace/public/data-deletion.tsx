import { Head } from '@inertiajs/react';
import { CheckCircle2, Info, Trash2 } from 'lucide-react';
import { Badge, Card, ChannelLogo } from '@/components/ui';
import { DeletionLookupForm } from '@/components/workspace/public/deletion-lookup';
import { LegalSteps } from '@/components/workspace/public/legal';
import type { LegalSection } from '@/components/workspace/public/legal';
import {
    LegalBreadcrumb,
    PublicShell,
    withEmail,
} from '@/components/workspace/public/site';
import { useLocale, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';

type Props = {
    sections: LegalSection[];
    support_email: string;
    status_url: string;
    last_updated: string;
};

/** Which legacy section feeds each method card, and its Figma time badge. */
const METHODS = [
    { id: 'facebook-users', minutes: 2, facebookPath: true },
    { id: 'merchants', minutes: 1 },
    { id: 'by-email', email: true },
] as const;

/**
 * Data deletion instructions (Meta App Review "Data Deletion Instructions URL") —
 * Figma 00 Public Site · Data deletion / Instructions (Light BN 33:99340, Dark 33:99608, EN 33:99665, Mobile 33:99688).
 * The text is the legacy legal copy; the layout follows Figma: method cards on the left, lookup + "what's deleted" on the right.
 */
export default function DataDeletion({
    sections,
    support_email,
    status_url,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const byId = Object.fromEntries(sections.map((s) => [s.id, s]));
    const deleted = byId['what-is-deleted'];
    const records = byId['business-records'];
    const title = t('workspace.public.data_deletion.title');

    return (
        <PublicShell supportEmail={support_email}>
            <Head title={title} />

            <header className="border-b border-subtle bg-surface">
                <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-4 pt-14 pb-10 sm:px-6 lg:px-20">
                    <LegalBreadcrumb
                        current={t('workspace.public.data_deletion.breadcrumb')}
                    />
                    <h1 className="flex items-center gap-3 text-h1 text-primary">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-danger-subtle text-danger-text">
                            <Trash2 className="size-[22px]" aria-hidden />
                        </span>
                        {title}
                    </h1>
                    <p className="max-w-[880px] text-body-lg text-secondary">
                        {withEmail(
                            t('workspace.public.data_deletion.intro'),
                            support_email,
                        )}
                    </p>
                </div>
            </header>

            <div className="mx-auto grid w-full max-w-[1440px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,768px)_minmax(0,480px)] lg:justify-between lg:px-20">
                <section
                    aria-label={t(
                        'workspace.public.data_deletion.methods_label',
                    )}
                    className="flex min-w-0 flex-col gap-5"
                >
                    {METHODS.map((m, i) => {
                        const s = byId[m.id];

                        if (!s) {
                            return null;
                        }

                        return (
                            <Card
                                key={m.id}
                                elevation="xs"
                                className="flex flex-col gap-4 p-6"
                            >
                                <div className="flex items-start gap-3">
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-label-lg text-on-brand">
                                        {formatNumber(i + 1, locale)}
                                    </span>
                                    <h2 className="flex-1 text-h4 text-primary">
                                        {s.title}
                                    </h2>
                                    <Badge tone="neutral">
                                        {'email' in m
                                            ? t(
                                                  'workspace.public.data_deletion.email_badge',
                                              )
                                            : t(
                                                  'workspace.public.data_deletion.minutes',
                                                  {
                                                      count: m.minutes,
                                                  },
                                              )}
                                    </Badge>
                                </div>
                                <div className="flex flex-col gap-3 text-body text-secondary">
                                    {(s.paragraphs ?? []).map((p, j) => (
                                        <p key={j}>
                                            {withEmail(p, support_email)}
                                        </p>
                                    ))}
                                    {s.steps ? (
                                        <LegalSteps
                                            steps={s.steps}
                                            email={support_email}
                                        />
                                    ) : null}
                                </div>
                                {'facebookPath' in m ? (
                                    <p className="flex items-center gap-2 rounded-md bg-subtle px-3 py-3 text-body-sm text-secondary">
                                        <ChannelLogo
                                            channel="facebook"
                                            size={24}
                                        />
                                        {t(
                                            'workspace.public.data_deletion.fb_path',
                                        )}
                                    </p>
                                ) : null}
                            </Card>
                        );
                    })}
                    {records ? (
                        <Card
                            elevation="xs"
                            className="flex flex-col gap-2 p-6"
                        >
                            <h2 className="text-h4 text-primary">
                                {records.title}
                            </h2>
                            {(records.paragraphs ?? []).map((p, j) => (
                                <p key={j} className="text-body text-secondary">
                                    {withEmail(p, support_email)}
                                </p>
                            ))}
                        </Card>
                    ) : null}
                </section>

                <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
                    <Card elevation="raised" className="p-7">
                        <DeletionLookupForm statusUrl={status_url} />
                    </Card>
                    {deleted ? (
                        <Card
                            elevation="xs"
                            className="flex flex-col gap-3 p-5"
                        >
                            <h2 className="text-title text-primary">
                                {t(
                                    'workspace.public.data_deletion.what_deleted',
                                )}
                            </h2>
                            <ul className="flex flex-col gap-2.5">
                                {(deleted.list ?? []).map((item) => (
                                    <li
                                        key={item}
                                        className="flex gap-2.5 text-body text-secondary"
                                    >
                                        <CheckCircle2
                                            className="mt-1 size-4 shrink-0 text-success"
                                            aria-hidden
                                        />
                                        {withEmail(item, support_email)}
                                    </li>
                                ))}
                                {(deleted.note ?? []).map((item) => (
                                    <li
                                        key={item}
                                        className="flex gap-2.5 text-body text-secondary"
                                    >
                                        <Info
                                            className="mt-1 size-4 shrink-0 text-tertiary"
                                            aria-hidden
                                        />
                                        {withEmail(item, support_email)}
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    ) : null}
                    <p className="flex gap-2.5 rounded-lg bg-brand-subtle p-4 text-body-sm text-brand-text">
                        <Info
                            className="mt-0.5 size-[18px] shrink-0"
                            aria-hidden
                        />
                        <span>
                            {t(
                                'workspace.public.data_deletion.status_url_note',
                                { url: status_url },
                            )}
                        </span>
                    </p>
                </aside>
            </div>
        </PublicShell>
    );
}
