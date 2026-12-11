import { useForm } from '@inertiajs/react';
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
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n';
import { update as detailsUpdate } from '@/routes/billing/details';
import type { BillingDetails } from './types';

/** Buyer tax details (BIN, registered name, address, billing email) shown on Mushak-6.3 invoices. */
export function TaxDetailsDialog({
    open,
    onOpenChange,
    details,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    details: BillingDetails;
}) {
    const t = useT();
    const form = useForm({
        bin: details.bin ?? '',
        name: details.name ?? '',
        address: details.address ?? '',
        email: details.email ?? '',
    });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.patch(detailsUpdate.url(), {
                            preserveScroll: true,
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                    className="contents"
                >
                    <DialogHeader>
                        <DialogTitle>
                            {t('billing.invoice.buyer_tax')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('billing.invoice.applies_next')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field
                            label={t('billing.invoice.bin_label')}
                            hint={t('billing.invoice.bin_hint')}
                            error={form.errors.bin}
                        >
                            <Input
                                value={form.data.bin}
                                onChange={(e) =>
                                    form.setData('bin', e.target.value)
                                }
                                inputMode="numeric"
                                className="tabular"
                            />
                        </Field>
                        <Field
                            label={t('billing.invoice.name_label')}
                            error={form.errors.name}
                        >
                            <Input
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            label={t('billing.invoice.address_label')}
                            error={form.errors.address}
                        >
                            <Textarea
                                value={form.data.address}
                                onChange={(e) =>
                                    form.setData('address', e.target.value)
                                }
                                rows={2}
                            />
                        </Field>
                        <Field
                            label={t('billing.invoice.email_label')}
                            error={form.errors.email}
                        >
                            <Input
                                type="email"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('billing.actions.cancel')}
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {t('billing.actions.save')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
