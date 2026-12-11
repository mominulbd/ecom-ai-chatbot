import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

/**
 * Command list (cmdk) — used by Combobox and the ⌘K command palette (Figma 34:128938):
 * surface-raised, 48px search row with 20px icon, group labels Overline/tertiary, items 36px radius 6.
 */
export function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
    return <CommandPrimitive className={cn('flex size-full flex-col overflow-hidden bg-surface-raised text-primary', className)} {...props} />;
}

export function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) {
    return (
        <div className="flex h-12 items-center gap-2 border-b border-default px-3" cmdk-input-wrapper="">
            <Search className="size-5 shrink-0 text-secondary" aria-hidden />
            <CommandPrimitive.Input
                className={cn('h-full w-full bg-transparent text-body text-primary outline-none placeholder:text-tertiary disabled:cursor-not-allowed', className)}
                {...props}
            />
        </div>
    );
}

export function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
    return <CommandPrimitive.List className={cn('max-h-80 scroll-py-1 overflow-x-hidden overflow-y-auto p-1', className)} {...props} />;
}

export function CommandEmpty({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) {
    return <CommandPrimitive.Empty className={cn('py-8 text-center text-body text-secondary', className)} {...props} />;
}

export function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) {
    return (
        <CommandPrimitive.Group
            className={cn(
                'overflow-hidden [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-overline [&_[cmdk-group-heading]]:text-tertiary [&_[cmdk-group-heading]]:text-overline-case',
                className,
            )}
            {...props}
        />
    );
}

export function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>) {
    return <CommandPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-[var(--border-default)]', className)} {...props} />;
}

export function CommandItem({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
    return (
        <CommandPrimitive.Item
            className={cn(
                'relative flex h-9 cursor-default items-center gap-2 rounded-sm px-2 text-body text-primary outline-none select-none',
                'data-[selected=true]:bg-hover data-[disabled=true]:pointer-events-none data-[disabled=true]:text-disabled [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-secondary',
                className,
            )}
            {...props}
        />
    );
}

export function CommandShortcut({ className, ...props }: React.ComponentProps<'span'>) {
    return <span className={cn('ms-auto font-mono text-[12px] text-tertiary', className)} {...props} />;
}

export function CommandDialog({
    title,
    description,
    children,
    ...props
}: React.ComponentProps<typeof Dialog> & { title: string; description?: string; children: React.ReactNode }) {
    return (
        <Dialog {...props}>
            <DialogContent size="md" hideClose className="top-[15vh] translate-y-0 overflow-hidden p-0">
                <DialogTitle className="sr-only">{title}</DialogTitle>
                {description ? <DialogDescription className="sr-only">{description}</DialogDescription> : null}
                <Command>{children}</Command>
            </DialogContent>
        </Dialog>
    );
}
