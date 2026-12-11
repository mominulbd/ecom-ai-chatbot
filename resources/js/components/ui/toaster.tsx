import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Toaster as Sonner, toast } from 'sonner';
import type { ToasterProps } from 'sonner';
import { useAppearance } from '@/hooks/use-appearance';

/**
 * Toast — Figma 16:1084: 380 wide, bg/surface-raised, border/default, radius 12, Elevation/md,
 * padding 12/12/12/16, gap 12. 20px status icon, Label/Large title, Body/Small description,
 * optional action (Label/Medium link) and a 16px dismiss ×.
 *
 *   import { toast } from '@/components/ui';
 *   toast.success(t('orders.saved'), { description: '…' });
 */
export function Toaster(props: ToasterProps) {
    const { resolvedAppearance } = useAppearance();

    return (
        <Sonner
            theme={resolvedAppearance}
            position="bottom-right"
            closeButton
            visibleToasts={4}
            gap={8}
            offset={24}
            mobileOffset={16}
            icons={{
                success: <CheckCircle2 className="size-5 text-success" />,
                error: <XCircle className="size-5 text-danger" />,
                warning: <AlertTriangle className="size-5 text-warning" />,
                info: <Info className="size-5 text-info" />,
                close: <X className="size-4" />,
            }}
            toastOptions={{
                unstyled: true,
                classNames: {
                    toast: 'group relative flex w-[380px] max-w-[calc(100vw-32px)] items-start gap-3 rounded-lg border border-default bg-surface-raised py-3 ps-4 pe-10 text-primary shadow-md',
                    icon: 'mt-0 flex size-5 shrink-0 items-center justify-center [&>svg]:size-5',
                    content: 'flex min-w-0 flex-1 flex-col gap-0.5',
                    title: 'text-label-lg text-primary',
                    description: 'text-body-sm text-secondary',
                    actionButton:
                        'ms-auto shrink-0 self-center rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus',
                    cancelButton: 'shrink-0 self-center text-label text-secondary hover:text-primary',
                    closeButton:
                        'absolute! end-3! top-3! start-auto! flex size-5 items-center justify-center rounded-xs border-0! bg-transparent! text-tertiary transform-none! hover:text-primary',
                },
            }}
            {...props}
        />
    );
}

export { toast };
