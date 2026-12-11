/**
 * Sidebar / mobile navigation registry — APPENDABLE by every domain (CONVENTIONS §1).
 *
 * Add an entry to `navItems` (or call `registerNavItem()` from your domain module). Order inside a
 * section follows `order` (ascending), then array order. Labels are i18n keys resolved with `t()`.
 *
 *   {
 *       key: 'inbox', labelKey: 'core.nav.inbox', href: '/inbox', icon: Inbox, section: 'main',
 *       counter: 'inbox',          // reads usePage().props.counters.inbox
 *       mobileTab: 1,              // position in the mobile tab bar (max 3 + Home + More)
 *   }
 */
import type { LucideIcon } from 'lucide-react';
import {
    BarChart3,
    Bot,
    BookOpen,
    CreditCard,
    FlaskConical,
    Home,
    Inbox,
    LibraryBig,
    MessageSquareText,
    Package,
    PlayCircle,
    Radio,
    ScrollText,
    Settings2,
    ShoppingBag,
    Sparkles,
    Users,
    UsersRound,
} from 'lucide-react';
import type { WorkspaceRole } from '@/types';

export type NavSection = 'main' | 'ai' | 'setup' | 'footer';

export type NavChild = {
    key: string;
    labelKey: string;
    href: string;
    icon?: LucideIcon;
    /** Extra path prefixes that mark this child active. */
    match?: string[];
};

export type NavItem = {
    key: string;
    /** i18n key, e.g. 'core.nav.inbox' or 'commerce.nav.orders'. */
    labelKey: string;
    href: string;
    icon: LucideIcon;
    section: NavSection;
    order?: number;
    /** Path prefixes that mark the item active (defaults to `href`). */
    match?: string[];
    /** Key in the `counters` shared prop shown as a count pill. */
    counter?: string;
    /** Only show when this feature flag is on (`features[flag]`). */
    feature?: string;
    /** Only show for these workspace roles. */
    roles?: WorkspaceRole[];
    children?: NavChild[];
    /** Position in the mobile bottom tab bar (1 = first). Home and More are fixed. */
    mobileTab?: number;
    /** Grouping inside the mobile "More" sheet (defaults to 'shop'). */
    mobileGroup?: 'shop' | 'app';
};

