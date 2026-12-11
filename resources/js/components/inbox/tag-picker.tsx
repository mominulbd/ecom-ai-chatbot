import { router } from '@inertiajs/react';
import { Check, Plus } from 'lucide-react';
import * as React from 'react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
    SearchInput,
} from '@/components/ui';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { store as storeTag } from '@/routes/inbox/tags';
import type { Tag } from './types';

/** Tag chip list with a searchable "+ add" popover; creates a tag inline when no match exists. */
export function TagPicker({
    all,
    selected,
    onChange,
    trigger,
}: {
    all: Tag[];
    selected: Tag[];
    onChange: (ids: string[]) => void;
    trigger?: React.ReactNode;
}) {
    const t = useT();
    const [q, setQ] = React.useState('');
    const [open, setOpen] = React.useState(false);
    const ids = selected.map((x) => x.id);
    const term = q.trim();
    const matches = all.filter((x) =>
        x.name.toLowerCase().includes(term.toLowerCase()),
    );
    const exact = all.some((x) => x.name.toLowerCase() === term.toLowerCase());

    const toggle = (id: string) =>
        onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    const create = () => {
        router.post(
            storeTag.url(),
            { name: term },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: (page) => {
                    const tags = (page.props as { tags?: Tag[] }).tags ?? [];
                    const made = tags.find(
                        (x) => x.name.toLowerCase() === term.toLowerCase(),
                    );

                    if (made) {
                        onChange([...ids, made.id]);
                    }

                    setQ('');
                },
            },
        );
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                {trigger ?? (
                    <button
                        type="button"
                        className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-strong px-2 text-label-sm text-secondary hover:bg-hover"
                    >
                        <Plus className="size-3" />
                        {t('inbox.panel.add_tag').replace('+ ', '')}
                    </button>
                )}
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-2">
                <SearchInput
                    size="sm"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('inbox.panel.search_tags')}
                    autoFocus
                />
                <div className="mt-2 flex max-h-56 flex-col overflow-y-auto">
                    {matches.map((tag) => (
                        <button
                            key={tag.id}
                            type="button"
                            onClick={() => toggle(tag.id)}
                            className="flex h-8 items-center gap-2 rounded-md px-2 text-start text-body-sm hover:bg-hover"
                        >
                            <span
                                className="size-2.5 shrink-0 rounded-full bg-brand"
                                style={
                                    tag.color
                                        ? { backgroundColor: tag.color }
                                        : undefined
                                }
                            />
                            <span className="flex-1 truncate">{tag.name}</span>
                            <Check
                                className={cn(
                                    'size-4 text-brand',
                                    !ids.includes(tag.id) && 'invisible',
                                )}
                            />
                        </button>
                    ))}
                    {term && !exact ? (
                        <button
                            type="button"
                            onClick={create}
                            className="flex h-8 items-center gap-2 rounded-md px-2 text-start text-body-sm text-link hover:bg-hover"
                        >
                            <Plus className="size-4" />
                            {t('inbox.panel.new_tag', { name: term })}
                        </button>
                    ) : null}
                </div>
            </PopoverContent>
        </Popover>
    );
}

export function TagChips({
    tags,
    onRemove,
}: {
    tags: Tag[];
    onRemove?: (id: string) => void;
}) {
    return (
        <>
            {tags.map((tag) => (
                <span
                    key={tag.id}
                    className="inline-flex h-6 items-center gap-1 rounded-full bg-subtle ps-2 pe-2 text-label-sm text-primary"
                >
                    <span
                        className="size-2 rounded-full bg-brand"
                        style={
                            tag.color
                                ? { backgroundColor: tag.color }
                                : undefined
                        }
                    />
                    {tag.name}
                    {onRemove ? (
                        <button
                            type="button"
                            className="-me-1 rounded-full p-0.5 text-tertiary hover:bg-hover hover:text-primary"
                            onClick={() => onRemove(tag.id)}
                            aria-label={tag.name}
                        >
                            ×
                        </button>
                    ) : null}
                </span>
            ))}
        </>
    );
}
