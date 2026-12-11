import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Loading spinner (Figma Button State=Loading uses a 16/20px ring). Inherits text colour. */
export function Spinner({ className, label }: { className?: string; label?: string }) {
    return (
        <LoaderCircle
            role={label ? 'status' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={cn('size-4 shrink-0 animate-spin', className)}
        />
    );
}
