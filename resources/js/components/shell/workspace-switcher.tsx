import { router, usePage } from '@inertiajs/react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import * as React from 'react';
import { Kbd } from '@/components/ui/kbd';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Tooltip } from '@/components/ui/tooltip';
import { hasTranslation, useT } from '@/i18n';
import type { TFunction } from '@/i18n';
import { cn } from '@/lib/utils';
import { onboarding } from '@/routes';
import { switchMethod } from '@/routes/workspaces';
import type { CurrentWorkspace, WorkspaceSummary } from '@/types';
import { WorkspaceMark } from './logo';

/** "Growth ট্রায়াল · ৯ দিন বাকি" / "Starter · এজেন্ট". */
export function planCaption(
    t: TFunction,
    ws: Pick<CurrentWorkspace, 'plan' | 'role'> & {
        trial_ends_at?: unknown;
        status?: unknown;
    },
    withRole = false,
): string {
    const raw = String(ws.plan ?? 'free');
    const planKey = raw.toLowerCase();
    const plan = hasTranslation(`core.plans.${planKey}`)
        ? t(`core.plans.${planKey}`)
        : raw.charAt(0).toUpperCase() + raw.slice(1);
    const trialEnds =
        typeof ws.trial_ends_at === 'string'
            ? new Date(ws.trial_ends_at)
            : null;
    const onTrial = ws.status === 'trialing' || Boolean(trialEnds);
    const head = onTrial ? t('core.plans.trial', { plan }) : plan;

    if (withRole) {
        return [head, ws.role ? t(`core.roles.${ws.role}`) : null]
            .filter(Boolean)
            .join(' · ');
    }

    if (trialEnds) {
        const days = Math.max(
            0,
            Math.ceil((trialEnds.getTime() - Date.now()) / 86_400_000),
        );

        return `${head} · ${t('core.shell.trial_days_left', { count: days })}`;
    }

    return head;
}

export function switchWorkspace(id: string): void {
    router.post(switchMethod.url(id), {}, { preserveScroll: false });
}

/**
 * Workspace Switcher — Figma `Local/Workspace Switcher` 41:79942 (closed: 58px, padding 8, gap 12,
 * radius 8, sidebar/bg-elevated + sidebar/border; 32px mark; name Label/Large; plan Caption) and the
 * open state 34:121541 (360px list with check, footer shortcut ⌘⇧W).
 */
export function WorkspaceSwitcher({
    collapsed = false,
}: {
    collapsed?: boolean;
}) {
    const t = useT();
    const { workspace, workspaces } = usePage().props;
    const [open, setOpen] = React.useState(false);

    React.useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (
                (e.metaKey || e.ctrlKey) &&
                e.shiftKey &&
                e.key.toLowerCase() === 'w'
            ) {
                e.preventDefault();
                setOpen((o) => !o);
            }
        }

        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, []);

    if (!workspace) {
        return null;
    }

    const trigger = (
        <PopoverTrigger asChild>
            <button
                type="button"
                aria-label={t('core.shell.workspace_switcher')}
                className={cn(
                    'group flex w-full items-center rounded-md border border-sidebar bg-sidebar-elevated text-start transition-colors outline-none',
                    'hover:bg-nav-hover focus-visible:shadow-focus data-[state=open]:bg-nav-hover',
                    collapsed
                        ? 'size-12 justify-center p-1'
                        : 'h-[58px] gap-3 p-2',
                )}
            >
                <WorkspaceMark
                    name={workspace.name}
                    logoUrl={workspace.logo_url}
                    size={collapsed ? 40 : 32}
                />
                {collapsed ? null : (
                    <>
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-label-lg text-primary">
                                {workspace.name}
                            </span>
                            <span className="truncate text-caption text-secondary">
                                {planCaption(t, workspace)}
                            </span>
                        </span>
                        <ChevronDown
                            className="size-4 shrink-0 text-secondary transition-transform group-data-[state=open]:rotate-180"
                            aria-hidden
                        />
                    </>
                )}
            </button>
        </PopoverTrigger>
    );

    return (
        <Popover open={open} onOpenChange={setOpen}>
            {collapsed ? (
                <Tooltip content={workspace.name} side="right">
                    {trigger}
                </Tooltip>
            ) : (
                trigger
            )}
            <PopoverContent
                align="start"
                side={collapsed ? 'right' : 'bottom'}
                sideOffset={8}
                className="w-[360px] max-w-[calc(100vw-24px)] p-1"
            >
                <p className="px-2 pt-2 pb-1 text-overline text-tertiary text-overline-case">
                    {t('core.shell.your_workspaces')}
                </p>
                <ul
                    className="flex flex-col gap-0.5"
                    role="listbox"
                    aria-label={t('core.shell.your_workspaces')}
                >
                    {(workspaces as WorkspaceSummary[]).map((ws) => {
                        const current = ws.id === workspace.id;

                        return (
                            <li
                                key={ws.id}
                                role="option"
                                aria-selected={current}
                            >
                                <button
                                    type="button"
                                    onClick={() => {
                                        setOpen(false);

                                        if (!current) {
                                            switchWorkspace(ws.id);
                                        }
                                    }}
                                    className={cn(
                                        'flex w-full items-center gap-3 rounded-sm p-2 text-start outline-none hover:bg-hover focus-visible:bg-hover',
                                        current &&
                                            'bg-brand-subtle hover:bg-brand-subtle',
                                    )}
                                >
                                    <WorkspaceMark
                                        name={ws.name}
                                        logoUrl={ws.logo_url}
                                    />
                                    <span className="flex min-w-0 flex-1 flex-col">
                                        <span className="truncate text-label-lg text-primary">
                                            {ws.name}
                                        </span>
                                        <span className="truncate text-caption text-secondary">
                                            {planCaption(t, ws, true)}
                                        </span>
                                    </span>
                                    {current ? (
                                        <Check
                                            className="size-4 shrink-0 text-brand"
                                            aria-hidden
                                        />
                                    ) : null}
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <div className="mt-1 border-t border-default pt-1">
                    <a
                        href={onboarding.url()}
                        className="flex h-9 items-center gap-2 rounded-sm px-2 text-body text-secondary outline-none hover:bg-hover hover:text-primary focus-visible:bg-hover"
                    >
                        <Plus className="size-4" aria-hidden />
                        {t('core.shell.create_workspace')}
                    </a>
                </div>
                <div className="flex items-center justify-between px-2 pt-2 pb-1.5 text-caption text-tertiary">
                    <span>{t('core.shell.switch_hint')}</span>
                    <Kbd>⌘ ⇧ W</Kbd>
                </div>
            </PopoverContent>
        </Popover>
    );
}
