"use client";

import { BookOpen, ChevronsUpDown, LogOut, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { signOutAndRedirect } from "@/lib/auth-client";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { LanguageToggle } from "./language-toggle";
import { ThemeSegmented } from "./theme-toggle";

type Availability = "online" | "away" | "offline";

/**
 * Avatar + name trigger with account menu: availability, language, theme, settings, sign out.
 * `variant="sidebar"` renders the full row for the dark sidebar footer; `"compact"` an avatar button.
 */
export function UserMenu({ variant = "sidebar", collapsed }: { variant?: "sidebar" | "compact"; collapsed?: boolean }) {
  const t = useTranslations("common");
  const toastError = useToastError();
  const invalidate = useInvalidate();
  const { me, workspace, isPlatformAdmin } = useSession();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Fetch my membership lazily (only when the menu opens) to show the current availability.
  const members = useApiQuery("listMembers", undefined, { enabled: open && Boolean(workspace), staleTime: 30_000 });
  const mine = members.data?.items.find((m) => m.userId === me.user.id);
  const availability: Availability = mine?.availability ?? "online";
  const setAvailability = useApiMutation("updateMyAvailability", {
    onSuccess: () => invalidate("listMembers"),
    onError: (e) => toastError(t("errors.unknown"), e),
  });

  const statusDot = { online: "bg-success", away: "bg-warning", offline: "bg-fg-disabled" } as const;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={t("userMenu.openMenu")}
        className={cn(
          "group flex items-center gap-2.5 rounded-lg text-start transition-colors focus-visible:shadow-focus focus-visible:outline-none",
          variant === "sidebar" && !collapsed && "w-full p-2 hover:bg-white/[0.06] data-[state=open]:bg-white/[0.06]",
          variant === "sidebar" && collapsed && "mx-auto p-1 hover:bg-white/[0.06]",
          variant === "compact" && "rounded-full p-0.5 hover:ring-2 hover:ring-line data-[state=open]:ring-2 data-[state=open]:ring-brand/40",
        )}
      >
        <Avatar name={me.user.name} src={me.user.image} size="sm" status={mine?.availability ?? "online"} />
        {variant === "sidebar" && !collapsed ? (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-13 font-medium text-white">{me.user.name}</span>
              <span className="truncate text-11 text-slate-400">{me.user.email}</span>
            </span>
            <ChevronsUpDown className="size-4 text-slate-500 group-hover:text-slate-300" />
          </>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "compact" ? "end" : "start"} side={variant === "sidebar" ? "top" : "bottom"} className="w-72">
        <div className="flex items-center gap-3 px-2 py-2.5">
          <Avatar name={me.user.name} src={me.user.image} size="md" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{me.user.name}</span>
            <span className="truncate text-xs text-fg-tertiary">{me.user.email}</span>
          </div>
        </div>
        {workspace ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t("userMenu.availability")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={availability}
              onValueChange={(v) => setAvailability.mutate({ body: { availability: v as Availability } })}
            >
              {(["online", "away", "offline"] as const).map((a) => (
                <DropdownMenuRadioItem key={a} value={a} onSelect={(e) => e.preventDefault()}>
                  <span className={cn("size-2 rounded-full", statusDot[a])} />
                  {t(`userMenu.${a}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <div className="flex flex-col gap-2.5 px-2 py-2">
          <div className="flex items-center justify-between gap-2 text-13 text-fg-secondary">
            {t("language.label")}
            <LanguageToggle persist />
          </div>
          <div className="flex items-center justify-between gap-2 text-13 text-fg-secondary">
            {t("theme.label")}
            <ThemeSegmented />
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings />
            {t("userMenu.settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/tutorials">
            <BookOpen />
            {t("userMenu.tutorials")}
          </Link>
        </DropdownMenuItem>
        {isPlatformAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <ShieldCheck />
              {t("userMenu.adminConsole")}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          destructive
          icon={<LogOut />}
          disabled={signingOut}
          onSelect={async (e) => {
            e.preventDefault();
            setSigningOut(true);
            toast.loading(t("userMenu.signingOut"));
            await signOutAndRedirect("/login");
          }}
        >
          {signingOut ? t("userMenu.signingOut") : t("userMenu.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
