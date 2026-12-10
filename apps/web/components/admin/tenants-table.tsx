"use client";

import type { AdminTenantListItem, AdminTenantListQuery, HealthLevel } from "@ecom/contracts";
import { Building2, Copy, Eye, MoreHorizontal, SearchX, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { CursorPagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiQuery } from "@/lib/query";
import { cn } from "@/lib/utils";
import { num, relative, usd } from "./admin-format";
import { ChannelChip, FilterBar, TableSkeletonRows, TenantStatusBadge, useCursorPager } from "./admin-ui";
import { ImpersonateDialog } from "./impersonate-dialog";

type Sort = AdminTenantListQuery["sort"];
const ALL = "all";
const PAGE_SIZE = 25;

/** Dense tenants table: search (name, slug, owner email, phone, Page/IG/WABA/phone-number id), filters, sort. */
export function TenantsTable() {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState<string>(ALL);
  const [health, setHealth] = React.useState<string>(ALL);
  const [whatsapp, setWhatsapp] = React.useState<string>(ALL);
  const [sort, setSort] = React.useState<Sort>("created_desc");
  const [impersonate, setImpersonate] = React.useState<AdminTenantListItem | null>(null);
  const pager = useCursorPager(`${q}|${status}|${health}|${whatsapp}|${sort}`);

  const query = useApiQuery(
    "adminListTenants",
    {
      query: {
        q: q || undefined,
        status: status === ALL ? undefined : (status as "active" | "suspended"),
        health: health === ALL ? undefined : (health as HealthLevel),
        hasWhatsapp: whatsapp === ALL ? undefined : whatsapp,
        sort,
        limit: PAGE_SIZE,
        cursor: pager.cursor,
      },
    },
    { placeholderData: (prev) => prev },
  );

  const items = query.data?.items ?? [];
  const filtered = Boolean(q) || status !== ALL || health !== ALL || whatsapp !== ALL;

  return (
    <div className="flex flex-col gap-4">
      <FilterBar>
        <SearchInput
          size="sm"
          containerClassName="w-full sm:w-80"
          placeholder="Search name, owner email, phone, Page / IG / WABA id…"
          onDebouncedChange={setQ}
          shortcut="/"
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger size="sm" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
          </SelectContent>
        </Select>
        <Select value={health} onValueChange={setHealth}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any channel health</SelectItem>
            <SelectItem value="broken">Has broken channel</SelectItem>
            <SelectItem value="at_risk">Has at-risk channel</SelectItem>
            <SelectItem value="healthy">Has healthy channel</SelectItem>
          </SelectContent>
        </Select>
        <Select value={whatsapp} onValueChange={setWhatsapp}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>WhatsApp: any</SelectItem>
            <SelectItem value="true">WhatsApp connected</SelectItem>
            <SelectItem value="false">No WhatsApp</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger size="sm" className="ms-auto w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="created_desc">Newest first</SelectItem>
            <SelectItem value="last_active_desc">Recently active</SelectItem>
            <SelectItem value="ai_cost_desc">Highest AI cost (30d)</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <Card className="overflow-hidden p-0">
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : !query.isPending && items.length === 0 ? (
          filtered ? (
            <EmptyState size="sm" tone="neutral" icon={<SearchX />} title="No tenants match" description="Try another search term or clear the filters." />
          ) : (
            <EmptyState size="md" icon={<Building2 />} title="No tenants yet" description="Workspaces appear here as soon as merchants sign up." />
          )
        ) : (
          <TableContainer className={cn("transition-opacity", query.isFetching && !query.isPending && "opacity-70")}>
            <Table className="text-13">
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Channels</TableHead>
                  <TableHead align="end">Members</TableHead>
                  <TableHead align="end">AI replies 30d</TableHead>
                  <TableHead align="end">AI cost 30d</TableHead>
                  <TableHead>Last active</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.isPending ? (
                  <TableSkeletonRows cols={9} />
                ) : (
                  items.map((t) => (
                    <TableRow key={t.workspaceId} interactive onClick={() => router.push(`/admin/tenants/${t.workspaceId}`)}>
                      <TableCell className="max-w-64">
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{t.name}</span>
                          <span className="flex items-center gap-1.5 text-11 text-fg-tertiary">
                            <span className="font-mono">{t.slug}</span>
                            <Badge tone="outline" size="sm" className="h-4 px-1.5 text-[10px] uppercase">
                              {t.plan}
                            </Badge>
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-56">
                        {t.owner ? (
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate">{t.owner.name}</span>
                            <span className="truncate text-11 text-fg-tertiary">{t.owner.email}</span>
                          </div>
                        ) : (
                          <span className="text-fg-tertiary">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <TenantStatusBadge status={t.status} />
                      </TableCell>
                      <TableCell>
                        {t.channels.length === 0 ? (
                          <span className="text-11 text-fg-tertiary">None connected</span>
                        ) : (
                          <span className="flex items-center gap-1">
                            {t.channels.map((c, i) => (
                              <ChannelChip key={`${c.type}-${i}`} type={c.type} level={c.level} />
                            ))}
                          </span>
                        )}
                      </TableCell>
                      <TableCell align="end">
                        <span className="inline-flex items-center gap-1 text-fg-secondary">
                          <Users className="size-3.5" />
                          {num(t.memberCount)}
                        </span>
                      </TableCell>
                      <TableCell align="end">{num(t.aiReplies30d)}</TableCell>
                      <TableCell align="end" className="font-medium">
                        {usd(t.aiCost30dUsd)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-fg-secondary">{relative(t.lastActiveAt)}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <IconButton label="Actions" icon={<MoreHorizontal />} variant="ghost" size="sm" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => router.push(`/admin/tenants/${t.workspaceId}`)}>
                              <Building2 /> Open tenant
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setImpersonate(t)}>
                              <Eye /> Impersonate…
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => void navigator.clipboard?.writeText(t.workspaceId)}>
                              <Copy /> Copy workspace id
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {items.length > 0 || pager.hasPrevious ? (
          <div className="border-t border-line px-4 py-2.5">
            <CursorPagination
              hasPrevious={pager.hasPrevious}
              hasNext={Boolean(query.data?.nextCursor)}
              onPrevious={pager.previous}
              onNext={() => pager.next(query.data?.nextCursor ?? null)}
              loading={query.isFetching}
              summary={`Page ${pager.page} · ${items.length} tenants`}
            />
          </div>
        ) : null}
      </Card>

      {impersonate ? (
        <ImpersonateDialog
          open
          onOpenChange={(o) => !o && setImpersonate(null)}
          workspaceId={impersonate.workspaceId}
          workspaceName={impersonate.name}
        />
      ) : null}
    </div>
  );
}
