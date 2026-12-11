import { useForm } from '@inertiajs/react';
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
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n';
import workspaceRoutes from '@/routes/workspace';
import type { TeamMember } from './types';

/** Transfer ownership (owner only): pick a member, type the workspace name to confirm. */
export function TransferDialog({
    open,
    onOpenChange,
    members,
    workspaceName,
    initialMemberId,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    members: TeamMember[];
    workspaceName: string;
    initialMemberId?: string;
}) {
    const t = useT();
    const form = useForm({
        member_id: initialMemberId ?? '',
        confirm_name: '',
    });

    React.useEffect(() => {
        if (open) {
            form.setData({
                member_id: initialMemberId ?? '',
                confirm_name: '',
            });
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialMemberId]);

    const candidates = members.filter((m) => !m.is_you && m.role !== 'owner');

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(workspaceRoutes.team.transfer.url(), {
                            preserveScroll: true,
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {t('workspace.team.transfer_dialog.title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('workspace.team.transfer_dialog.body')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field
                            label={t('workspace.team.transfer_dialog.member')}
                            error={form.errors.member_id}
                        >
                            <Select
                                value={form.data.member_id}
                                onValueChange={(v) =>
                                    form.setData('member_id', v)
                                }
                            >
                                <SelectTrigger
                                    invalid={Boolean(form.errors.member_id)}
                                >
                                    <SelectValue
                                        placeholder={t(
                                            'workspace.team.transfer_dialog.member_placeholder',
                                        )}
                                    />
                                </SelectTrigger>
                                <SelectContent>
                                    {candidates.map((m) => (
                                        <SelectItem key={m.id} value={m.id}>
                                            {m.name} ·{' '}
                                            {t(
                                                `workspace.team.roles.${m.role}`,
                                            )}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field
                            label={t(
                                'workspace.team.transfer_dialog.confirm_label',
                                { name: workspaceName },
                            )}
                            error={form.errors.confirm_name}
                        >
                            <Input
                                value={form.data.confirm_name}
                                onChange={(e) =>
                                    form.setData('confirm_name', e.target.value)
                                }
                                autoComplete="off"
                                invalid={Boolean(form.errors.confirm_name)}
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('workspace.team.invite.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            variant="danger"
                            loading={form.processing}
                            disabled={
                                !form.data.member_id ||
                                form.data.confirm_name.trim() !== workspaceName
                            }
                        >
                            {t('workspace.team.transfer_dialog.confirm')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
