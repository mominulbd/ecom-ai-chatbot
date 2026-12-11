import { Check, ChevronDown } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './command';
import { controlClasses } from './input';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export interface ComboboxOption {
    value: string;
    label: string;
    description?: string;
    icon?: React.ReactNode;
    /** Extra search terms (e.g. Latin transliteration of a Bangla label). */
    keywords?: string[];
    disabled?: boolean;
}

export interface ComboboxProps {
    options: ComboboxOption[];
    value: string | null;
    onValueChange: (value: string | null) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: React.ReactNode;
    disabled?: boolean;
    invalid?: boolean;
    /** Allow clicking the selected option again to clear. */
    clearable?: boolean;
    className?: string;
    id?: string;
    'aria-describedby'?: string;
}

/** Searchable select: Input-skin trigger + cmdk list in a popover. */
export function Combobox({
    options,
    value,
    onValueChange,
    placeholder,
    searchPlaceholder,
    emptyText,
    disabled,
    invalid,
    clearable,
    className,
    id,
    ...rest
}: ComboboxProps) {
    const [open, setOpen] = React.useState(false);
    const selected = options.find((o) => o.value === value);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild disabled={disabled}>
                <button
                    id={id}
                    type="button"
                    role="combobox"
                    aria-expanded={open}
                    aria-invalid={invalid || undefined}
                    aria-describedby={rest['aria-describedby']}
                    className={cn(
                        controlClasses,
                        'group flex h-10 items-center gap-2 px-3 text-start text-body data-[state=open]:border-focus data-[state=open]:shadow-focus',
                        className,
                    )}
                >
                    {selected?.icon ? <span className="flex text-secondary [&_svg]:size-5">{selected.icon}</span> : null}
                    <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-tertiary')}>{selected?.label ?? placeholder}</span>
                    <ChevronDown className="size-4 shrink-0 text-secondary transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-56 overflow-hidden p-0">
                <Command>
                    <CommandInput placeholder={searchPlaceholder} />
                    <CommandList>
                        <CommandEmpty>{emptyText}</CommandEmpty>
                        <CommandGroup>
                            {options.map((o) => (
                                <CommandItem
                                    key={o.value}
                                    value={`${o.label} ${o.value}`}
                                    keywords={o.keywords}
                                    disabled={o.disabled}
                                    onSelect={() => {
                                        onValueChange(clearable && o.value === value ? null : o.value);
                                        setOpen(false);
                                    }}
                                    className={cn(o.description && 'h-auto min-h-9 py-1.5')}
                                >
                                    {o.icon}
                                    <span className="flex min-w-0 flex-1 flex-col">
                                        <span className="truncate">{o.label}</span>
                                        {o.description ? <span className="truncate text-caption text-tertiary">{o.description}</span> : null}
                                    </span>
                                    <Check className={cn('ms-auto text-brand!', o.value === value ? 'opacity-100' : 'opacity-0')} />
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}
