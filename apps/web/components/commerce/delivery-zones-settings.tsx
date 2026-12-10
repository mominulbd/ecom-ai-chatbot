"use client";

import type { DeliveryZone, DistrictCode } from "@ecom/contracts";
import { Building2, Calculator, MapPinned, Pencil, Plus, Trash2, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { toLatinDigits } from "@/lib/format";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";
import { districtName } from "./commerce-utils";
import { DistrictSelect } from "./district-select";
import { MoneyInput } from "./money-input";

function parseDays(text: string): number | null | "invalid" {
  const s = toLatinDigits(text.trim());
  if (!s) return null;
  if (!/^\d{1,2}$/.test(s) || Number(s) > 30) return "invalid";
  return Number(s);
}

function daysLabel(z: Pick<DeliveryZone, "minDays" | "maxDays">, fmt: Formatter, t: (k: string, v?: Record<string, string>) => string): string {
  if (z.minDays == null && z.maxDays == null) return "—";
  if (z.minDays != null && z.maxDays != null && z.minDays !== z.maxDays) return t("daysRange", { min: fmt.number(z.minDays), max: fmt.number(z.maxDays) });
  return t("days", { count: fmt.number((z.maxDays ?? z.minDays)!) });
}

/* ------------------------------- base zone card ------------------------------ */

function BaseZoneCard({ zone, canManage }: { zone: DeliveryZone; canManage: boolean }) {
  const t = useTranslations("orders.zones");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const update = useApiMutation("updateDeliveryZone");
  const [charge, setCharge] = React.useState<number | null>(zone.chargeMinor);
  const [minText, setMinText] = React.useState(zone.minDays?.toString() ?? "");
  const [maxText, setMaxText] = React.useState(zone.maxDays?.toString() ?? "");
  const [name, setName] = React.useState(zone.name);

  React.useEffect(() => {
    setCharge(zone.chargeMinor);
    setMinText(zone.minDays?.toString() ?? "");
    setMaxText(zone.maxDays?.toString() ?? "");
    setName(zone.name);
  }, [zone]);

  const minDays = parseDays(minText);
  const maxDays = parseDays(maxText);
  const daysInvalid = minDays === "invalid" || maxDays === "invalid" || (typeof minDays === "number" && typeof maxDays === "number" && minDays > maxDays);
  const dirty = charge !== zone.chargeMinor || minDays !== zone.minDays || maxDays !== zone.maxDays || name.trim() !== zone.name;

  const save = async (patch?: { isActive: boolean }) => {
    try {
      await update.mutateAsync({
        params: { zoneId: zone.id },
        body: patch ?? {
          chargeMinor: charge ?? 0,
          minDays: minDays === "invalid" ? null : minDays,
          maxDays: maxDays === "invalid" ? null : maxDays,
          ...(name.trim() ? { name: name.trim() } : {}),
        },
      });
      await invalidate("listDeliveryZones");
      toast.success(t("saved"));
    } catch (err) {
      toast.error(t("saveFailed"), { description: errorMessage(err) });
    }
  };

  const inside = zone.kind === "inside_dhaka";
  return (
    <Card className={zone.isActive ? undefined : "opacity-75"}>
      <CardHeader
        icon={inside ? <Building2 /> : <Truck />}
        title={inside ? t("insideTitle") : t("outsideTitle")}
        description={inside ? t("insideDescription") : t("outsideDescription")}
        actions={
          <Switch
            checked={zone.isActive}
            disabled={!canManage || update.isPending}
            onCheckedChange={(c) => void save({ isActive: c })}
            aria-label={t("active")}
            tone="success"
          />
        }
      />
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <Field label={t("name")}>
          <Input value={name} maxLength={80} disabled={!canManage} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t("charge")} required>
          <MoneyInput value={charge} disabled={!canManage} onValueChange={(m) => setCharge(m)} />
        </Field>
        <Field label={t("minDays")} error={daysInvalid ? t("daysInvalid") : undefined}>
          <Input value={minText} inputMode="numeric" disabled={!canManage} className="tabular" onChange={(e) => setMinText(e.target.value)} />
        </Field>
        <Field label={t("maxDays")}>
          <Input value={maxText} inputMode="numeric" disabled={!canManage} className="tabular" onChange={(e) => setMaxText(e.target.value)} />
        </Field>
        {!zone.isActive ? (
          <Alert tone="warning" className="sm:col-span-2">
            {inside ? t("insideOff") : t("outsideOff")}
          </Alert>
        ) : null}
      </CardContent>
      {canManage ? (
        <CardFooter className="justify-between">
          <span className="text-13 text-fg-tertiary">
            {t("current")} <span className="font-semibold tabular text-fg">{fmt.bdt(zone.chargeMinor)}</span> · {daysLabel(zone, fmt, t)}
          </span>
          <Button size="sm" disabled={!dirty || daysInvalid || charge === null} loading={update.isPending} onClick={() => void save()}>
            {t("save")}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}

/* ---------------------------- district zone dialog ---------------------------- */

function DistrictZoneDialog({
  open,
  onOpenChange,
  zone,
  existing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  zone: DeliveryZone | null;
  existing: string[];
}) {
  const t = useTranslations("orders.zones");
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const create = useApiMutation("createDeliveryZone");
  const update = useApiMutation("updateDeliveryZone");
  const [district, setDistrict] = React.useState<string | null>(null);
  const [charge, setCharge] = React.useState<number | null>(null);
  const [minText, setMinText] = React.useState("");
  const [maxText, setMaxText] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDistrict(zone?.district ?? null);
    setCharge(zone?.chargeMinor ?? null);
    setMinText(zone?.minDays?.toString() ?? "");
    setMaxText(zone?.maxDays?.toString() ?? "");
    setSubmitted(false);
    create.reset();
    update.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset per open
  }, [open, zone]);

  const minDays = parseDays(minText);
  const maxDays = parseDays(maxText);
  const daysInvalid = minDays === "invalid" || maxDays === "invalid" || (typeof minDays === "number" && typeof maxDays === "number" && minDays > maxDays);
  const error = create.error ?? update.error;

  const submit = async () => {
    setSubmitted(true);
    if (!district || charge === null || daysInvalid) return;
    const days = { minDays, maxDays };
    try {
      if (zone) await update.mutateAsync({ params: { zoneId: zone.id }, body: { chargeMinor: charge, ...days } });
      else await create.mutateAsync({ body: { district: district as DistrictCode, chargeMinor: charge, ...days } });
      await invalidate("listDeliveryZones");
      toast.success(t("saved"));
      onOpenChange(false);
    } catch {
      /* inline */
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader icon={<MapPinned />}>
          <DialogTitle>{zone ? t("editDistrictTitle") : t("addDistrictTitle")}</DialogTitle>
          <DialogDescription>{t("districtDialogDescription")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label={t("district")} required error={submitted && !district ? t("districtRequired") : undefined}>
            {(ids) => (
              <DistrictSelect
                {...ids}
                value={district}
                onValueChange={setDistrict}
                disabled={Boolean(zone)}
                exclude={existing.filter((d) => d !== zone?.district)}
                invalid={submitted && !district}
              />
            )}
          </Field>
          <Field label={t("charge")} required error={submitted && charge === null ? t("chargeRequired") : undefined}>
            <MoneyInput value={charge} onValueChange={(m) => setCharge(m)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("minDays")} error={daysInvalid ? t("daysInvalid") : undefined}>
              <Input value={minText} inputMode="numeric" className="tabular" onChange={(e) => setMinText(e.target.value)} />
            </Field>
            <Field label={t("maxDays")}>
              <Input value={maxText} inputMode="numeric" className="tabular" onChange={(e) => setMaxText(e.target.value)} />
            </Field>
          </div>
          {error ? <Alert tone="danger">{errorMessage(error)}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button loading={create.isPending || update.isPending} onClick={() => void submit()}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------------------------- checker ---------------------------------- */

function ChargeChecker() {
  const t = useTranslations("orders.zones");
  const fmt = useFormat();
  const [district, setDistrict] = React.useState<string | null>(null);
  const q = useApiQuery("resolveDelivery", { query: { district: (district ?? "dhaka") as DistrictCode } }, { enabled: Boolean(district) });
  return (
    <Card tint="brand">
      <CardHeader icon={<Calculator />} title={t("checkerTitle")} description={t("checkerDescription")} />
      <CardContent className="flex flex-col gap-3">
        <DistrictSelect value={district} onValueChange={setDistrict} />
        {district ? (
          q.isPending ? (
            <Skeleton className="h-14 w-full" />
          ) : q.isError ? (
            <Alert tone="warning">{t("checkerNone")}</Alert>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3">
              <div className="flex flex-col">
                <span className="text-13 font-medium">{q.data.zone.name}</span>
                <span className="text-xs text-fg-tertiary">{daysLabel(q.data.zone, fmt, t)}</span>
              </div>
              <span className="text-lg font-bold tabular">{fmt.bdt(q.data.zone.chargeMinor)}</span>
            </div>
          )
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ----------------------------------- page ------------------------------------ */

export function DeliveryZonesSettings() {
  const t = useTranslations("orders.zones");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const { can } = useSession();
  const canManage = can("owner", "admin");
  const zones = useApiQuery("listDeliveryZones");
  const update = useApiMutation("updateDeliveryZone");
  const remove = useApiMutation("deleteDeliveryZone");
  const [dialog, setDialog] = React.useState<{ open: boolean; zone: DeliveryZone | null }>({ open: false, zone: null });
  const [deleting, setDeleting] = React.useState<DeliveryZone | null>(null);

  if (zones.isPending) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton shape="block" className="h-72 w-full" />
        <Skeleton shape="block" className="h-72 w-full" />
      </div>
    );
  }
  if (zones.isError) return <ErrorState error={zones.error} onRetry={() => void zones.refetch()} retrying={zones.isFetching} />;

  const base = zones.data.items.filter((z) => z.kind !== "district");
  const districts = zones.data.items.filter((z) => z.kind === "district");

  const toggle = async (z: DeliveryZone, isActive: boolean) => {
    try {
      await update.mutateAsync({ params: { zoneId: z.id }, body: { isActive } });
      await invalidate("listDeliveryZones");
    } catch (err) {
      toast.error(t("saveFailed"), { description: errorMessage(err) });
    }
  };
  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync({ params: { zoneId: deleting.id } });
      await invalidate("listDeliveryZones");
      toast.success(t("deleted"));
      setDeleting(null);
    } catch (err) {
      toast.error(t("deleteFailed"), { description: errorMessage(err) });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {!canManage ? <Alert tone="info">{t("readOnly")}</Alert> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {base.map((z) => (
          <BaseZoneCard key={z.id} zone={z} canManage={canManage} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader
            icon={<MapPinned />}
            title={t("districtTitle")}
            description={t("districtDescription")}
            actions={
              canManage ? (
                <Button size="sm" leftIcon={<Plus />} onClick={() => setDialog({ open: true, zone: null })}>
                  {t("addDistrict")}
                </Button>
              ) : null
            }
          />
          <CardContent className="p-0">
            {districts.length === 0 ? (
              <EmptyState size="sm" icon={<MapPinned />} title={t("districtEmptyTitle")} description={t("districtEmptyDescription")} className="py-8" />
            ) : (
              <TableContainer className="rounded-none border-x-0 border-b-0 shadow-none">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("district")}</TableHead>
                      <TableHead align="end">{t("charge")}</TableHead>
                      <TableHead>{t("deliveryTime")}</TableHead>
                      <TableHead>{t("active")}</TableHead>
                      {canManage ? <TableHead align="end" /> : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {districts.map((z) => (
                      <TableRow key={z.id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium">{districtName(z.district, fmt.locale)}</span>
                            {z.name !== districtName(z.district, "bn") && z.name !== districtName(z.district, "en") ? (
                              <span className="text-xs text-fg-tertiary">{z.name}</span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell align="end" className="font-semibold">
                          {fmt.bdt(z.chargeMinor)}
                        </TableCell>
                        <TableCell className="text-13 text-fg-secondary">{daysLabel(z, fmt, t)}</TableCell>
                        <TableCell>
                          {canManage ? (
                            <Switch size="sm" checked={z.isActive} aria-label={t("active")} onCheckedChange={(c) => void toggle(z, c)} />
                          ) : (
                            <Badge tone={z.isActive ? "success" : "neutral"} size="sm">
                              {z.isActive ? t("on") : t("off")}
                            </Badge>
                          )}
                        </TableCell>
                        {canManage ? (
                          <TableCell align="end">
                            <div className="flex justify-end gap-1">
                              <IconButton size="sm" label={t("edit")} icon={<Pencil />} onClick={() => setDialog({ open: true, zone: z })} />
                              <IconButton size="sm" variant="danger" label={t("delete")} icon={<Trash2 />} onClick={() => setDeleting(z)} />
                            </div>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <ChargeChecker />
          <Card>
            <CardContent className="flex flex-col gap-2 pt-5 text-13 text-fg-secondary">
              <span className="font-semibold text-fg">{t("howTitle")}</span>
              <ol className="list-inside list-decimal space-y-1">
                <li>{t("how1")}</li>
                <li>{t("how2")}</li>
                <li>{t("how3")}</li>
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      <DistrictZoneDialog
        open={dialog.open}
        zone={dialog.zone}
        existing={districts.map((d) => d.district ?? "")}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent size="sm">
          <DialogHeader icon={<Trash2 />}>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>{t("deleteDescription", { district: districtName(deleting?.district, fmt.locale) })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t("cancel")}
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => void confirmDelete()}>
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
