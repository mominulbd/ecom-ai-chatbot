import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Drawer / Sheet — Figma 16:980 (480 wide): bg/surface-raised, start border/default, Elevation/lg.
 * Header 65px (padding 16/16/16/24, H4 title, bottom border) · Body padding 24 · Footer padding 16/24 with
 * top border. `side="bottom"` gives the mobile bottom sheet. Add `className="dark"` for the dark sidebar drawer.
 */
export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

const SIDE = {
    right: 'inset-y-0 end-0 h-full border-s data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right',
    left: 'inset-y-0 start-0 h-full border-e data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left',
    bottom: 'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-xl border-t data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom',
} as const;

const WIDTH = { sm: 'sm:max-w-[360px]', md: 'sm:max-w-[480px]', lg: 'sm:max-w-[640px]', xl: 'sm:max-w-[800px]' } as const;

export function SheetContent({
    className,
    children,
    side = 'right',
    width = 'md',
    hideClose,
    closeLabel = 'Close',
    overlayClassName,
    ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
    side?: keyof typeof SIDE;
    width?: keyof typeof WIDTH;
    hideClose?: boolean;
    closeLabel?: string;
    overlayClassName?: string;
}) {
    return (
        <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay
                className={cn(
                    'fixed inset-0 z-50 bg-overlay data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
                    overlayClassName,
                )}
            />
            <DialogPrimitive.Content
                className={cn(
                    'fixed z-50 flex flex-col border-default bg-surface-raised text-primary shadow-lg outline-none',
                    'data-[state=open]:animate-in data-[state=open]:duration-300 data-[state=closed]:animate-out data-[state=closed]:duration-200',
                    SIDE[side],
                    side !== 'bottom' && cn('w-full', WIDTH[width]),
                    className,
                )}
                {...props}
            >
                {children}
                {hideClose ? null : (
                    <DialogPrimitive.Close
                        aria-label={closeLabel}
                        className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-primary outline-none hover:bg-hover focus-visible:shadow-focus"
                    >
                        <X className="size-4" />
                    </DialogPrimitive.Close>
                )}
            </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
    );
}

export function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex min-h-[65px] shrink-0 flex-col justify-center gap-0.5 border-b border-default py-4 ps-6 pe-14', className)} {...props} />;
}

export function SheetBody({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('min-h-0 flex-1 overflow-y-auto p-6', className)} {...props} />;
}

export function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex shrink-0 items-center justify-end gap-2 border-t border-default px-6 py-4', className)} {...props} />;
}

export function SheetTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
    return <DialogPrimitive.Title className={cn('text-h4 text-primary', className)} {...props} />;
}

export function SheetDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
    return <DialogPrimitive.Description className={cn('text-body-sm text-secondary', className)} {...props} />;
}

/** Figma naming aliases. */
export {
    Sheet as Drawer,
    SheetTrigger as DrawerTrigger,
    SheetClose as DrawerClose,
    SheetContent as DrawerContent,
    SheetHeader as DrawerHeader,
    SheetBody as DrawerBody,
    SheetFooter as DrawerFooter,
    SheetTitle as DrawerTitle,
    SheetDescription as DrawerDescription,
};
