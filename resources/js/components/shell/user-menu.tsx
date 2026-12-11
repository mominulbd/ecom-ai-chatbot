import { Link, router, usePage } from '@inertiajs/react';
import {
    ChevronDown,
    LogOut,
    ShieldCheck,
    ShieldHalf,
    UserRound,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { logout } from '@/routes';
import { edit as profileEdit } from '@/routes/profile';
import { edit as securityEdit } from '@/routes/security';
import { LocaleSwitcher } from './locale-switcher';
import { ThemeSwitcher } from './theme-switcher';

export function signOut(): void {
    router.flushAll();
    router.post(logout.url());
}

/**
 * User Menu Trigger (Full) — Figma top bar: rounded-full, padding 4/8/4/4, 32px avatar with online dot,
 * name Label/Medium + role Caption (text/tertiary), 16px chevron. Menu: Dropdown Menu 16:768.
 */
export function UserMenu({ compact = false }: { compact?: boolean }) {
    const t = useT();
    const { auth, workspace } = usePage().props;
    const user = auth.user;

    if (!user) {
        return null;
    }

    const role = workspace?.role ? t(`core.roles.${workspace.role}`) : null;

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger
                className={cn(
                    'group flex shrink-0 items-center gap-2 rounded-full py-1 ps-1 text-start transition-colors outline-none hover:bg-hover focus-visible:shadow-focus data-[state=open]:bg-hover',
                    compact ? 'pe-1' : 'pe-2',
                )}
                aria-label={t('core.shell.profile')}
            >
                <Avatar
                    name={user.name}
                    src={user.avatar_url}
                    size="md"
                    status="online"
                />
                {compact ? null : (
                    <>
                        <span className="hidden min-w-0 flex-col xl:flex">
                            <span className="max-w-36 truncate text-label text-primary">
                                {user.name}
                            </span>
                            {role ? (
                                <span className="truncate text-caption text-tertiary">
                                    {role}
                                </span>
                            ) : null}
                        </span>
                        <ChevronDown
                            className="size-4 text-secondary transition-transform group-data-[state=open]:rotate-180"
                            aria-hidden
                        />
                    </>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
                <div className="flex items-center gap-3 px-2 py-2">
                    <Avatar name={user.name} src={user.avatar_url} size="lg" />
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-label-lg text-primary">
                            {user.name}
                        </span>
                        <span className="truncate text-caption text-tertiary">
                            {user.email}
                        </span>
                    </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                    <DropdownMenuItem asChild>
                        <Link href={profileEdit()} prefetch>
                            <UserRound />
                            {t('core.shell.account_settings')}
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href={securityEdit()}>
                            <ShieldCheck />
                            {t('core.shell.security')}
                        </Link>
                    </DropdownMenuItem>
                    {user.is_platform_admin ? (
                        <DropdownMenuItem asChild>
                            <Link href="/admin">
                                <ShieldHalf />
                                {t('core.shell.admin_console')}
                            </Link>
                        </DropdownMenuItem>
                    ) : null}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>
                    {t('core.shell.language')}
                </DropdownMenuLabel>
                <div className="px-2 pb-2">
                    <LocaleSwitcher className="w-full [&>button]:flex-1" />
                </div>
                <DropdownMenuLabel>{t('core.shell.theme')}</DropdownMenuLabel>
                <div className="px-2 pb-2">
                    <ThemeSwitcher
                        showLabels
                        className="w-full [&>button]:flex-1"
                    />
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={signOut}>
                    <LogOut />
                    {t('core.shell.sign_out')}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