export const navItems: NavItem[] = [
    {
        key: 'home',
        labelKey: 'core.nav.home',
        href: '/dashboard',
        icon: Home,
        section: 'main',
        order: 10,
        match: ['/dashboard'],
    },
    {
        key: 'inbox',
        labelKey: 'core.nav.inbox',
        href: '/inbox',
        icon: Inbox,
        section: 'main',
        order: 20,
        counter: 'inbox',
        mobileTab: 1,
    },
    {
        key: 'comments',
        labelKey: 'core.nav.comments',
        href: '/comments',
        icon: MessageSquareText,
        section: 'main',
        order: 30,
        counter: 'comments',
    },
    {
        key: 'orders',
        labelKey: 'core.nav.orders',
        href: '/orders',
        icon: ShoppingBag,
        section: 'main',
        order: 40,
        counter: 'orders',
        mobileTab: 2,
    },
    {
        key: 'products',
        labelKey: 'core.nav.products',
        href: '/products',
        icon: Package,
        section: 'main',
        order: 50,
        match: ['/products', '/inventory'],
    },
    {
        key: 'customers',
        labelKey: 'core.nav.customers',
        href: '/customers',
        icon: Users,
        section: 'main',
        order: 60,
    },
    {
        key: 'ai',
        labelKey: 'core.nav.ai_agent',
        href: '/ai/persona',
        icon: Sparkles,
        section: 'ai',
        order: 10,
        match: ['/ai'],
        children: [
            {
                key: 'ai.persona',
                labelKey: 'core.nav.persona',
                href: '/ai/persona',
                icon: Bot,
            },
            {
                key: 'ai.knowledge',
                labelKey: 'core.nav.knowledge',
                href: '/ai/knowledge',
                icon: LibraryBig,
            },
            {
                key: 'ai.playbooks',
                labelKey: 'core.nav.playbooks',
                href: '/ai/playbooks',
                icon: ScrollText,
            },
            {
                key: 'ai.test_lab',
                labelKey: 'core.nav.test_lab',
                href: '/ai/test-lab',
                icon: FlaskConical,
            },
        ],
    },
    {
        // Analytics (Figma 12): after the AI/automation block, before setup items. Owners/admins only.
        key: 'analytics',
        labelKey: 'analytics.nav',
        href: '/analytics',
        icon: BarChart3,
        section: 'setup',
        order: 5,
        roles: ['owner', 'admin'],
        match: ['/analytics'],
        mobileGroup: 'shop',
    },
    {
        key: 'channels',
        labelKey: 'core.nav.channels',
        href: '/channels',
        icon: Radio,
        section: 'setup',
        order: 10,
        roles: ['owner', 'admin'],
    },
    {
        key: 'team',
        labelKey: 'core.nav.team',
        href: '/team',
        icon: UsersRound,
        section: 'setup',
        order: 20,
        roles: ['owner', 'admin'],
    },
    {
        key: 'settings',
        labelKey: 'core.nav.settings',
        href: '/settings',
        icon: Settings2,
        section: 'setup',
        order: 90,
        match: ['/settings'],
    },
    // Billing feature (Figma 14 Billing): footer item next to tutorials, owner/admin only.
    {
        key: 'billing',
        labelKey: 'billing.nav',
        href: '/billing',
        icon: CreditCard,
        section: 'footer',
        order: 20,
        match: ['/billing'],
        roles: ['owner', 'admin'],
        mobileGroup: 'app',
    },
    {
        key: 'tutorials',
        labelKey: 'core.nav.tutorials',
        href: '/tutorials',
        icon: PlayCircle,
        section: 'footer',
        order: 10,
        mobileGroup: 'app',
    },
];

/** Append (or replace by key) a nav item at runtime. */
export function registerNavItem(item: NavItem): void {
    const i = navItems.findIndex((n) => n.key === item.key);

    if (i >= 0) {
        navItems[i] = item;
    } else {
        navItems.push(item);
    }
}

export type NavContext = {
    role?: WorkspaceRole | null;
    features?: Record<string, boolean>;
};

export function visibleNavItems(
    ctx: NavContext,
    section?: NavSection,
): NavItem[] {
    return navItems
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => !section || item.section === section)
        .filter(({ item }) => !item.feature || ctx.features?.[item.feature])
        .filter(
            ({ item }) =>
                !item.roles || !ctx.role || item.roles.includes(ctx.role),
        )
        .sort(
            (a, b) =>
                SECTION_RANK[a.item.section] - SECTION_RANK[b.item.section] ||
                (a.item.order ?? 999) - (b.item.order ?? 999) ||
                a.index - b.index,
        )
        .map(({ item }) => item);
}

function pathOf(href: string): string {
    try {
        return new URL(href, 'http://x').pathname.replace(/\/+$/, '') || '/';
    } catch {
        return href;
    }
}

/** Whether `currentPath` belongs to the item (exact or a sub-path of href / match prefixes). */
export function isNavActive(
    item: { href: string; match?: string[] },
    currentPath: string,
): boolean {
    const path = pathOf(currentPath);

    return [item.href, ...(item.match ?? [])].some((prefix) => {
        const p = pathOf(prefix);

        return path === p || path.startsWith(`${p}/`);
    });
}

export const SECTION_ORDER: NavSection[] = ['main', 'ai', 'setup'];

const SECTION_RANK: Record<NavSection, number> = {
    main: 0,
    ai: 1,
    setup: 2,
    footer: 3,
};

/** Icons re-exported for convenience when domains register items. */
export { BookOpen };
