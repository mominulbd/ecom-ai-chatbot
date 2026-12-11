import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

/** Small destructive confirmation dialog (remove member, leave workspace). */
export function ConfirmDialog({
    open,
    onOpenChange,
    title,
    body,
    confirmLabel,
    cancelLabel,
    onConfirm,
    processing,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: React.ReactNode;
    body: React.ReactNode;
    confirmLabel: React.ReactNode;
    cancelLabel: React.ReactNode;
    onConfirm?: () => void;
    processing?: boolean;
    children?: React.ReactNode;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="sm" role="alertdialog">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{body}</DialogDescription>
                </DialogHeader>
                {children ? <DialogBody>{children}</DialogBody> : null}
                <DialogFooter>
                    <Button
                        variant="secondary"
                        onClick={() => onOpenChange(false)}
                    >
                        {cancelLabel}
                    </Button>
                    {onConfirm ? (
                        <Button
                            variant="danger"
                            onClick={onConfirm}
                            loading={processing}
                        >
                            {confirmLabel}
                        </Button>
                    ) : null}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
