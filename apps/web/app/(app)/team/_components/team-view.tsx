"use client";

import { Mail, ShieldCheck, UserPlus, Users, Wifi } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { StatTile } from "@/components/ui/stat-tile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { InvitationsTable } from "./invitations-table";
import { InviteDialog } from "./invite-dialog";
import { MembersTable } from "./members-table";
import { RoleMatrix } from "./role-matrix";

type TabKey = "members" | "invitations" | "roles";

export function TeamView() {
  const t = useTranslations("team");
  const fmt = useFormat();
  const { can } = useSession();
  const isManager = can("owner", "admin");

  const [tab, setTab] = React.useState<TabKey>("members");
  const [query, setQuery] = React.useState("");
  const [inviteOpen, setInviteOpen] = React.useState(false);

  const members = useApiQuery("listMembers", undefined, { refetchInterval: 60_000 });
  const invitations = useApiQuery("listInvitations", undefined, { enabled: isManager });

  const items = members.data?.items ?? [];
  const pending = invitations.data?.items ?? [];
  const stats = {
    members: items.length,
    admins: items.filter((m) => m.role !== "agent").length,
    online: items.filter((m) => m.availability === "online").length,
    pending: pending.filter((i) => i.status === "pending").length,
  };

  const openInvite = React.useCallback(() => setInviteOpen(true), []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        icon={<Users />}
        actions={
          isManager ? (
            <Button leftIcon={<UserPlus />} onClick={openInvite}>
              {t("inviteButton")}
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label={t("stats.members")} value={fmt.number(stats.members)} icon={<Users />} accent="brand" loading={members.isPending} />
        <StatTile label={t("stats.admins")} value={fmt.number(stats.admins)} icon={<ShieldCheck />} accent="info" loading={members.isPending} />
        <StatTile label={t("stats.online")} value={fmt.number(stats.online)} icon={<Wifi />} accent="success" loading={members.isPending} />
        {isManager ? (
          <StatTile label={t("stats.pending")} value={fmt.number(stats.pending)} icon={<Mail />} accent="warning" loading={invitations.isPending} />
        ) : null}
      </div>

      {!isManager ? <Alert tone="info">{t("readOnly")}</Alert> : null}

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <TabsList>
            <TabsTrigger value="members" count={members.data ? fmt.number(stats.members) : undefined}>
              {t("tabs.members")}
            </TabsTrigger>
            {isManager ? (
              <TabsTrigger value="invitations" count={invitations.data ? fmt.number(stats.pending) : undefined}>
                {t("tabs.invitations")}
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="roles">{t("tabs.roles")}</TabsTrigger>
          </TabsList>
          {tab === "members" ? (
            <SearchInput
              size="sm"
              value={query}
              onValueChange={setQuery}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              containerClassName="w-full sm:w-72 sm:mb-1"
            />
          ) : null}
        </div>

        <TabsContent value="members">
          <MembersTable query={members} search={query} onInvite={isManager ? openInvite : undefined} />
        </TabsContent>
        {isManager ? (
          <TabsContent value="invitations">
            <InvitationsTable query={invitations} onInvite={openInvite} />
          </TabsContent>
        ) : null}
        <TabsContent value="roles">
          <RoleMatrix />
        </TabsContent>
      </Tabs>

      {isManager ? (
        <InviteDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          onInvited={() => {
            if (tab === "members" && stats.members > 0) setTab("invitations");
          }}
        />
      ) : null}
    </div>
  );
}
