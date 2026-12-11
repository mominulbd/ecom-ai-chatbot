import { Head, Link } from '@inertiajs/react';
import { Construction } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { overview } from '@/routes/admin';

/** Admin modules that ship after L1 (support tickets, WhatsApp slots, evals …). */
export default function AdminComingSoon({
    title,
}: {
    module: string;
    title: string;
}) {
    return (
        <>
            <Head title={`${title} · Admin`} />
            <PageHeader title={title} />
            <EmptyState
                icon={<Construction />}
                title="Not in the private beta yet"
                description="This admin module ships after L1. Everything you need for the beta is in Overview, Tenants and the Platform section."
                actions={
                    <Link
                        href={overview().url}
                        className="text-label text-link hover:underline"
                    >
                        Back to overview
                    </Link>
                }
            />
        </>
    );
}
