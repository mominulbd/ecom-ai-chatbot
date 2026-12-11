import {
    Clock,
    FileText,
    Image as ImageIcon,
    Lock,
    Paperclip,
    RotateCw,
    Send,
    ShoppingBag,
    Sparkles,
    StickyNote,
    X,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import {
    Button,
    IconButton,
    Input,
    Popover,
    PopoverContent,
    PopoverTrigger,
    Textarea,
    toast,
} from '@/components/ui';
import { useT } from '@/i18n';
import { formatCountdown } from '@/lib/format';
import { cn } from '@/lib/utils';
import { send as sendTemplate } from '@/routes/channels/templates';
import { suggest } from '@/routes/inbox/conversations';
import type { Conversation, Template } from './types';
import { jsonFetch, useNow } from './utils';

const QUICK_REPLIES = [
    'address',
    'price',
    'stock',
    'bkash',
    'exchange',
    'confirm',
] as const;

export type ComposerSubmit = {
    mode: 'reply' | 'note';
    text: string;
    files: File[];
};

/** 24h window chip ("২৪ঘ উইন্ডো · ২৩:৪১"), warning under 2 h, danger when closed. */
export function WindowChip({
    conversation,
    compact,
}: {
    conversation: Conversation;
    compact?: boolean;
}) {
    const t = useT();
    const now = useNow(30_000);
    const exp = conversation.window.expires_at;
    const left = exp ? formatCountdown(exp, undefined, new Date(now)) : null;
    const ms = exp ? new Date(exp).getTime() - now : 0;
    const open = conversation.window.is_open && left !== null;

    return (
        <span
            className={cn(
                'inline-flex h-6 items-center gap-1 rounded-full px-2 text-label-sm whitespace-nowrap tabular',
                !open
                    ? 'bg-danger-subtle text-danger-text'
                    : ms < 2 * 3600_000
                      ? 'bg-warning-subtle text-warning-text'
                      : 'bg-subtle text-secondary',
            )}
        >
            <Clock className="size-3.5" />
            {open
                ? compact
                    ? left
                    : t('inbox.thread.window_left', { time: left ?? '' })
                : t('inbox.thread.window_closed')}
        </span>
    );
}

/**
 * Reply/note composer (Figma 04 Inbox composer card): reply ⇄ internal note tabs, 24h window chip,
 * AI suggestion box, quick-reply chips, attachments, and the WhatsApp template fallback.
 */
export function Composer({
    conversation,
    templates,
    sending,
    onSubmit,
    onTyping,
    createOrderHref,
    mobile,
}: {
    conversation: Conversation;
    templates: Template[];
    sending: boolean;
    onSubmit: (s: ComposerSubmit) => Promise<boolean> | boolean;
    onTyping?: () => void;
    createOrderHref?: string | null;
    mobile?: boolean;
}) {
    const t = useT();
    const [mode, setMode] = React.useState<'reply' | 'note'>('reply');
    const [text, setText] = React.useState('');
    const [files, setFiles] = React.useState<File[]>([]);
    const [suggestion, setSuggestion] = React.useState<string | null>(null);
    const [suggesting, setSuggesting] = React.useState(false);
    const fileRef = React.useRef<HTMLInputElement>(null);
    const imageRef = React.useRef<HTMLInputElement>(null);
    const areaRef = React.useRef<HTMLTextAreaElement>(null);
    const now = useNow(30_000);
    const windowOpen =
        conversation.window.is_open &&
        (!conversation.window.expires_at ||
            new Date(conversation.window.expires_at).getTime() > now);
    const closed = mode === 'reply' && !windowOpen;
    const isWa = conversation.channel_type === 'whatsapp';

    React.useEffect(() => {
        setText('');
        setFiles([]);
        setSuggestion(null);
        setMode('reply');
    }, [conversation.id]);

    const askAi = async () => {
        setSuggesting(true);

        try {
            const res = await jsonFetch<{ text: string }>(
                suggest.url(conversation.id),
                'POST',
            );
            setSuggestion(res.text);
        } catch (e) {
            toast.error(
                (e as Error).message || t('inbox.errors.ai_unavailable'),
            );
        } finally {
            setSuggesting(false);
        }
    };

    const submit = async () => {
        const body = text.trim();

        if ((!body && files.length === 0) || sending || closed) {
            return;
        }

        const ok = await onSubmit({
            mode,
            text: body,
            files: mode === 'note' ? [] : files,
        });

        if (ok !== false) {
            setText('');
            setFiles([]);
            setSuggestion(null);
        }
    };

    const addFiles = (list: FileList | null) => {
        if (list) {
            setFiles((f) => [...f, ...Array.from(list)].slice(0, 5));
        }
    };

    return (
        <div
            className={cn(
                'shrink-0 bg-surface',
                mobile ? 'border-t border-default px-3 pt-2 pb-3' : 'px-6 pb-5',
            )}
        >
            <div
                className={cn(
                    'rounded-lg border bg-surface',
                    mode === 'note'
                        ? 'border-dashed border-warning bg-warning-subtle/40'
                        : 'border-strong',
                    closed && 'border-danger/40',
                )}
            >
                {!mobile ? (
                    <div className="flex items-center gap-1 border-b border-subtle px-2 pt-1">
                        {(['reply', 'note'] as const).map((m) => (
                            <button
                                key={m}
                                type="button"
                                onClick={() => setMode(m)}
                                className={cn(
                                    'relative flex h-9 items-center gap-1.5 px-2.5 text-label',
                                    mode === m
                                        ? 'text-primary after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand'
                                        : 'text-secondary hover:text-primary',
                                    m === 'note' &&
                                        mode === m &&
                                        'after:bg-warning',
                                )}
                            >
                                {m === 'note' ? (
                                    <StickyNote className="size-4" />
                                ) : null}
                                {t(`inbox.composer.${m}`)}
                            </button>
                        ))}
                        <span className="ms-auto">
                            {mode === 'reply' ? (
                                <WindowChip conversation={conversation} />
                            ) : (
                                <span className="inline-flex items-center gap-1 text-label-sm text-warning-text">
                                    <Lock className="size-3.5" />
                                    {t('inbox.thread.internal_note')}
                                </span>
                            )}
                        </span>
                    </div>
                ) : null}

                {closed ? (
                    <div className="flex flex-col gap-2 px-3.5 py-3">
                        <div className="text-label text-danger-text">
                            {t('inbox.composer.window_closed_title')}
                        </div>
                        <p className="text-body-sm text-secondary">
                            {t(
                                isWa
                                    ? 'inbox.composer.window_closed_whatsapp'
                                    : 'inbox.composer.window_closed_messenger',
                            )}
                        </p>
                        {isWa ? (
                            templates.length > 0 ? (
                                <div className="flex flex-col gap-1.5">
                                    <div className="text-label-sm text-tertiary">
                                        {t('inbox.composer.templates_title')}
                                    </div>
                                    {templates.slice(0, 4).map((tpl) => (
                                        <TemplateRow
                                            key={tpl.id}
                                            template={tpl}
                                            conversationId={conversation.id}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <p className="text-caption text-tertiary">
                                    {t('inbox.composer.no_templates')}
                                </p>
                            )
                        ) : null}
                        <div>
                            <Button
                                size="xs"
                                variant="ghost"
                                leadingIcon={<StickyNote />}
                                onClick={() => setMode('note')}
                            >
                                {t('inbox.composer.write_note')}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        {mode === 'reply' && suggestion !== null ? (
                            <div className="mx-3 mt-3 rounded-md bg-accent-subtle/60 px-3.5 py-3">
                                <div className="mb-1 flex items-center gap-1.5 text-label-sm text-accent-text">
                                    <Sparkles className="size-3.5" />
                                    {t('inbox.composer.ai_suggestion')}
                                    <button
                                        type="button"
                                        className="rounded ms-auto p-0.5 hover:bg-hover"
                                        aria-label={t('inbox.composer.dismiss')}
                                        onClick={() => setSuggestion(null)}
                                    >
                                        <X className="size-3.5" />
                                    </button>
                                </div>
                                <p className="text-body whitespace-pre-wrap text-primary">
                                    {suggestion}
                                </p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    <Button
                                        size="xs"
                                        variant="ai"
                                        onClick={() => {
                                            setText(suggestion);
                                            setSuggestion(null);
                                            areaRef.current?.focus();
                                        }}
                                    >
                                        {t('inbox.composer.use')}
                                    </Button>
                                    <Button
                                        size="xs"
                                        variant="secondary"
                                        onClick={() => {
                                            setText(suggestion);
                                            setSuggestion(null);
                                            areaRef.current?.focus();
                                        }}
                                    >
                                        {t('inbox.composer.edit')}
                                    </Button>
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        leadingIcon={<RotateCw />}
                                        loading={suggesting}
                                        onClick={askAi}
                                    >
                                        {t('inbox.composer.regenerate')}
                                    </Button>
                                </div>
                            </div>
                        ) : null}
                        {mode === 'reply' && !closed ? (
                            <div className="scrollbar-none flex gap-2 overflow-x-auto px-3 pt-3">
                                {QUICK_REPLIES.map((k) => (
                                    <button
                                        key={k}
                                        type="button"
                                        onClick={() => {
                                            setText(
                                                t(
                                                    `inbox.composer.qr.${k}_text`,
                                                ),
                                            );
                                            areaRef.current?.focus();
                                        }}
                                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-default bg-surface px-3 text-label-sm text-primary hover:bg-hover"
                                    >
                                        <Zap className="size-3.5 text-accent" />
                                        {t(`inbox.composer.qr.${k}`)}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                        {files.length > 0 ? (
                            <div className="flex flex-wrap gap-2 px-3 pt-2">
                                {files.map((f, i) => (
                                    <span
                                        key={i}
                                        className="inline-flex h-7 max-w-52 items-center gap-1.5 rounded-md bg-subtle ps-2 pe-1 text-label-sm text-primary"
                                    >
                                        <Paperclip className="size-3.5 shrink-0" />
                                        <span className="truncate">
                                            {f.name}
                                        </span>
                                        <button
                                            type="button"
                                            aria-label={t(
                                                'inbox.composer.remove_file',
                                                { name: f.name },
                                            )}
                                            className="rounded p-0.5 hover:bg-hover"
                                            onClick={() =>
                                                setFiles((x) =>
                                                    x.filter((_, j) => j !== i),
                                                )
                                            }
                                        >
                                            <X className="size-3.5" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        <Textarea
                            ref={areaRef}
                            autoResize
                            rows={mobile ? 1 : 2}
                            maxRows={8}
                            value={text}
                            maxLength={4000}
                            onChange={(e) => {
                                setText(e.target.value);
                                onTyping?.();
                            }}
                            onKeyDown={(e) => {
                                if (
                                    e.key === 'Enter' &&
                                    !e.shiftKey &&
                                    !e.nativeEvent.isComposing
                                ) {
                                    e.preventDefault();
                                    void submit();
                                }
                            }}
                            placeholder={t(
                                mode === 'note'
                                    ? 'inbox.composer.note_placeholder'
                                    : mobile
                                      ? 'inbox.composer.placeholder_mobile'
                                      : 'inbox.composer.placeholder',
                            )}
                            aria-label={t(
                                mode === 'note'
                                    ? 'inbox.composer.note'
                                    : 'inbox.composer.reply',
                            )}
                            className={cn(
                                'resize-none border-0 bg-transparent shadow-none focus-visible:shadow-none',
                                mobile ? 'min-h-10 py-2' : 'min-h-16',
                            )}
                        />
                        <div className="flex items-center gap-0.5 px-2 pb-2">
                            {mode === 'reply' ? (
                                <>
                                    <IconButton
                                        size="sm"
                                        label={t('inbox.composer.attach')}
                                        icon={<Paperclip />}
                                        onClick={() => fileRef.current?.click()}
                                    />
                                    <IconButton
                                        size="sm"
                                        label={t('inbox.composer.image')}
                                        icon={<ImageIcon />}
                                        onClick={() =>
                                            imageRef.current?.click()
                                        }
                                    />
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <IconButton
                                                size="sm"
                                                label={t(
                                                    'inbox.composer.quick_replies',
                                                )}
                                                icon={<Zap />}
                                            />
                                        </PopoverTrigger>
                                        <PopoverContent
                                            align="start"
                                            className="w-72 p-1"
                                        >
                                            {QUICK_REPLIES.map((k) => (
                                                <button
                                                    key={k}
                                                    type="button"
                                                    className="flex w-full flex-col rounded-md px-2.5 py-2 text-start hover:bg-hover"
                                                    onClick={() =>
                                                        setText(
                                                            t(
                                                                `inbox.composer.qr.${k}_text`,
                                                            ),
                                                        )
                                                    }
                                                >
                                                    <span className="text-label text-primary">
                                                        {t(
                                                            `inbox.composer.qr.${k}`,
                                                        )}
                                                    </span>
                                                    <span className="line-clamp-1 text-caption text-secondary">
                                                        {t(
                                                            `inbox.composer.qr.${k}_text`,
                                                        )}
                                                    </span>
                                                </button>
                                            ))}
                                        </PopoverContent>
                                    </Popover>
                                    {createOrderHref ? (
                                        <IconButton
                                            size="sm"
                                            label={t(
                                                'inbox.composer.create_order',
                                            )}
                                            icon={<ShoppingBag />}
                                            onClick={() =>
                                                (window.location.href =
                                                    createOrderHref)
                                            }
                                        />
                                    ) : null}
                                    <Button
                                        size="sm"
                                        variant="ai-subtle"
                                        leadingIcon={<Sparkles />}
                                        loading={suggesting}
                                        onClick={askAi}
                                        className="ms-1"
                                    >
                                        {mobile
                                            ? null
                                            : t('inbox.composer.ai_suggest')}
                                    </Button>
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        multiple
                                        hidden
                                        onChange={(e) => {
                                            addFiles(e.target.files);
                                            e.target.value = '';
                                        }}
                                    />
                                    <input
                                        ref={imageRef}
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        hidden
                                        onChange={(e) => {
                                            addFiles(e.target.files);
                                            e.target.value = '';
                                        }}
                                    />
                                </>
                            ) : null}
                            <div className="ms-auto flex items-center gap-2">
                                {mode === 'reply' &&
                                conversation.ai_mode === 'ai' &&
                                !mobile ? (
                                    <span className="hidden text-caption text-tertiary xl:inline">
                                        {t('inbox.composer.takes_over')}
                                    </span>
                                ) : null}
                                {mobile ? (
                                    <WindowChip
                                        conversation={conversation}
                                        compact
                                    />
                                ) : null}
                                <Button
                                    size="sm"
                                    onClick={submit}
                                    loading={sending}
                                    disabled={
                                        !text.trim() && files.length === 0
                                    }
                                    leadingIcon={<Send />}
                                >
                                    {t(
                                        mode === 'note'
                                            ? 'inbox.composer.add_note'
                                            : 'inbox.composer.send',
                                    )}
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

/** Distinct `{{1}}` / `{{name}}` placeholders in a template body, in order of first use. */
function templateVariables(body: string | null): string[] {
    if (!body) {
        return [];
    }

    return [
        ...new Set(
            [...body.matchAll(/\{\{\s*([\w]+)\s*\}\}/g)].map((m) => m[1]),
        ),
    ];
}

/** One approved WhatsApp template: shows the body, collects variable values, then sends it (outside the 24h window). */
function TemplateRow({
    template,
    conversationId,
}: {
    template: Template;
    conversationId: string;
}) {
    const t = useT();
    const vars = React.useMemo(
        () => templateVariables(template.body),
        [template.body],
    );
    const [open, setOpen] = React.useState(false);
    const [values, setValues] = React.useState<Record<string, string>>({});
    const [busy, setBusy] = React.useState(false);
    const ready = vars.every((v) => (values[v] ?? '').trim() !== '');

    const submit = async () => {
        if (vars.length > 0 && !open) {
            setOpen(true);

            return;
        }

        setBusy(true);

        try {
            await jsonFetch(sendTemplate.url(conversationId), 'POST', {
                template_id: template.id,
                parameters:
                    vars.length > 0
                        ? { body: vars.map((v) => values[v].trim()) }
                        : undefined,
                client_message_id: crypto.randomUUID(),
            });
            toast.success(t('inbox.composer.template_sent'));
            setOpen(false);
            setValues({});
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex flex-col gap-2 rounded-md border border-default px-2.5 py-2">
            <div className="flex items-start gap-2">
                <FileText className="mt-0.5 size-4 shrink-0 text-secondary" />
                <div className="min-w-0 flex-1">
                    <div className="text-label">
                        {template.name}{' '}
                        <span className="text-caption text-tertiary">
                            · {template.language}
                        </span>
                    </div>
                    {template.body ? (
                        <p className="line-clamp-2 text-caption text-secondary">
                            {template.body}
                        </p>
                    ) : null}
                </div>
                <Button
                    size="xs"
                    variant="secondary"
                    loading={busy}
                    disabled={open && !ready}
                    onClick={submit}
                >
                    {t('inbox.composer.send_template')}
                </Button>
            </div>
            {open ? (
                <div className="flex flex-col gap-1.5">
                    {vars.map((v) => (
                        <Input
                            key={v}
                            value={values[v] ?? ''}
                            placeholder={`{{${v}}}`}
                            aria-label={`{{${v}}}`}
                            onChange={(e) =>
                                setValues((prev) => ({
                                    ...prev,
                                    [v]: e.target.value,
                                }))
                            }
                        />
                    ))}
                </div>
            ) : null}
        </div>
    );
}
