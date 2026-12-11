import { SectionHeader } from '@/components/ui/page-header';

/** Starter compatibility: section heading built on the kit SectionHeader (H3 / Title + Body/Small). */
export default function Heading({
    title,
    description,
    variant = 'default',
}: {
    title: string;
    description?: string;
    variant?: 'default' | 'small';
}) {
    return (
        <SectionHeader
            title={title}
            description={description}
            size={variant === 'small' ? 'sm' : 'md'}
            className={variant === 'small' ? '' : 'mb-2'}
        />
    );
}
