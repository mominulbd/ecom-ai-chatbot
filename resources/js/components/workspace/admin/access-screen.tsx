import type * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Admin access screens — Figma 19 Admin Console · Access (33:7896): IP not allowed 33:8058, Session expired
 * 33:8082 (and the "Set up 2FA" gate in the same style). Stand-alone page: canvas background, centred 440px auth
 * card (radius 16, padding 32, gap 20) with a full-width tinted icon pill, H4 title + Body/Small text, and the
 * "Restricted system" caption under the card. English-only like the rest of the console.
 */
export function AdminAccessScreen({
    icon,
    tone,
    title,
    description,
    ip,
    children,
}: {
    icon: React.ReactNode;
    tone: 'danger' | 'warning' | 'brand';
    title: React.ReactNode;
    description: React.ReactNode;
    ip?: string | null;
    children?: React.ReactNode;
}) {
    return (
        <div
            className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-canvas px-4 py-10 text-primary"
            lang="en"
        >
            <main
                id="content"
                className="flex w-full max-w-[440px] flex-col gap-5 overflow-hidden rounded-xl border border-default bg-surface p-6 sm:p-8"
            >
                <div
                    aria-hidden
                    className={cn(
                        'flex h-12 w-full items-center justify-center rounded-full [&_svg]:size-6',
                        tone === 'danger' &&
                            'bg-danger-subtle text-danger-text',
                        tone === 'warning' &&
                            'bg-warning-subtle text-warning-text',
                        tone === 'brand' && 'bg-brand-subtle text-brand-text',
                    )}
                >
                    {icon}
                </div>
                <div className="flex flex-col gap-1">
                    <h1 className="text-h4 text-primary">{title}</h1>
                    <p className="text-body-sm text-secondary">{description}</p>
                </div>
                {children}
            </main>
            <p className="max-w-[440px] text-center text-caption text-secondary sm:max-w-none">
                Restricted system. Access is limited to Ecom AI Chat staff and
                every action is audited.
                {ip ? (
                    <>
                        {' '}
                        · IP <span className="tabular">{ip}</span>
                    </>
                ) : null}
            </p>
        </div>
    );
}

/** Grey details box (Figma "Details": bg/subtle, radius 8, padding 16, rows gap 8, label column 120px, mono values). */
export function AdminAccessDetails({
    rows,
}: {
    rows: { label: string; value: React.ReactNode }[];
}) {
    return (
        <dl className="flex flex-col gap-2 rounded-md bg-subtle p-4 text-[13px]">
            {rows.map((row) => (
                <div key={row.label} className="flex items-start gap-3">
                    <dt className="w-[120px] shrink-0 leading-[18px] text-secondary">
                        {row.label}
                    </dt>
                    <dd className="min-w-0 font-mono-id leading-5 break-all text-primary">
                        {row.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** Opt out of the default AdminLayout (app.tsx) for the stand-alone access pages. */
export const noAdminShell = (page: React.ReactNode) => <>{page}</>;
