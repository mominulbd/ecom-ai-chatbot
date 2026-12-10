"use client";

import type { Invitation, InvitationsResponse } from "@ecom/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Clock, Copy, MailCheck, MailX, MoreHorizontal, RefreshCw, Send, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import type { ApiError } from "@/lib/api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import { ROLE_TONE, copyText, inviteUrl } from "./team-shared";

export function InvitationsTable({ query, onInvite }: { query: UseQueryResult<InvitationsResponse, ApiError>; onInvite: () => void }) {
  const t = useTranslations("team");
  const tRoles = useTranslations("common.roles");
  const fmt = useFormat();
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const resend = useApiMutation("resendInvitation");
  const revoke = useApiMutation("revokeInvitation");

  async function onCopy(inv: Invitation) {
    if (await copyText(inviteUrl(inv.id))) toast.success(t("invitations.linkCopied"));
  }

  async function onResend(inv: Invitation) {
    try {
      await resend.mutateAsync({ params: { id: inv.id } });
      await invalidate("listInvitations", "listAuditLogs");
      toast.success(t("invitations.resent", { email: inv.email }));
    } catch (error) {
      toastError(t("invitations.resendFailed"), error);
    }
  }

  async function onRevoke(inv: Invitation) {
    try {
      await revoke.mutateAsync({ params: { id: inv.id } });
      await invalidate("listInvitations", "listAuditLogs");
      toast.success(t("invitations.revoked"));
    } catch (error) {
      toastError(t("invitations.revokeFailed"), error);
    }
  }

  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;

  if (query.isPending) {
    return (
      <TableContainer>
        <div className="flex flex-col divide-y divide-line-subtle" aria-busy>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5">
              <Skeleton shape="circle" className="size-8" />
              <Skeleton className="h-3.5 w-56" />
              <Skeleton className="ms-auto h-6 w-16" shape="block" />
            </div>
          ))}
        </div>
      </TableContainer>
    );
  }

  const items = query.data.items;
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-subtle">
        <EmptyState
          icon={<MailCheck />}
          title={t("invitations.emptyTitle")}
          description={t("invitations.emptyDescription")}
          actions={
            <Button leftIcon={<UserPlus />} onClick={onInvite}>
              {t("inviteButton")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <TableContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("invitations.columns.email")}</TableHead>
            <TableHead>{t("invitations.columns.role")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("invitations.columns.invitedBy")}</TableHead>
            <TableHead className="hidden sm:table-cell">{t("invitations.columns.expires")}</TableHead>
            <TableHead align="end" className="w-14">
              <span className="sr-only">{t("invitations.columns.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((inv) => {
            const expired = inv.status === "expired";
            const busy =
              (resend.isPending && resend.variables?.params.id === inv.id) || (revoke.isPending && revoke.variables?.params.id === inv.id);
            return (
              <TableRow key={inv.id}>
                <TableCell>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={inv.email} size="sm" />
                    <span className="truncate font-medium" dir="ltr">
                      {inv.email}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge tone={ROLE_TONE[inv.role]} size="sm">
                    {tRoles(inv.role)}
                  </Badge>
                </TableCell>
                <TableCell className="hidden text-13 text-fg-secondary md:table-cell">
                  {inv.invitedBy?.name ?? t("invitations.unknownInviter")}
                  <span className="block text-xs text-fg-tertiary">{fmt.relative(inv.createdAt)}</span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {expired ? (
                    <Badge tone="warning" size="sm" icon={<Clock />}>
                      {t("invitations.expired")}
                    </Badge>
                  ) : (
                    <span className="text-13 text-fg-secondary">{t("invitations.expiresOn", { date: fmt.date(inv.expiresAt, { withYear: false }) })}</span>
                  )}
                </TableCell>
                <TableCell align="end">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <IconButton label={t("invitations.menu", { email: inv.email })} icon={<MoreHorizontal />} size="sm" tooltip={false} loading={busy || undefined} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-56">
                      {!expired ? (
                        <DropdownMenuItem icon={<Copy className="size-4" />} onSelect={() => void onCopy(inv)}>
                          {t("invitations.copyLink")}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem icon={expired ? <RefreshCw className="size-4" /> : <Send className="size-4" />} onSelect={() => void onResend(inv)}>
                        {expired ? t("invitations.renew") : t("invitations.resend")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive icon={<MailX className="size-4" />} onSelect={() => void onRevoke(inv)}>
                        {t("invitations.revoke")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
