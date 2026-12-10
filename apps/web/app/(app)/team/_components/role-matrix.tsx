"use client";

import type { MemberRole } from "@ecom/contracts";
import { Check, Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_TONE } from "./team-shared";

type Permission = "inbox" | "orders" | "contacts" | "catalog" | "ai" | "channels" | "team" | "usage" | "workspace" | "delete";

/** Mirrors the API's role enforcement (endpoints map `roles`). */
const MATRIX: Record<Permission, Record<MemberRole, boolean>> = {
  inbox: { owner: true, admin: true, agent: true },
  orders: { owner: true, admin: true, agent: true },
  contacts: { owner: true, admin: true, agent: true },
  catalog: { owner: true, admin: true, agent: false },
  ai: { owner: true, admin: true, agent: false },
  channels: { owner: true, admin: true, agent: false },
  team: { owner: true, admin: true, agent: false },
  usage: { owner: true, admin: true, agent: false },
  workspace: { owner: true, admin: true, agent: false },
  delete: { owner: true, admin: false, agent: false },
};

const ROLES: MemberRole[] = ["owner", "admin", "agent"];

export function RoleMatrix() {
  const t = useTranslations("team.roleMatrix");
  const tRoles = useTranslations("common.roles");
  return (
    <Card>
      <CardHeader title={t("heading")} description={t("description")} />
      <div className="overflow-x-auto border-t border-line">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("capability")}</TableHead>
              {ROLES.map((role) => (
                <TableHead key={role} align="center">
                  <Badge tone={ROLE_TONE[role]} size="sm">
                    {tRoles(role)}
                  </Badge>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(Object.keys(MATRIX) as Permission[]).map((perm) => (
              <TableRow key={perm}>
                <TableCell className="text-13">{t(`permissions.${perm}`)}</TableCell>
                {ROLES.map((role) => (
                  <TableCell key={role} align="center">
                    {MATRIX[perm][role] ? (
                      <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                        <Check className="size-3.5" aria-label={t("yes")} />
                      </span>
                    ) : (
                      <span className="inline-flex size-6 items-center justify-center text-fg-disabled">
                        <Minus className="size-3.5" aria-label={t("no")} />
                      </span>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
