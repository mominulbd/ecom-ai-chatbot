import type { HTMLAttributes } from 'react';
import { FieldError } from '@/components/ui/field';

/** Starter compatibility: renders the kit FieldError (status/danger-text Caption with alert icon). */
export default function InputError({
    message,
    ...props
}: HTMLAttributes<HTMLParagraphElement> & { message?: string }) {
    return message ? <FieldError {...props}>{message}</FieldError> : null;
}
