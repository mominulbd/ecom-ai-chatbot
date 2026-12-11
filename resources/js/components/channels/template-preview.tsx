import {
    ExternalLink,
    FileText,
    Image as ImageIcon,
    Phone,
    Reply,
    Video,
} from 'lucide-react';
import { useT } from '@/i18n';
import type { TemplateComponents } from './types';

/** Fill {{n}} with examples; unknown ones stay visible. */
export function fillVars(text: string, values: string[]): string {
    return text.replace(
        /\{\{\s*(\d+)\s*\}\}/g,
        (m, n: string) => values[Number(n) - 1] || m,
    );
}

/** WhatsApp-style bubble preview of a template (legacy components/whatsapp-templates/template-preview). */
export function TemplatePreview({
    components,
    sampleUrl,
}: {
    components: TemplateComponents;
    sampleUrl?: string | null;
}) {
    const t = useT();
    const h = components.header;
    return (
        <div className="rounded-lg bg-subtle p-4">
            <p className="mb-2 text-label-sm text-tertiary">
                {t('channels.templates.form.preview')}
            </p>
            <div className="max-w-[320px] overflow-hidden rounded-lg rounded-tl-none bg-surface shadow-xs">
                {h && h.format !== 'TEXT' ? (
                    sampleUrl && h.format === 'IMAGE' ? (
                        <img
                            src={sampleUrl}
                            alt=""
                            className="aspect-video w-full object-cover"
                        />
                    ) : (
                        <div className="flex aspect-video items-center justify-center bg-muted text-tertiary [&_svg]:size-8">
                            {h.format === 'IMAGE' ? (
                                <ImageIcon aria-hidden />
                            ) : h.format === 'VIDEO' ? (
                                <Video aria-hidden />
                            ) : (
                                <FileText aria-hidden />
                            )}
                        </div>
                    )
                ) : null}
                <div className="flex flex-col gap-1 px-3 py-2">
                    {h && h.format === 'TEXT' && h.text ? (
                        <p className="text-label-lg text-primary">
                            {fillVars(h.text, h.example ? [h.example] : [])}
                        </p>
                    ) : null}
                    <p className="text-body-sm whitespace-pre-wrap text-primary">
                        {fillVars(
                            components.body.text,
                            components.body.examples,
                        ) || '…'}
                    </p>
                    {components.footer?.text ? (
                        <p className="text-caption text-tertiary">
                            {components.footer.text}
                        </p>
                    ) : null}
                </div>
                {components.buttons.length > 0 ? (
                    <div className="divide-y divide-default border-t border-default">
                        {components.buttons.map((b, i) => (
                            <p
                                key={i}
                                className="flex items-center justify-center gap-1.5 py-2 text-label text-link [&_svg]:size-4"
                            >
                                {b.type === 'URL' ? (
                                    <ExternalLink aria-hidden />
                                ) : b.type === 'PHONE_NUMBER' ? (
                                    <Phone aria-hidden />
                                ) : (
                                    <Reply aria-hidden />
                                )}
                                {b.text || '…'}
                            </p>
                        ))}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
