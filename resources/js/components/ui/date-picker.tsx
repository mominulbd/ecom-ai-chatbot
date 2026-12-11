import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import * as React from 'react';
import { DayPicker } from 'react-day-picker';
import type { DateRange, DayPickerProps } from 'react-day-picker';
import { bn as bnLocale, enUS } from 'react-day-picker/locale';
import { useLocale } from '@/i18n';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { controlClasses } from './input';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export type { DateRange };

/**
 * Calendar built on react-day-picker, styled with tokens. Bangla locale shows Bangla month names and
 * Bangla digits (numerals="beng"); weeks start on Saturday in BD.
 */
export function Calendar({ className, classNames, ...props }: DayPickerProps) {
    const locale = useLocale();

    return (
        <DayPicker
            locale={locale === 'bn' ? bnLocale : enUS}
            numerals={locale === 'bn' ? 'beng' : 'latn'}
            weekStartsOn={6}
            showOutsideDays
            className={cn('p-1 text-body', className)}
            classNames={{
                months: 'relative flex flex-col gap-4 sm:flex-row',
                month: 'flex flex-col gap-3',
                month_caption: 'flex h-8 items-center justify-center text-label-lg text-primary',
                nav: 'absolute inset-x-0 top-0 flex h-8 items-center justify-between',
                button_previous:
                    'flex size-8 items-center justify-center rounded-md text-secondary outline-none hover:bg-hover hover:text-primary focus-visible:shadow-focus disabled:opacity-40',
                button_next:
                    'flex size-8 items-center justify-center rounded-md text-secondary outline-none hover:bg-hover hover:text-primary focus-visible:shadow-focus disabled:opacity-40',
                weekdays: 'flex',
                weekday: 'w-9 text-center text-caption text-tertiary',
                week: 'mt-1 flex',
                day: 'relative size-9 p-0 text-center',
                day_button:
                    'flex size-9 items-center justify-center rounded-md text-body text-primary tabular outline-none hover:bg-hover focus-visible:shadow-focus',
                today: '[&>button]:font-semibold [&>button]:text-brand-text',
                selected: '[&>button]:bg-brand [&>button]:text-on-brand [&>button]:hover:bg-brand-hover',
                range_start: 'rounded-s-md bg-brand-subtle',
                range_end: 'rounded-e-md bg-brand-subtle',
                range_middle: 'bg-brand-subtle [&>button]:bg-transparent! [&>button]:text-brand-text! [&>button]:hover:bg-hover!',
                outside: '[&>button]:text-disabled',
                disabled: '[&>button]:text-disabled [&>button]:pointer-events-none',
                hidden: 'invisible',
                ...classNames,
            }}
            components={{
                Chevron: ({ orientation }) =>
                    orientation === 'left' ? (
                        <ChevronLeft className="size-4 rtl:rotate-180" />
                    ) : orientation === 'right' ? (
                        <ChevronRight className="size-4 rtl:rotate-180" />
                    ) : orientation === 'up' ? (
                        <ChevronUp className="size-4" />
                    ) : (
                        <ChevronDown className="size-4" />
                    ),
            }}
            {...props}
        />
    );
}

/** Single date field (Input skin + calendar popover). */
export function DatePicker({
    value,
    onChange,
    placeholder,
    disabled,
    invalid,
    className,
    id,
    ...rest
}: {
    value: Date | undefined;
    onChange: (date: Date | undefined) => void;
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    className?: string;
    id?: string;
    'aria-describedby'?: string;
}) {
    const locale = useLocale();
    const [open, setOpen] = React.useState(false);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild disabled={disabled}>
                <button
                    id={id}
                    type="button"
                    aria-invalid={invalid || undefined}
                    aria-describedby={rest['aria-describedby']}
                    className={cn(controlClasses, 'flex h-10 items-center gap-2 px-3 text-start text-body data-[state=open]:border-focus data-[state=open]:shadow-focus', className)}
                >
                    <CalendarDays className="size-5 shrink-0 text-secondary" aria-hidden />
                    <span className={cn('min-w-0 flex-1 truncate', !value && 'text-tertiary')}>
                        {value ? formatDate(value, locale) : placeholder}
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-secondary" aria-hidden />
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-3">
                <Calendar
                    mode="single"
                    selected={value}
                    onSelect={(d) => {
                        onChange(d);
                        setOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

export interface DateRangePreset {
    key: string;
    label: React.ReactNode;
    range: () => DateRange;
}

/**
 * Date Range Trigger — Figma 10:621: 40px, padding 0 12, gap 8, radius 8, bg/surface + border/strong
 * (open: border/focus + ring). 20px calendar icon, preset chip (bg/subtle, radius 6, Label/Small),
 * range in Label/Large, 16px chevron. Popover shows presets + a two-month range calendar.
 */
export function DateRangePicker({
    value,
    onChange,
    presets = [],
    presetLabel,
    placeholder,
    className,
}: {
    value: DateRange | undefined;
    onChange: (range: DateRange | undefined, presetKey?: string) => void;
    presets?: DateRangePreset[];
    /** Label of the active preset shown in the chip (e.g. "গত ৭ দিন"). */
    presetLabel?: React.ReactNode;
    placeholder?: React.ReactNode;
    className?: string;
}) {
    const locale = useLocale();
    const [open, setOpen] = React.useState(false);
    const text =
        value?.from && value.to
            ? `${formatDate(value.from, locale, { withYear: false })} – ${formatDate(value.to, locale)}`
            : placeholder;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className={cn(
                        'group inline-flex h-10 items-center gap-2 rounded-md border border-strong bg-surface px-3 text-start outline-none transition-[border-color,box-shadow]',
                        'hover:bg-hover focus-visible:shadow-focus data-[state=open]:border-focus data-[state=open]:shadow-focus',
                        className,
                    )}
                >
                    <CalendarDays className="size-5 shrink-0 text-secondary" aria-hidden />
                    {presetLabel ? (
                        <span className="inline-flex h-5 items-center rounded-sm bg-subtle px-2 text-label-sm whitespace-nowrap text-secondary">{presetLabel}</span>
                    ) : null}
                    <span className="truncate text-label-lg text-primary tabular">{text}</span>
                    <ChevronDown className="size-4 shrink-0 text-secondary transition-transform group-data-[state=open]:rotate-180" aria-hidden />
                </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex w-auto gap-3 p-3">
                {presets.length ? (
                    <div className="flex w-40 flex-col gap-0.5 border-e border-default pe-3">
                        {presets.map((p) => (
                            <button
                                key={p.key}
                                type="button"
                                onClick={() => {
                                    onChange(p.range(), p.key);
                                    setOpen(false);
                                }}
                                className="flex h-9 items-center rounded-sm px-2 text-start text-body text-primary outline-none hover:bg-hover focus-visible:shadow-focus"
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                ) : null}
                <Calendar mode="range" numberOfMonths={2} selected={value} onSelect={(r) => onChange(r)} />
            </PopoverContent>
        </Popover>
    );
}
