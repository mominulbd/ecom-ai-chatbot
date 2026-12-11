import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Tabs — Figma Tab 17:960 / Tabs 17:1139.
 * underline: 44px, padding 0 4, 3px brand indicator, Label/Large (text/secondary → text/primary).
 * pill: 36px, padding 0 12, radius full, active brand/primary-subtle + brand/primary-text.
 * contained: 36px, radius 8, active bg/surface + Elevation/sm inside a bg/subtle track.
 * Count chip: 20px pill; active = brand/primary (contained: brand subtle), inactive bg/subtle.
 */
type TabsStyle = 'underline' | 'pill' | 'contained';
const TabsStyleContext = React.createContext<TabsStyle>('underline');

export function Tabs({ variant = 'underline', className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root> & { variant?: TabsStyle }) {
    return (
        <TabsStyleContext.Provider value={variant}>
            <TabsPrimitive.Root className={cn('flex flex-col gap-4', className)} {...props} />
        </TabsStyleContext.Provider>
    );
}

export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
    const variant = React.useContext(TabsStyleContext);

    return (
        <TabsPrimitive.List
            className={cn(
                'flex items-center overflow-x-auto scrollbar-none',
                variant === 'underline' && 'gap-6 border-b border-default',
                variant === 'pill' && 'gap-1',
                variant === 'contained' && 'w-fit gap-0.5 rounded-md bg-subtle p-0.5',
                className,
            )}
            {...props}
        />
    );
}

export function TabsTrigger({
    className,
    icon,
    count,
    children,
    ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & { icon?: React.ReactNode; count?: React.ReactNode }) {
    const variant = React.useContext(TabsStyleContext);

    return (
        <TabsPrimitive.Trigger
            className={cn(
                'group relative inline-flex shrink-0 items-center gap-2 text-label-lg whitespace-nowrap text-secondary outline-none transition-colors',
                'hover:text-primary focus-visible:shadow-focus disabled:pointer-events-none disabled:text-disabled [&_svg]:size-4',
                variant === 'underline' &&
                    'h-11 px-1 after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-full hover:after:bg-[var(--border-strong)] data-[state=active]:text-primary data-[state=active]:after:bg-brand',
                variant === 'pill' && 'h-9 rounded-full px-3 hover:bg-hover data-[state=active]:bg-brand-subtle data-[state=active]:text-brand-text',
                variant === 'contained' &&
                    'h-9 rounded-md px-3 data-[state=active]:bg-surface data-[state=active]:text-primary data-[state=active]:shadow-sm',
                className,
            )}
            {...props}
        >
            {icon}
            {children}
            {count !== undefined && count !== null ? (
                <span
                    className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-2 text-label-sm tabular text-secondary',
                        variant === 'contained' ? 'bg-muted group-data-[state=active]:bg-brand-subtle group-data-[state=active]:text-brand-text' : 'bg-subtle group-hover:bg-muted',
                        variant !== 'contained' && 'group-data-[state=active]:bg-brand group-data-[state=active]:text-on-brand',
                    )}
                >
                    {count}
                </span>
            ) : null}
        </TabsPrimitive.Trigger>
    );
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
    return <TabsPrimitive.Content className={cn('outline-none data-[state=active]:animate-fade-in', className)} {...props} />;
}
