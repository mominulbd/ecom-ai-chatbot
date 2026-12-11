import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Modal — Figma 16:976 (Sm 400 · Md 560 · Lg 720): bg/surface-raised, radius 16, Elevation/lg over the
 * Scrim (bg/overlay). Header padding 20/20/12/24 with H4 title + Body/Medium description and a 32px ghost
 * close button. Body padding 8/24/24/24. Footer padding 16/24, bg/subtle, top border/default, gap 8.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogPortal = DialogPrimitive.Portal;

export function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
    return (
        <DialogPrimitive.Overlay
            className={cn(
                'fixed inset-0 z-50 bg-overlay data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
                className,
            )}
            {...props}
        />
    );
}

const SIZES = { sm: 'max-w-[400px]', md: 'max-w-[560px]', lg: 'max-w-[720px]', xl: 'max-w-[960px]' } as const;

export function DialogContent({
    className,
    children,
    size = 'md',
    hideClose,
    closeLabel = 'Close',
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & { size?: keyof typeof SIZES; hideClose?: boolean; closeLabel?: string }) {
    return (
        <DialogPortal>
            <DialogOverlay />
            <DialogPrimitive.Content
                className={cn(
                    'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden',
                    'rounded-xl bg-surface-raised text-primary shadow-lg outline-none',
                    'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
                    SIZES[size],
                    className,
                )}
                {...props}
            >
                {children}
                {hideClose ? null : (
                    <DialogPrimitive.Close
                        aria-label={closeLabel}
                        className="absolute end-5 top-5 flex size-8 items-center justify-center rounded-md text-primary outline-none hover:bg-hover focus-visible:shadow-focus"
                    >
                        <X className="size-4" />
                    </DialogPrimitive.Close>
                )}
            </DialogPrimitive.Content>
        </DialogPortal>
    );
}

export function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex flex-col gap-1 ps-6 pe-16 pt-5 pb-3', className)} {...props} />;
}

export function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn('flex flex-col-reverse gap-2 border-t border-default bg-subtle px-6 py-4 sm:flex-row sm:justify-end', className)}
            {...props}
        />
    );
}

export function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
    return <DialogPrimitive.Title className={cn('text-h4 text-primary', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
    return <DialogPrimitive.Description className={cn('text-body text-secondary', className)} {...props} />;
}
