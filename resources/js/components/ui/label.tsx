import * as LabelPrimitive from '@radix-ui/react-label';
import * as React from 'react';
import { cn } from '@/lib/utils';

/** Field label — Figma Input › Label: Label/Medium (13px medium) in text/primary. */
export function Label({
    className,
    required,
    children,
    ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & { required?: boolean }) {
    return (
        <LabelPrimitive.Root
            className={cn(
                'inline-flex items-center gap-0.5 text-label text-primary select-none',
                'peer-disabled:cursor-not-allowed peer-disabled:text-disabled group-data-[disabled=true]:text-disabled',
                className,
            )}
            {...props}
        >
            {children}
            {required ? (
                <span aria-hidden className="text-danger-text">
                    *
                </span>
            ) : null}
        </LabelPrimitive.Root>
    );
}
