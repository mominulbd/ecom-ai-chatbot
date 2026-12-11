import { router, usePage } from '@inertiajs/react';
import { Eye } from 'lucide-react';
import { useT } from '@/i18n';

/**
 * Impersonation Banner — Figma 41:80071: full-width warning strip on top of the app while a platform admin
 * views a tenant as support (read-only). Driven by the optional `impersonation` shared prop.
 */
export function ImpersonationBanner() {
    const t = useT();
    const imp = usePage().props.impersonation;

    if (!imp) {
        return null;
    }

    return (
        <div
            role="status"
            className="flex min-h-10 shrink-0 items-center gap-3 bg-warning px-4 py-2 text-[var(--color-ink-950)]"
        >
            <Eye className="size-4 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1 truncate text-label">
                {t('core.shell.impersonating')}{' '}
                <strong className="font-semibold">{imp.workspace_name}</strong>{' '}
                {t('core.shell.impersonating_as')}
                {imp.ticket ? ` — ${imp.ticket}` : ''}
            </p>
            {imp.stop_url ? (
                <button
                    type="button"
                    onClick={() => router.post(imp.stop_url!)}
                    className="h-7 shrink-0 rounded-md bg-[var(--color-ink-950)] px-3 text-label-sm text-white outline-none hover:opacity-90 focus-visible:shadow-focus"
                >
                    {t('core.shell.stop_impersonating')}
                </button>
            ) : null}
        </div>
    );
}
