import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { Check, ChevronRight, Circle } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Dropdown Menu — Figma 16:768: bg/surface-raised, border/default, radius 8, padding 4, gap 2, Elevation/lg.
 * Menu Item 16:758: 36px, padding 0 8, gap 8, radius 6, 16px icon, Body/Medium; hover bg/hover;
 * destructive status/danger-text (hover danger-subtle); selected shows a trailing check.
 * Group label: Overline in text/tertiary (padding 8/8/4/8).
 */
export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;
export const DropdownMenuPortal = DropdownMenuPrimitive.Portal;
export const DropdownMenuSub = DropdownMenuPrimitive.Sub;
export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

const surface =
    'z-[60] min-w-56 overflow-hidden rounded-md border border-default bg-surface-raised p-1 text-primary shadow-lg outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95';

const itemBase =
    'relative flex h-9 cursor-default items-center gap-2 rounded-sm px-2 text-body outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:text-disabled [&_svg]:size-4 [&_svg]:shrink-0';

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
    return (
        <DropdownMenuPrimitive.Portal>
            <DropdownMenuPrimitive.Content sideOffset={sideOffset} className={cn(surface, 'flex flex-col gap-0.5', className)} {...props} />
        </DropdownMenuPrimitive.Portal>
    );
}

export function DropdownMenuItem({
    className,
    inset,
    destructive,
    variant,
    shortcut,
    asChild,
    children,
    ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean;
    destructive?: boolean;
    /** shadcn alias for `destructive`. */
    variant?: 'default' | 'destructive';
    shortcut?: React.ReactNode;
}) {
    const danger = destructive || variant === 'destructive';

    return (
        <DropdownMenuPrimitive.Item
            className={cn(
                itemBase,
                danger ? 'text-danger-text data-[highlighted]:bg-danger-subtle' : 'data-[highlighted]:bg-hover [&_svg]:text-secondary',
                inset && 'ps-8',
                className,
            )}
            asChild={asChild}
            {...props}
        >
            {/* asChild: Radix Slot needs exactly one element child, so the shortcut can't be appended. */}
            {asChild ? (
                children
            ) : (
                <>
                    {children}
                    {shortcut ? <span className="ms-auto font-mono text-[12px] text-tertiary">{shortcut}</span> : null}
                </>
            )}
        </DropdownMenuPrimitive.Item>
    );
}

export function DropdownMenuCheckboxItem({ className, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>) {
    return (
        <DropdownMenuPrimitive.CheckboxItem className={cn(itemBase, 'pe-8 data-[highlighted]:bg-hover', className)} {...props}>
            {children}
            <span className="absolute end-2 flex size-4 items-center justify-center text-brand">
                <DropdownMenuPrimitive.ItemIndicator>
                    <Check />
                </DropdownMenuPrimitive.ItemIndicator>
            </span>
        </DropdownMenuPrimitive.CheckboxItem>
    );
}

export function DropdownMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
    return (
        <DropdownMenuPrimitive.RadioItem className={cn(itemBase, 'pe-8 data-[highlighted]:bg-hover', className)} {...props}>
            {children}
            <span className="absolute end-2 flex size-4 items-center justify-center text-brand">
                <DropdownMenuPrimitive.ItemIndicator>
                    <Circle className="size-2 fill-current" />
                </DropdownMenuPrimitive.ItemIndicator>
            </span>
        </DropdownMenuPrimitive.RadioItem>
    );
}

export function DropdownMenuLabel({ className, inset, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Label> & { inset?: boolean }) {
    return (
        <DropdownMenuPrimitive.Label
            className={cn('px-2 pt-2 pb-1 text-overline text-overline-case text-tertiary', inset && 'ps-8', className)}
            {...props}
        />
    );
}

export function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
    return <DropdownMenuPrimitive.Separator className={cn('-mx-1 my-0.5 h-px bg-[var(--border-default)]', className)} {...props} />;
}

export function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
    return <span className={cn('ms-auto font-mono text-[12px] text-tertiary', className)} {...props} />;
}

export function DropdownMenuSubTrigger({ className, inset, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & { inset?: boolean }) {
    return (
        <DropdownMenuPrimitive.SubTrigger
            className={cn(itemBase, 'data-[highlighted]:bg-hover data-[state=open]:bg-hover', inset && 'ps-8', className)}
            {...props}
        >
            {children}
            <ChevronRight className="ms-auto text-tertiary" />
        </DropdownMenuPrimitive.SubTrigger>
    );
}

export function DropdownMenuSubContent({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
    return (
        <DropdownMenuPrimitive.Portal>
            <DropdownMenuPrimitive.SubContent className={cn(surface, className)} {...props} />
        </DropdownMenuPrimitive.Portal>
    );
}
