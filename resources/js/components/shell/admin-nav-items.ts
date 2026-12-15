/**
 * Admin console navigation (Figma 19 Admin Console, sidebar 33:448). Appendable by the admin domain.
 * Labels are English-only by design (internal console). `counter` reads `counters[key]`.
 * The layout hides items the admin's role cannot view (useAdminAccess().canOpenNav(item.key)), so every
 * new item key must be mapped in ADMIN_NAV_MODULE (resources/js/hooks/use-admin-access.ts).
 */
import type { LucideIcon } from 'lucide-react';
import {
    Activity,
    AlertTriangle,
    BadgeCheck,
    BarChart3,
    Boxes,
    CalendarClock,
    CreditCard,
    Eye,
    FileText,
    FlaskConical,
    Flag,
    Inbox,
    LayoutGrid,
    Megaphone,
    MessageCircle,
    MessageSquare,
    Plus,
    Settings2,
    ShieldCheck,
    Sparkles,
    UserCog,
    Users,
    Video,
    Zap,
} from 'lucide-react';

export type AdminNavItem = {
    key: string;
    label: string;
    href: string;
    icon: LucideIcon;
    counter?: string;
};
export type AdminNavSection = {
    key: string;
    label: string;
    items: AdminNavItem[];
};

export const adminNav: AdminNavSection[] = [
    {
        key: 'operate',
        label: 'Operate',
        items: [
            {
                key: 'overview',
                label: 'Overview',
                href: '/admin',
                icon: LayoutGrid,
            },
            {
                key: 'tenants',
                label: 'Tenants',
                href: '/admin/tenants',
                icon: Users,
            },
            {
                key: 'tickets',
                label: 'Support tickets',
                href: '/admin/tickets',
                icon: Inbox,
                counter: 'admin_tickets',
            },
            {
                key: 'impersonation',
                label: 'Impersonation log',
                href: '/admin/impersonation',
                icon: Eye,
            },
        ],
    },
    {
        key: 'revenue',
        label: 'Revenue',
        items: [
            {
                key: 'plans',
                label: 'Plans & entitlements',
                href: '/admin/billing?tab=plans',
                icon: Boxes,
            },
            {
                key: 'subscriptions',
                label: 'Subscriptions',
                href: '/admin/billing?tab=subscriptions',
                icon: CalendarClock,
            },
            {
                key: 'payments',
                label: 'Payments & invoices',
                href: '/admin/billing?tab=payments',
                icon: CreditCard,
                counter: 'admin_payments',
            },
            {
                key: 'credits',
                label: 'Credit adjustments',
                href: '/admin/credits',
                icon: Plus,
                counter: 'admin_credits',
            },
            {
                key: 'ai_cost',
                label: 'Usage & AI cost',
                href: '/admin/ai-cost',
                icon: BarChart3,
            },
        ],
    },
    {
        key: 'platform',
        label: 'Platform',
        items: [
            {
                key: 'channels',
                label: 'Channel health',
                href: '/admin/channels',
                icon: MessageCircle,
                counter: 'admin_channels',
            },
            {
                key: 'whatsapp',
                label: 'WhatsApp slots',
                href: '/admin/whatsapp',
                icon: MessageSquare,
                counter: 'admin_whatsapp',
            },
            {
                key: 'webhooks',
                label: 'Webhook monitor',
                href: '/admin/webhooks',
                icon: Zap,
            },
            {
                key: 'delivery',
                label: 'Delivery failures',
                href: '/admin/delivery-failures',
                icon: AlertTriangle,
            },
            {
                key: 'system',
                label: 'System health',
                href: '/admin/system',
                icon: Activity,
            },
        ],
    },
    {
        key: 'quality',
        label: 'Quality & content',
        items: [
            {
                key: 'ai_quality',
                label: 'AI quality review',
                href: '/admin/ai-quality',
                icon: Sparkles,
                counter: 'admin_ai_quality',
            },
            {
                key: 'evals',
                label: 'Eval sets',
                href: '/admin/evals',
                icon: FlaskConical,
            },
            {
                key: 'flags',
                label: 'Feature flags',
                href: '/admin/flags',
                icon: Flag,
            },
            {
                key: 'announcements',
                label: 'Announcements',
                href: '/admin/announcements',
                icon: Megaphone,
            },
            {
                key: 'tutorials',
                label: 'Video tutorials',
                href: '/admin/tutorials',
                icon: Video,
            },
        ],
    },
    {
        key: 'governance',
        label: 'Governance',
        items: [
            {
                key: 'compliance',
                label: 'Compliance',
                href: '/admin/compliance',
                icon: ShieldCheck,
                counter: 'admin_compliance',
            },
            {
                key: 'audit',
                label: 'Audit logs',
                href: '/admin/audit',
                icon: FileText,
            },
            {
                key: 'admins',
                label: 'Admin users & roles',
                href: '/admin/admins',
                icon: UserCog,
            },
            {
                key: 'settings',
                label: 'Platform settings',
                href: '/admin/settings',
                icon: Settings2,
            },
        ],
    },
];

export { BadgeCheck };
