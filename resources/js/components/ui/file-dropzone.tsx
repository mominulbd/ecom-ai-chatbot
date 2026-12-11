import { FileText, Upload, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Progress } from './progress';

/**
 * File Upload Dropzone — Figma 10:667: padding 24, gap 12, radius 12, bg/surface + 1px border/strong
 * (dashed); drag-over = brand/primary-subtle + brand/primary border. 40px brand-subtle circle with a 20px
 * upload icon, Label/Large title, Caption hint. Uploading rows: 52px, padding 12, radius 8, border/default.
 */
export interface FileDropzoneProps {
    onFiles: (files: File[]) => void;
    accept?: string;
    multiple?: boolean;
    disabled?: boolean;
    title: React.ReactNode;
    hint?: React.ReactNode;
    className?: string;
    children?: React.ReactNode;
}

export function FileDropzone({ onFiles, accept, multiple, disabled, title, hint, className, children }: FileDropzoneProps) {
    const inputRef = React.useRef<HTMLInputElement>(null);
    const [over, setOver] = React.useState(false);

    return (
        <div className={cn('flex flex-col gap-3', className)}>
            <div
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-disabled={disabled || undefined}
                onClick={() => !disabled && inputRef.current?.click()}
                onKeyDown={(e) => {
                    if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        inputRef.current?.click();
                    }
                }}
                onDragOver={(e) => {
                    e.preventDefault();

                    if (!disabled) {
                        setOver(true);
                    }
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);

                    if (!disabled && e.dataTransfer.files.length) {
                        onFiles(Array.from(e.dataTransfer.files));
                    }
                }}
                className={cn(
                    'flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center outline-none transition-colors focus-visible:shadow-focus',
                    over ? 'border-brand bg-brand-subtle' : 'border-strong bg-surface hover:bg-hover',
                    disabled && 'cursor-not-allowed opacity-60',
                )}
            >
                <span className="flex size-10 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                    <Upload className="size-5" aria-hidden />
                </span>
                <span className="flex flex-col gap-0.5">
                    <span className="text-label-lg text-primary">{title}</span>
                    {hint ? <span className="text-caption text-tertiary">{hint}</span> : null}
                </span>
                <input
                    ref={inputRef}
                    type="file"
                    accept={accept}
                    multiple={multiple}
                    disabled={disabled}
                    className="sr-only"
                    tabIndex={-1}
                    onChange={(e) => {
                        if (e.target.files?.length) {
                            onFiles(Array.from(e.target.files));
                        }

                        e.target.value = '';
                    }}
                />
            </div>
            {children}
        </div>
    );
}

/** One uploading/uploaded file row (Figma Dropzone State=Uploading › File row). */
export function FileUploadRow({
    name,
    progress,
    progressLabel,
    error,
    onRemove,
    removeLabel = 'Remove',
}: {
    name: string;
    progress?: number;
    progressLabel?: React.ReactNode;
    error?: React.ReactNode;
    onRemove?: () => void;
    removeLabel?: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-md border border-default bg-surface p-3">
            <FileText className="size-5 shrink-0 text-secondary" aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-label text-primary">{name}</span>
                {error ? (
                    <span className="text-caption text-danger-text">{error}</span>
                ) : progress !== undefined ? (
                    <Progress value={progress} size="sm" className="h-1.5" />
                ) : null}
            </div>
            {progressLabel ? <span className="shrink-0 text-label-sm text-secondary tabular">{progressLabel}</span> : null}
            {onRemove ? (
                <button
                    type="button"
                    onClick={onRemove}
                    aria-label={removeLabel}
                    className="flex size-6 shrink-0 items-center justify-center rounded-sm text-tertiary outline-none hover:bg-hover hover:text-primary focus-visible:shadow-focus"
                >
                    <X className="size-4" />
                </button>
            ) : null}
        </div>
    );
}
