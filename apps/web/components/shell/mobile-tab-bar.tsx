"use client";

import { Home, Inbox, LayoutGrid, Package, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { isActivePath } from "./nav-config";

/** Bottom tab bar for phones (< lg): Inbox · Orders · Home · Products · More. */
export function MobileTabBar({ onMore }: { onMore: () => void }) {
  const t = useTranslations("common.nav");
  const fmt = useFormat();
  const pathname = usePathname();
  const { workspaceId } = useSession();
  const counts = useApiQuery("conversationCounts", undefined, { enabled: Boolean(workspaceId) });
  const unread = counts.data?.unread ?? 0;

  const tabs = [
    { key: "inbox", href: "/inbox", Icon: Inbox, badge: unread },
    { key: "orders", href: "/orders", Icon: ShoppingBag },
    { key: "home", href: "/home", Icon: Home },
    { key: "products", href: "/products", Icon: Package },
  ] as const;

  return (
    <nav
      aria-label={t("mainNavigation")}
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      {tabs.map(({ key, href, Icon, ...rest }) => {
        const active = isActivePath(pathname, href);
        const badge = "badge" in rest ? rest.badge : 0;
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-11 font-medium", active ? "text-brand-text" : "text-fg-tertiary")}
          >
            <span className="relative">
              <Icon className="size-5" />
              {badge ? (
                <span className="absolute -end-2.5 -top-1.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-semibold leading-4 text-white">
                  {fmt.digits(badge > 99 ? "99+" : badge)}
                </span>
              ) : null}
            </span>
            {t(key)}
            {active ? <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand" /> : null}
          </Link>
        );
      })}
      <button type="button" onClick={onMore} className="flex h-16 flex-col items-center justify-center gap-1 text-11 font-medium text-fg-tertiary">
        <LayoutGrid className="size-5" />
        {t("openMenu")}
      </button>
    </nav>
  );
}
