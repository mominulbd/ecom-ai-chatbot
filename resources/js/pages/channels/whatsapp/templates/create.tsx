import { Head, Link, useForm } from '@inertiajs/react';
import { Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { TemplatePreview } from '@/components/channels/template-preview';
import { channelTitle } from '@/components/channels/channel-meta';
import type { Channel, TemplateComponents } from '@/components/channels/types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { t as translate, useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import channelRoutes from '@/routes/channels';

type Props = {
    channels: Channel[];
    languages: string[];
    limits: Record<string, number>;
    header_media_max: Record<string, number>;
};

type HeaderFormat = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
type ButtonRow = {
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
    text: string;
    url: string;
    example: string;
    phone_number: string;
};

const varCount = (text: string) =>
    new Set([...text.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => m[1])).size;

/** New WhatsApp template with live preview (legacy components/whatsapp-templates/template-form). */
export default function TemplateCreate({ channels, languages, limits }: Props) {
    const t = useT();
    const [headerFormat, setHeaderFormat] =
        React.useState<HeaderFormat>('NONE');
    const [headerText, setHeaderText] = React.useState('');
    const [headerExample, setHeaderExample] = React.useState('');
    const [body, setBody] = React.useState('');
    const [examples, setExamples] = React.useState<string[]>([]);
    const [footer, setFooter] = React.useState('');
    const [buttons, setButtons] = React.useState<ButtonRow[]>([]);
    const [sample, setSample] = React.useState<File | null>(null);
    const sampleUrl = React.useMemo(
        () => (sample ? URL.createObjectURL(sample) : null),
        [sample],
    );
    const bodyRef = React.useRef<HTMLTextAreaElement>(null);

    const form = useForm({
        channel_id: channels[0]?.id ?? '',
        name: '',
        language: 'bn',
        category: 'UTILITY',
        allow_category_change: true,
    });
    const n = varCount(body);
    React.useEffect(
        () =>
            setExamples((ex) =>
                Array.from({ length: n }, (_, i) => ex[i] ?? ''),
            ),
        [n],
    );

    const components: TemplateComponents = {
        header:
            headerFormat === 'NONE'
                ? null
                : headerFormat === 'TEXT'
                  ? {
                        format: 'TEXT',
                        text: headerText,
                        example: headerExample || null,
                    }
                  : {
                        format: headerFormat,
                        example_media_id: null,
                        example_url: null,
                    },
        body: { text: body, examples },
        footer: footer.trim() ? { text: footer } : null,
        buttons: buttons.map((b) =>
            b.type === 'URL'
                ? {
                      type: 'URL',
                      text: b.text,
                      url: b.url,
                      example: b.example || null,
                  }
                : b.type === 'PHONE_NUMBER'
                  ? {
                        type: 'PHONE_NUMBER',
                        text: b.text,
                        phone_number: b.phone_number,
                    }
                  : { type: 'QUICK_REPLY', text: b.text },
        ),
    };

    const addVariable = () => {
        const next = `{{${n + 1}}}`;
        const el = bodyRef.current;
        const pos = el?.selectionStart ?? body.length;
        setBody(body.slice(0, pos) + next + body.slice(pos));
    };
    const addButton = (type: ButtonRow['type']) =>
        setButtons([
            ...buttons,
            {
                type,
                text: '',
                url: 'https://',
                example: '',
                phone_number: '+880',
            },
        ]);
    const setButton = (i: number, patch: Partial<ButtonRow>) =>
        setButtons(buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)));
    const err = (key: string) =>
        (form.errors as Record<string, string | undefined>)[key];

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((d) => ({
            ...d,
            components: JSON.stringify(components),
            ...(sample ? { header_sample: sample } : {}),
        }));
        form.post(channelRoutes.templates.store().url, {
            forceFormData: true,
            preserveScroll: true,
        });
    };

    return (
        <>
            <Head title={t('channels.templates.form.title')} />
            <form
                onSubmit={submit}
                className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-6 sm:px-8"
            >
                <PageHeader
                    title={t('channels.templates.form.title')}
                    description={t('channels.templates.subtitle')}
                />
                {form.hasErrors && err('components') ? (
                    <Alert type="error" description={err('components')} />
                ) : null}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
                    <div className="flex flex-col gap-6">
                        <Card className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                            <Field
                                label={t('channels.templates.form.channel')}
                                error={err('channel_id')}
                                required
                            >
                                <Select
                                    value={form.data.channel_id}
                                    onValueChange={(v) =>
                                        form.setData('channel_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {channels.map((c) => (
                                            <SelectItem key={c.id} value={c.id}>
                                                {channelTitle(c)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field
                                label={t('channels.templates.form.name')}
                                hint={t('channels.templates.form.name_hint')}
                                error={err('name')}
                                required
                            >
                                <Input
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData(
                                            'name',
                                            e.target.value
                                                .toLowerCase()
                                                .replace(/[^a-z0-9_]/g, '_'),
                                        )
                                    }
                                    maxLength={limits.name}
                                    className="font-mono-id"
                                />
                            </Field>
                            <Field
                                label={t('channels.templates.form.language')}
                                error={err('language')}
                                required
                            >
                                <Select
                                    value={form.data.language}
                                    onValueChange={(v) =>
                                        form.setData('language', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {languages.map((l) => (
                                            <SelectItem key={l} value={l}>
                                                {t(
                                                    `channels.templates.languages.${l}`,
                                                )}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field
                                label={t('channels.templates.form.category')}
                                hint={t(
                                    'channels.templates.form.category_hint',
                                )}
                                error={err('category')}
                                required
                            >
                                <Select
                                    value={form.data.category}
                                    onValueChange={(v) =>
                                        form.setData('category', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="UTILITY">
                                            {t(
                                                'channels.templates.category.UTILITY',
                                            )}
                                        </SelectItem>
                                        <SelectItem value="MARKETING">
                                            {t(
                                                'channels.templates.category.MARKETING',
                                            )}
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>
                            <div className="sm:col-span-2">
                                <Switch
                                    checked={form.data.allow_category_change}
                                    onCheckedChange={(v) =>
                                        form.setData('allow_category_change', v)
                                    }
                                    label={t(
                                        'channels.templates.form.allow_category_change',
                                    )}
                                />
                            </div>
                        </Card>

                        <Card className="flex flex-col gap-4 p-5">
                            <h2 className="text-title text-primary">
                                {t('channels.templates.form.header')}
                            </h2>
                            <SegmentedControl<HeaderFormat>
                                label={t('channels.templates.form.header')}
                                value={headerFormat}
                                onValueChange={setHeaderFormat}
                                options={(
                                    [
                                        'NONE',
                                        'TEXT',
                                        'IMAGE',
                                        'VIDEO',
                                        'DOCUMENT',
                                    ] as const
                                ).map((f) => ({
                                    value: f,
                                    label: t(
                                        `channels.templates.form.header_${f === 'NONE' ? 'none' : f.toLowerCase()}`,
                                    ),
                                }))}
                            />
                            {headerFormat === 'TEXT' ? (
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field
                                        label={t(
                                            'channels.templates.form.header_text',
                                        )}
                                        error={err('components.header.text')}
                                        hint={t(
                                            'channels.templates.form.chars',
                                            {
                                                count: headerText.length,
                                                max: limits.header_text,
                                            },
                                        )}
                                    >
                                        <Input
                                            value={headerText}
                                            onChange={(e) =>
                                                setHeaderText(e.target.value)
                                            }
                                            maxLength={limits.header_text}
                                        />
                                    </Field>
                                    {varCount(headerText) > 0 ? (
                                        <Field
                                            label={t(
                                                'channels.templates.form.header_text_example',
                                            )}
                                            error={err(
                                                'components.header.example',
                                            )}
                                        >
                                            <Input
                                                value={headerExample}
                                                onChange={(e) =>
                                                    setHeaderExample(
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </Field>
                                    ) : null}
                                </div>
                            ) : headerFormat !== 'NONE' ? (
                                <Field
                                    label={t(
                                        'channels.templates.form.header_sample',
                                    )}
                                    error={
                                        err('header_sample') ??
                                        err(
                                            'components.header.example_media_id',
                                        )
                                    }
                                >
                                    {() => (
                                        <FileDropzone
                                            title={
                                                sample
                                                    ? sample.name
                                                    : t(
                                                          'channels.templates.form.header_sample',
                                                      )
                                            }
                                            accept={
                                                headerFormat === 'IMAGE'
                                                    ? 'image/jpeg,image/png'
                                                    : headerFormat === 'VIDEO'
                                                      ? 'video/mp4'
                                                      : 'application/pdf'
                                            }
                                            onFiles={(files: File[]) =>
                                                setSample(files[0] ?? null)
                                            }
                                        />
                                    )}
                                </Field>
                            ) : null}
                        </Card>

                        <Card className="flex flex-col gap-4 p-5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-title text-primary">
                                    {t('channels.templates.form.body')}
                                </h2>
                                <Button
                                    type="button"
                                    variant="brand-subtle"
                                    size="xs"
                                    onClick={addVariable}
                                >
                                    <Plus aria-hidden />
                                    {t('channels.templates.form.add_variable')}
                                </Button>
                            </div>
                            <Field
                                hint={`${t('channels.templates.form.body_hint')} · ${t('channels.templates.form.chars', { count: body.length, max: limits.body })}`}
                                error={err('components.body.text')}
                            >
                                <Textarea
                                    ref={bodyRef}
                                    rows={6}
                                    value={body}
                                    onChange={(e) => setBody(e.target.value)}
                                    maxLength={limits.body}
                                />
                            </Field>
                            {examples.length > 0 ? (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    {examples.map((ex, i) => (
                                        <Field
                                            key={i}
                                            label={t(
                                                'channels.templates.form.example',
                                                {
                                                    n: localizeDigits(
                                                        String(i + 1),
                                                    ),
                                                },
                                            )}
                                            error={
                                                err(
                                                    `components.body.examples.${i}`,
                                                ) ??
                                                (i === 0
                                                    ? err(
                                                          'components.body.examples',
                                                      )
                                                    : undefined)
                                            }
                                        >
                                            <Input
                                                value={ex}
                                                onChange={(e) =>
                                                    setExamples(
                                                        examples.map((x, j) =>
                                                            j === i
                                                                ? e.target.value
                                                                : x,
                                                        ),
                                                    )
                                                }
                                            />
                                        </Field>
                                    ))}
                                </div>
                            ) : null}
                            <Field
                                label={t('channels.templates.form.footer')}
                                error={err('components.footer.text')}
                            >
                                <Input
                                    value={footer}
                                    onChange={(e) => setFooter(e.target.value)}
                                    maxLength={limits.footer}
                                />
                            </Field>
                        </Card>

                        <Card className="flex flex-col gap-4 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-title text-primary">
                                    {t('channels.templates.form.buttons')}
                                </h2>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="xs"
                                        onClick={() => addButton('QUICK_REPLY')}
                                        disabled={buttons.length >= 10}
                                    >
                                        <Plus aria-hidden />
                                        {t(
                                            'channels.templates.form.add_quick_reply',
                                        )}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="xs"
                                        onClick={() => addButton('URL')}
                                        disabled={
                                            buttons.filter(
                                                (b) => b.type === 'URL',
                                            ).length >= 2
                                        }
                                    >
                                        <Plus aria-hidden />
                                        {t('channels.templates.form.add_url')}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="xs"
                                        onClick={() =>
                                            addButton('PHONE_NUMBER')
                                        }
                                        disabled={buttons.some(
                                            (b) => b.type === 'PHONE_NUMBER',
                                        )}
                                    >
                                        <Plus aria-hidden />
                                        {t('channels.templates.form.add_phone')}
                                    </Button>
                                </div>
                            </div>
                            {err('components.buttons') ? (
                                <p className="text-body-sm text-danger-text">
                                    {err('components.buttons')}
                                </p>
                            ) : null}
                            {buttons.map((b, i) => (
                                <div
                                    key={i}
                                    className="grid grid-cols-1 items-end gap-3 rounded-md border border-default p-3 sm:grid-cols-[1fr_1fr_auto]"
                                >
                                    <Field
                                        label={t(
                                            'channels.templates.form.button_text',
                                        )}
                                        error={err(
                                            `components.buttons.${i}.text`,
                                        )}
                                    >
                                        <Input
                                            value={b.text}
                                            onChange={(e) =>
                                                setButton(i, {
                                                    text: e.target.value,
                                                })
                                            }
                                            maxLength={limits.button_text}
                                        />
                                    </Field>
                                    {b.type === 'URL' ? (
                                        <Field
                                            label={t(
                                                'channels.templates.form.button_url',
                                            )}
                                            error={err(
                                                `components.buttons.${i}.url`,
                                            )}
                                        >
                                            <Input
                                                value={b.url}
                                                onChange={(e) =>
                                                    setButton(i, {
                                                        url: e.target.value,
                                                    })
                                                }
                                            />
                                        </Field>
                                    ) : b.type === 'PHONE_NUMBER' ? (
                                        <Field
                                            label={t(
                                                'channels.templates.form.button_phone',
                                            )}
                                            error={err(
                                                `components.buttons.${i}.phone_number`,
                                            )}
                                        >
                                            <Input
                                                value={b.phone_number}
                                                onChange={(e) =>
                                                    setButton(i, {
                                                        phone_number:
                                                            e.target.value,
                                                    })
                                                }
                                            />
                                        </Field>
                                    ) : (
                                        <span />
                                    )}
                                    <Button
                                        type="button"
                                        variant="danger-ghost"
                                        size="icon"
                                        className="size-10"
                                        aria-label={t(
                                            'channels.templates.form.remove',
                                        )}
                                        onClick={() =>
                                            setButtons(
                                                buttons.filter(
                                                    (_, j) => j !== i,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2 aria-hidden />
                                    </Button>
                                    {b.type === 'URL' &&
                                    /\{\{\s*1\s*\}\}$/.test(b.url) ? (
                                        <Field
                                            label={t(
                                                'channels.templates.form.button_url_example',
                                            )}
                                            error={err(
                                                `components.buttons.${i}.example`,
                                            )}
                                            className="sm:col-span-3"
                                        >
                                            <Input
                                                value={b.example}
                                                onChange={(e) =>
                                                    setButton(i, {
                                                        example: e.target.value,
                                                    })
                                                }
                                            />
                                        </Field>
                                    ) : null}
                                </div>
                            ))}
                        </Card>
                    </div>

                    <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
                        <TemplatePreview
                            components={components}
                            sampleUrl={
                                headerFormat === 'IMAGE' ? sampleUrl : null
                            }
                        />
                        <div className="flex gap-2">
                            <Button type="button" variant="secondary" asChild>
                                <Link
                                    href={channelRoutes.templates.index().url}
                                >
                                    {t('channels.templates.form.cancel')}
                                </Link>
                            </Button>
                            <Button
                                type="submit"
                                className="min-w-0 flex-1"
                                loading={form.processing}
                                disabled={!form.data.name || !body.trim()}
                            >
                                {t('channels.templates.form.submit')}
                            </Button>
                        </div>
                    </aside>
                </div>
            </form>
        </>
    );
}

TemplateCreate.layout = () => ({
    breadcrumbs: [
        { label: translate('channels.title'), href: channelRoutes.index().url },
        {
            label: translate('channels.templates.title'),
            href: channelRoutes.templates.index().url,
        },
        {
            label: translate('channels.templates.form.title'),
            href: channelRoutes.templates.create().url,
        },
    ],
});
