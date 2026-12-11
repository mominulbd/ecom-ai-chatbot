import * as React from 'react';
import { Input } from '@/components/ui/input';
import { formatBDT, parseTakaToMinor } from '@/lib/format';

/** Taka input that stores poisha. Accepts Bangla digits, commas, ৳ and "টাকা". */
export function MoneyInput({
    value,
    onChange,
    invalid,
    placeholder,
    id,
    className,
    disabled,
}: {
    value: number | null;
    onChange: (minor: number | null) => void;
    invalid?: boolean;
    placeholder?: string;
    id?: string;
    className?: string;
    disabled?: boolean;
}) {
    const [text, setText] = React.useState(
        value == null ? '' : formatBDT(value, undefined, { symbol: false }),
    );
    const [focused, setFocused] = React.useState(false);

    React.useEffect(() => {
        if (!focused) {
            setText(
                value == null
                    ? ''
                    : formatBDT(value, undefined, { symbol: false }),
            );
        }
    }, [value, focused]);

    return (
        <Input
            id={id}
            inputMode="decimal"
            prefix="৳"
            value={text}
            invalid={invalid}
            disabled={disabled}
            placeholder={placeholder}
            containerClassName={className}
            onFocus={() => setFocused(true)}
            onBlur={() => {
                setFocused(false);
                const minor =
                    text.trim() === '' ? null : parseTakaToMinor(text);
                onChange(minor);
            }}
            onChange={(e) => {
                setText(e.target.value);
                const minor =
                    e.target.value.trim() === ''
                        ? null
                        : parseTakaToMinor(e.target.value);
                if (minor !== null || e.target.value.trim() === '') {
                    onChange(minor);
                }
            }}
        />
    );
}
