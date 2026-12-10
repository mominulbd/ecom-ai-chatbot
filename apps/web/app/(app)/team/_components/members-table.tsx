"use client";

import type { Member, MemberRole, MembersResponse } from "@ecom/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { MoreHorizontal, SearchX, ShieldCheck, UserMinus, UserPlus, UserRound, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import type { ApiError } from "@/lib/api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";
import { AVAILABILITY_TONE, ROLE_TONE, canManage } from "./team-shared";

export function MembersTable({
  query,
  search,
  onInvite,
}: {
  query: UseQueryResult<MembersResponse, ApiError>;
  search: string;
  onInvite?: (() => void) | undefined;
}) {
  const t = useTranslations("team");
  const tRoles = useTranslations("common.roles");
  const tActions = useTranslations("common.actions");
  const fmt = useFormat();
  const { me, role: myRole } = useSession();
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const [removing, setRemoving] = React.useState<Member | null>(null);

  const updateMember = useApiMutation("updateMember");
  const removeMember = useApiMutation("removeMember");

  const needle = search.trim().toLowerCase();
  const items = React.useMemo(() => {
    const all = query.data?.items ?? [];
    if (!needle) return all;
    return all.filter((m) => m.name.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle));
  }, [query.data, needle]);

  async function changeRole(member: Member, role: Exclude<MemberRole, "owner">) {
    try {
      await updateMember.mutateAsync({ params: { memberId: member.id }, body: { role } });
      await invalidate("listMembers", "listAuditLogs");
      toast.success(t("members.roleChanged", { name: member.name, role: tRoles(role) }));
    } catch (error) {
      toastError(t("members.roleChangeFailed"), error);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    try {
      await removeMember.mutateAsync({ params: { memberId: removing.id } });
      await invalidate("listMembers", "listAuditLogs");
      toast.success(t("members.removed", { name: removing.name }));
      setRemoving(null);
    } catch (error) {
      toastError(t("members.removeFailed"), error);
    }
  }

  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }

  if (query.isPending) {
    return (
      <TableContainer>
        <div className="flex flex-col divide-y divide-line-subtle" aria-busy>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5">
              <Skeleton shape="circle" className="size-10" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="hidden h-6 w-20 sm:block" shape="block" />
              <Skeleton className="hidden h-6 w-20 md:block" shape="block" />
            </div>
          ))}
        </div>
      </TableContainer>
    );
  }

  if (items.length === 0 && needle) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState
          size="sm"
          tone="neutral"
          icon={<SearchX />}
          title={t("members.noResultsTitle", { query: search.trim() })}
          description={t("members.noResultsHint")}
        />
      </div>
    );
  }

  const onlyMe = (query.data?.items.length ?? 0) <= 1;

  return (
    <div className="flex flex-col gap-4">
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("members.columns.member")}</TableHead>
              <TableHead>{t("members.columns.role")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("members.columns.status")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("members.columns.lastActive")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("members.columns.joined")}</TableHead>
              <TableHead align="end" className="w-14">
                <span className="sr-only">{t("members.columns.actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((m) => {
              const isMe = m.userId === me.user.id;
              const manageable = !isMe && canManage(myRole, m.role);
              return (
                <TableRow key={m.id}>
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={m.name} src={m.image} status={m.availability} size="md" />
                      <div className="flex min-w-0 flex-col">
                        <span className="flex items-center gap-2 truncate font-medium text-fg">
                          <span className="truncate">{m.name}</span>
                          {isMe ? (
                            <Badge size="sm" tone="outline">
                              {t("members.you")}
                            </Badge>
                          ) : null}
                        </span>
                        <span className="truncate text-13 text-fg-tertiary" dir="ltr">
                          {m.email}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge tone={ROLE_TONE[m.role]} icon={m.role === "agent" ? <UserRound /> : <ShieldCheck />}>
                      {tRoles(m.role)}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Badge tone={AVAILABILITY_TONE[m.availability]} dot pulse={m.availability === "online"} size="sm">
                      {t(`availability.${m.availability}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-13 text-fg-secondary lg:table-cell">
                    {m.lastActiveAt ? fmt.relative(m.lastActiveAt) : <span className="text-fg-tertiary">{t("members.never")}</span>}
                  </TableCell>
                  <TableCell className="hidden text-13 text-fg-secondary lg:table-cell">{fmt.date(m.joinedAt)}</TableCell>
                  <TableCell align="end">
                    {manageable ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <IconButton
                            label={t("members.menu", { name: m.name })}
                            icon={<MoreHorizontal />}
                            size="sm"
                            tooltip={false}
                            loading={(updateMember.isPending && updateMember.variables?.params.memberId === m.id) || undefined}
                          />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-52">
                          {m.role === "agent" ? (
                            <DropdownMenuItem icon={<ShieldCheck className="size-4" />} onSelect={() => void changeRole(m, "admin")}>
                              {t("members.makeAdmin")}
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem icon={<UserRound className="size-4" />} onSelect={() => void changeRole(m, "agent")}>
                              {t("members.makeAgent")}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive icon={<UserMinus className="size-4" />} onSelect={() => setRemoving(m)}>
                            {t("members.remove")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : !isMe && myRole && myRole !== "agent" ? (
                      <Tooltip content={m.role === "owner" ? t("members.ownerLocked") : t("members.adminLocked")}>
                        <span className="inline-flex size-8 items-center justify-center text-fg-disabled" tabIndex={0}>
                          <MoreHorizontal className="size-4" aria-hidden />
                        </span>
                      </Tooltip>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {onlyMe && onInvite ? (
        <div className="rounded-xl border border-dashed border-line bg-subtle">
          <EmptyState
            size="sm"
            icon={<Users />}
            title={t("members.emptyTitle")}
            description={t("members.emptyDescription")}
            actions={
              <Button leftIcon={<UserPlus />} onClick={onInvite}>
                {t("inviteButton")}
              </Button>
            }
          />
        </div>
      ) : null}

      <Dialog open={removing !== null} onOpenChange={(open) => (!open ? setRemoving(null) : undefined)}>
        <DialogContent size="sm">
          <DialogHeader icon={<UserMinus />}>
            <DialogTitle>{t("remove.title", { name: removing?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("remove.description")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {removing ? (
              <div className="flex items-center gap-3 rounded-lg border border-line bg-subtle p-3">
                <Avatar name={removing.name} src={removing.image} size="sm" />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{removing.name}</span>
                  <span className="truncate text-xs text-fg-tertiary" dir="ltr">
                    {removing.email}
                  </span>
                </div>
                <Badge className="ms-auto" tone={ROLE_TONE[removing.role]} size="sm">
                  {tRoles(removing.role)}
                </Badge>
              </div>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRemoving(null)} disabled={removeMember.isPending}>
              {tActions("cancel")}
            </Button>
            <Button variant="danger" loading={removeMember.isPending} onClick={() => void confirmRemove()}>
              {t("remove.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
