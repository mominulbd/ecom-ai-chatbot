import { useLocale } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { withEmail } from './site';

export type LegalSection = {
    id: string;
    title: string;
    paragraphs?: string[];
    list?: string[];
    steps?: string[];
    /** Paragraphs rendered after the list / steps. */
    note?: string[];
};

export function LegalSectionBlock({
    section: s,
    index,
    email,
    className,
}: {
    section: LegalSection;
    index: number;
    email: string;
    className?: string;
}) {
    const locale = useLocale();

    return (
        <section id={s.id} className={cn('scroll-mt-24', className)}>
            <h2 className="text-h3 text-primary">
                {formatNumber(index + 1, locale)}. {s.title}
            </h2>
            <div className="mt-3 flex flex-col gap-3 text-body-lg text-secondary">
                {(s.paragraphs ?? []).map((p, i) => (
                    <p key={`p${i}`}>{withEmail(p, email)}</p>
                ))}
                {s.steps ? <LegalSteps steps={s.steps} email={email} /> : null}
                {s.list ? (
                    <ul className="flex flex-col gap-2">
                        {s.list.map((item, i) => (
                            <li key={i} className="flex gap-3">
                                <span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-brand" />
                                <span>{withEmail(item, email)}</span>
                            </li>
                        ))}
                    </ul>
                ) : null}
                {(s.note ?? []).map((p, i) => (
                    <p key={`n${i}`}>{withEmail(p, email)}</p>
                ))}
            </div>
        </section>
    );
}

export function LegalSteps({
    steps,
    email,
}: {
    steps: string[];
    email: string;
}) {
    const locale = useLocale();

    return (
        <ol className="flex flex-col gap-2.5">
            {steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                    <span className="w-4 shrink-0 text-body text-tertiary tabular-nums">
                        {formatNumber(i + 1, locale)}.
                    </span>
                    <span>{withEmail(step, email)}</span>
                </li>
            ))}
        </ol>
    );
}
