import { Search, ShieldCheck } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * Plain GET form (works without JavaScript) that opens `<statusUrl>?code=…` — CHANNELS'
 * `data-deletion.status` page. Figma 33:99474 "Status lookup card".
 */
export function DeletionLookupForm({
    statusUrl,
    defaultCode,
    compact = false,
    className,
}: {
    statusUrl: string;
    defaultCode?: string | null;
    compact?: boolean;
    className?: string;
}) {
    const t = useT();

    return (
        <form
            action={statusUrl}
            method="get"
            className={cn('flex flex-col gap-4', className)}
        >
            {compact ? null : (
                <div className="flex flex-col gap-4">
                    <h2 className="flex items-center gap-2.5 text-h4 text-primary">
                        <Search
                            className="size-5 text-brand-text"
                            aria-hidden
                        />
                        {t('workspace.public.data_deletion.status_card.title')}
                    </h2>
                    <p className="text-body text-secondary">
                        {t(
                            'workspace.public.data_deletion.status_card.description',
                        )}
                    </p>
                </div>
            )}
            <div className="flex flex-col gap-1.5">
                <label
                    htmlFor="deletion-code"
                    className="text-label text-primary"
                >
                    {t('workspace.public.data_deletion.status_card.label')}
                </label>
                <div className="flex gap-2">
                    <Input
                        id="deletion-code"
                        name="code"
                        required
                        minLength={4}
                        maxLength={64}
                        defaultValue={defaultCode ?? undefined}
                        placeholder={t(
                            'workspace.public.data_deletion.status_card.placeholder',
                        )}
                        autoComplete="off"
                        spellCheck={false}
                        leadingIcon={<ShieldCheck />}
                        className="min-w-0 flex-1 font-mono"
                    />
                    <Button type="submit">
                        {t('workspace.public.data_deletion.status_card.submit')}
                    </Button>
                </div>
            </div>
        </form>
    );
}
