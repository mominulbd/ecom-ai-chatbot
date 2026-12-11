import { Head, router } from '@inertiajs/react';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import * as React from 'react';
import type { Category } from '@/components/commerce/types';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { TagInput } from '@/components/ui/tag-input';
import { t as translate, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { destroy, store, update } from '@/routes/commerce/categories';
import { index as productsIndex } from '@/routes/commerce/products';

type Props = {
    categories: { data: Category[] } | Category[];
    can: { manage: boolean };
};

/** Product categories (Figma 34:132244): name bn/en + synonyms the AI matches ("শাড়ি", "saree", "sari"). */
export default function Categories(props: Props) {
    const t = useT();
    const categories = Array.isArray(props.categories)
        ? props.categories
        : props.categories.data;
    const [editing, setEditing] = React.useState<Partial<Category> | null>(
        null,
    );
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    const [saving, setSaving] = React.useState(false);

    const save = () => {
        if (!editing) {
            return;
        }

        setSaving(true);
        const payload = {
            name: editing.name ?? '',
            name_en: editing.name_en || null,
            synonyms: editing.synonyms ?? [],
        };
        const opts = {
            preserveScroll: true,
            onSuccess: () => setEditing(null),
            onError: (e: Record<string, string>) => setErrors(e),
            onFinish: () => setSaving(false),
        };

        if (editing.id) {
            router.patch(update(editing.id).url, payload, opts);
        } else {
            router.post(store().url, payload, opts);
        }
    };

    return (
        <>
            <Head title={t('commerce.categories.title')} />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title={t('commerce.categories.title')}
                    description={t('commerce.categories.subtitle')}
                    actions={
                        props.can.manage ? (
                            <Button
                                leadingIcon={<Plus />}
                                onClick={() => {
                                    setErrors({});
                                    setEditing({ synonyms: [] });
                                }}
                            >
                                {t('commerce.categories.new')}
                            </Button>
                        ) : null
                    }
                />
                {categories.length === 0 ? (
                    <div className="rounded-lg border border-default bg-surface py-14">
                        <EmptyState
                            icon={<Tag />}
                            title={t('commerce.categories.empty')}
                            description={t('commerce.categories.empty_hint')}
                        />
                    </div>
                ) : (
                    <TableContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('commerce.categories.name')}
                                    </TableHead>
                                    <TableHead>
                                        {t('commerce.categories.synonyms')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('commerce.categories.products')}
                                    </TableHead>
                                    {props.can.manage ? (
                                        <TableHead className="w-24" />
                                    ) : null}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {categories.map((c) => (
                                    <TableRow key={c.id}>
                                        <TableCell>
                                            <div className="text-label text-primary">
                                                {c.name}
                                            </div>
                                            {c.name_en ? (
                                                <div className="text-caption text-tertiary">
                                                    {c.name_en}
                                                </div>
                                            ) : null}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                {c.synonyms.map((s) => (
                                                    <span
                                                        key={s}
                                                        className="rounded-full bg-subtle px-2 py-0.5 text-label-sm text-secondary"
                                                    >
                                                        {s}
                                                    </span>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell align="end">
                                            <button
                                                type="button"
                                                className="text-link tabular hover:underline"
                                                onClick={() =>
                                                    router.get(
                                                        productsIndex().url,
                                                        { category_id: c.id },
                                                    )
                                                }
                                            >
                                                {formatNumber(
                                                    c.products_count ?? 0,
                                                )}
                                            </button>
                                        </TableCell>
                                        {props.can.manage ? (
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover"
                                                        aria-label={t(
                                                            'core.common.edit',
                                                        )}
                                                        onClick={() => {
                                                            setErrors({});
                                                            setEditing(c);
                                                        }}
                                                    >
                                                        <Pencil className="size-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover hover:text-danger-text"
                                                        aria-label={t(
                                                            'core.common.delete',
                                                        )}
                                                        onClick={() =>
                                                            window.confirm(
                                                                t(
                                                                    'commerce.categories.delete_confirm',
                                                                    {
                                                                        name: c.name,
                                                                    },
                                                                ),
                                                            ) &&
                                                            router.delete(
                                                                destroy(c.id)
                                                                    .url,
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            )
                                                        }
                                                    >
                                                        <Trash2 className="size-4" />
                                                    </button>
                                                </div>
                                            </TableCell>
                                        ) : null}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </div>

            <Dialog
                open={editing !== null}
                onOpenChange={(o) => !o && setEditing(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {editing?.id
                                ? t('commerce.categories.edit')
                                : t('commerce.categories.new')}
                        </DialogTitle>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field
                            label={t('commerce.categories.name_bn')}
                            required
                            error={errors.name}
                        >
                            <Input
                                value={editing?.name ?? ''}
                                onChange={(e) =>
                                    setEditing((p) => ({
                                        ...p,
                                        name: e.target.value,
                                    }))
                                }
                            />
                        </Field>
                        <Field
                            label={t('commerce.categories.name_en')}
                            error={errors.name_en}
                        >
                            <Input
                                value={editing?.name_en ?? ''}
                                onChange={(e) =>
                                    setEditing((p) => ({
                                        ...p,
                                        name_en: e.target.value,
                                    }))
                                }
                            />
                        </Field>
                        <Field
                            label={t('commerce.categories.synonyms')}
                            hint={t('commerce.categories.synonyms_hint')}
                            error={errors.synonyms}
                        >
                            {(ids) => (
                                <TagInput
                                    id={ids.id}
                                    value={editing?.synonyms ?? []}
                                    onChange={(v) =>
                                        setEditing((p) => ({
                                            ...p,
                                            synonyms: v,
                                        }))
                                    }
                                    max={30}
                                    removeLabel={(x) =>
                                        `${t('core.common.remove')} ${x}`
                                    }
                                />
                            )}
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            variant="secondary"
                            onClick={() => setEditing(null)}
                        >
                            {t('core.common.cancel')}
                        </Button>
                        <Button loading={saving} onClick={save}>
                            {t('core.common.save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

Categories.layout = () => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        {
            label: translate('commerce.nav.products'),
            href: productsIndex().url,
        },
        { label: translate('commerce.categories.title') },
    ],
});
