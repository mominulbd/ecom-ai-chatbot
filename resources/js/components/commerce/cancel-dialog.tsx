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
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';

/** Cancel order(s) dialog: reason is required (preset chips + free text). */
export function CancelDialog({
    open,
    count,
    reason,
    setReason,
    busy,
    onClose,
    onConfirm,
}: {
    open: boolean;
    count: number;
    reason: string;
    setReason: (v: string) => void;
    busy: boolean;
    onClose: () => void;
    onConfirm: () => void;
}) {
    const t = useT();
    const presets = ['customer_request', 'no_answer', 'fake', 'out_of_stock'];

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('commerce.orders.cancel.title', {
                            count: formatNumber(count),
                        })}
                    </DialogTitle>
                    <DialogDescription>
                        {t('commerce.orders.cancel.description')}
                    </DialogDescription>
                </DialogHeader>
                <DialogBody className="flex flex-col gap-3">
                    <div className="flex flex-wrap gap-2">
                        {presets.map((p) => (
                            <button
                                key={p}
                                type="button"
                                onClick={() =>
                                    setReason(
                                        t(`commerce.orders.cancel.preset.${p}`),
                                    )
                                }
                                className="h-8 rounded-full border border-default px-3 text-label-sm text-secondary hover:bg-hover"
                            >
                                {t(`commerce.orders.cancel.preset.${p}`)}
                            </button>
                        ))}
                    </div>
                    <Field label={t('commerce.orders.cancel.reason')} required>
                        <Textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            rows={3}
                        />
                    </Field>
                </DialogBody>
                <DialogFooter>
                    <Button variant="secondary" onClick={onClose}>
                        {t('core.common.cancel')}
                    </Button>
                    <Button
                        variant="danger"
                        loading={busy}
                        disabled={reason.trim() === ''}
                        onClick={onConfirm}
                    >
                        {t('commerce.orders.action.cancel')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
