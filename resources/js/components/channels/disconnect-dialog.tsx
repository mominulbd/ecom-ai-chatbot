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
import { useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import channelRoutes from '@/routes/channels';
import { channelTitle } from './channel-meta';
import type { Channel } from './types';

/** Disconnect confirm (Figma 41:66082): type the last 4 digits. */
export function DisconnectDialog({
    channel,
    digits,
    onOpenChange,
}: {
    channel: Channel | null;
    digits: string;
    onOpenChange: (open: boolean) => void;
}) {
    const t = useT();
    const form = useForm({ confirm: '', reason: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!channel) return;
        form.delete(channelRoutes.destroy(channel.id).url, {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                onOpenChange(false);
            },
        });
    };

    return (
        <Dialog
            open={channel !== null}
            onOpenChange={(o) => {
                if (!o) form.reset();
                onOpenChange(o);
            }}
        >
            <DialogContent size="sm" closeLabel={t('core.common.close')}>
                {channel ? (
                    <form onSubmit={submit} className="contents">
                        <DialogHeader>
                            <DialogTitle>
                                {t('channels.disconnect.title', {
                                    name: channelTitle(channel),
                                })}
                            </DialogTitle>
                            <DialogDescription>
                                {t('channels.disconnect.body')}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogBody className="flex flex-col gap-4">
                            <Field
                                label={t('channels.disconnect.confirm_label', {
                                    digits: localizeDigits(digits),
                                })}
                                error={form.errors.confirm}
                                required
                            >
                                <Input
                                    value={form.data.confirm}
                                    onChange={(e) =>
                                        form.setData('confirm', e.target.value)
                                    }
                                    inputMode="numeric"
                                    autoComplete="off"
                                    maxLength={8}
                                />
                            </Field>
                            <Field
                                label={t('channels.disconnect.reason')}
                                error={form.errors.reason}
                            >
                                <Input
                                    value={form.data.reason}
                                    onChange={(e) =>
                                        form.setData('reason', e.target.value)
                                    }
                                    maxLength={500}
                                />
                            </Field>
                        </DialogBody>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => onOpenChange(false)}
                            >
                                {t('core.common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                variant="danger"
                                loading={form.processing}
                                disabled={form.data.confirm.length < 4}
                            >
                                {t('channels.disconnect.submit')}
                            </Button>
                        </DialogFooter>
                    </form>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
