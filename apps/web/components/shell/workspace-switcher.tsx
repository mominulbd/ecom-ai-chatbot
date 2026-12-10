"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip } from "@/components/ui/tooltip";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

/** Workspace switcher (sidebar top). Rendered on the always-dark sidebar surface. */
export function WorkspaceSwitcher({ collapsed }: { collapsed?: boolean }) {
  const t = useTranslations("common");
  const { me, workspace, switchWorkspace, switching } = useSession();
  const name = workspace?.name ?? t("workspace.label");

  const trigger = (
    <DropdownMenuTrigger
      className={cn(
        "group flex w-full items-center gap-2.5 rounded-lg border border-sidebar-line bg-sidebar-elevated text-start transition-colors",
        "hover:bg-white/[0.07] focus-visible:shadow-focus focus-visible:outline-none data-[state=open]:bg-white/[0.07]",
        collapsed ? "size-10 justify-center p-0" : "p-2",
      )}
      aria-label={t("workspace.switch")}
    >
      <Avatar name={name} src={workspace?.logoUrl} size="sm" shape="square" />
      {collapsed ? null : (
        <>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-white">{name}</span>
            <span className="truncate text-11 text-slate-400">{workspace ? t(`roles.${workspace.role}`) : t("workspace.label")}</span>
          </span>
          {switching ? <Spinner className="text-slate-400" /> : <ChevronsUpDown className="size-4 text-slate-500 group-hover:text-slate-300" />}
        </>
      )}
    </DropdownMenuTrigger>
  );

  return (
    <DropdownMenu>
      {collapsed ? (
        <Tooltip content={name} side="right">
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent align="start" side={collapsed ? "right" : "bottom"} className="w-72">
        <DropdownMenuLabel>{t("workspace.yourWorkspaces")}</DropdownMenuLabel>
        {me.workspaces.map((w) => (
          <DropdownMenuItem
            key={w.workspaceId}
            disabled={w.status === "suspended"}
            onSelect={() => void switchWorkspace(w.workspaceId)}
            className="gap-3 py-2"
          >
            <Avatar name={w.name} src={w.logoUrl} size="sm" shape="square" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium text-fg">{w.name}</span>
              <span className="text-xs text-fg-tertiary">{t(`roles.${w.role}`)}</span>
            </span>
            {w.status === "suspended" ? (
              <Badge tone="warning" size="sm">
                {t("workspace.suspended")}
              </Badge>
            ) : w.workspaceId === workspace?.workspaceId ? (
              <Check className="!text-brand" />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding?new=1">
            <Plus />
            {t("workspace.create")}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
