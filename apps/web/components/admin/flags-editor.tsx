"use client";

import type { FeatureFlag } from "@ecom/contracts";
import { FlagKey } from "@ecom/contracts";
import { Building2, Flag, OctagonAlert, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useErrorMessage, useToastError } from "@/hooks/use-api-error";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { cn } from "@/lib/utils";
import { relative } from "./admin-format";

/** Global flags, percentage rollout, kill switches and per-tenant overrides. Changes are audited. */
export function FlagsEditor() {
  const q = useApiQuery("adminListFlags");
  const me = useApiQuery("me", undefined, { staleTime: 5 * 60_000 });
  const canEdit = me.data?.platform?.role === "super_admin" || me.data?.platform?.role === "engineer";
  const [filter, setFilter] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  if (q.isError) {
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
      </Card>
    );
  }

  const items = (q.data?.items ?? []).filter((f) => !filter || f.key.includes(filter.toLowerCase()) || f.description.toLowerCase().includes(filter.toLowerCase()));
  const killSwitchesOff = (q.data?.items ?? []).filter((f) => f.isKillSwitch && !f.enabled);

  return (
    <div className="flex flex-col gap-4">
      {killSwitchesOff.length > 0 ? (
        <Alert tone="warning" title={`${killSwitchesOff.length} kill switch${killSwitchesOff.length > 1 ? "es are" : " is"} OFF`} icon={<OctagonAlert />}>
          {killSwitchesOff.map((f) => f.key).join(", ")} — disabled for every tenant regardless of overrides.
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput size="sm" containerClassName="w-full sm:w-72" placeholder="Filter flags…" value={filter} onValueChange={setFilter} />
        {!canEdit && me.data ? <span className="text-xs text-fg-tertiary">Read-only: editing flags needs super_admin or engineer.</span> : null}
        <Button size="sm" className="ms-auto" leftIcon={<Plus />} disabled={!canEdit} onClick={() => setCreating(true)}>
          New flag
        </Button>
      </div>

      {q.isPending ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="mt-3 h-3 w-80" />
            </Card>
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState size="sm" tone="neutral" icon={<Flag />} title={filter ? "No flags match" : "No feature flags yet"} description={filter ? undefined : "Create one to gate a feature or add a kill switch."} />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((f) => (
            <FlagCard key={f.key} flag={f} canEdit={canEdit} />
          ))}
        </div>
      )}

      <CreateFlagDialog open={creating} onOpenChange={setCreating} existing={new Set((q.data?.items ?? []).map((f) => f.key))} />
    </div>
  );
}

function FlagCard({ flag, canEdit }: { flag: FeatureFlag; canEdit: boolean }) {
  const setData = useSetApiData();
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const [rollout, setRollout] = React.useState(flag.rolloutPercent);
  const [addingOverride, setAddingOverride] = React.useState(false);
  React.useEffect(() => setRollout(flag.rolloutPercent), [flag.rolloutPercent]);

  const apply = (updated: FeatureFlag) => {
    setData("adminListFlags", undefined, (old) => (old ? { items: old.items.map((f) => (f.key === updated.key ? updated : f)) } : old));
    void invalidate("adminGetTenant");
  };
  const upsert = useApiMutation("adminUpsertFlag", {
    onSuccess: (f) => {
      apply(f);
      toast.success(`${f.key} updated`);
    },
    onError: (e) => {
      setRollout(flag.rolloutPercent);
      toastError("Could not update flag", e);
    },
  });
  const delOverride = useApiMutation("adminDeleteFlagOverride", { onSuccess: apply, onError: (e) => toastError("Could not remove override", e) });
  const setOverride = useApiMutation("adminSetFlagOverride", { onSuccess: apply, onError: (e) => toastError("Could not set override", e) });

  const save = (patch: Partial<Pick<FeatureFlag, "enabled" | "rolloutPercent" | "isKillSwitch" | "description">>) =>
    upsert.mutate({
      params: { key: flag.key },
      body: {
        description: patch.description ?? flag.description,
        enabled: patch.enabled ?? flag.enabled,
        rolloutPercent: patch.rolloutPercent ?? flag.rolloutPercent,
        isKillSwitch: patch.isKillSwitch ?? flag.isKillSwitch,
      },
    });

  const killed = flag.isKillSwitch && !flag.enabled;

  return (
    <Card className={cn("overflow-hidden p-0", killed && "border-warning/50")}>
      <div className="flex flex-wrap items-start gap-4 p-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold">{flag.key}</span>
            {flag.isKillSwitch ? (
              <Badge tone="warning" size="sm" icon={<OctagonAlert />}>
                Kill switch
              </Badge>
            ) : null}
            {flag.enabled ? (
              <Badge tone="success" size="sm" dot>
                On{flag.rolloutPercent < 100 ? ` · ${flag.rolloutPercent}%` : ""}
              </Badge>
            ) : (
              <Badge tone={killed ? "danger" : "neutral"} size="sm" dot>
                Off
              </Badge>
            )}
            {flag.overrides.length > 0 ? (
              <Badge tone="brand" size="sm">
                {flag.overrides.length} override{flag.overrides.length > 1 ? "s" : ""}
              </Badge>
            ) : null}
          </div>
          <p className="text-13 text-fg-secondary">{flag.description || <span className="text-fg-tertiary">No description</span>}</p>
          <p className="text-11 text-fg-tertiary">Updated {relative(flag.updatedAt)}</p>
        </div>
        <div className="flex items-center gap-5">
          <label className="flex items-center gap-2 text-13">
            <span className="text-fg-secondary">Rollout</span>
            <Input
              type="number"
              size="sm"
              min={0}
              max={100}
              value={rollout}
              disabled={!canEdit || upsert.isPending}
              onChange={(e) => setRollout(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              onBlur={() => rollout !== flag.rolloutPercent && save({ rolloutPercent: rollout })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-16 text-end tabular"
              containerClassName="w-20"
              trailing={<span className="text-xs text-fg-tertiary">%</span>}
            />
          </label>
          <Switch
            checked={flag.enabled}
            disabled={!canEdit || upsert.isPending}
            onCheckedChange={(enabled) => save({ enabled })}
            aria-label={`${flag.key} global`}
            label="Global"
          />
        </div>
      </div>
      <div className="border-t border-line-subtle bg-subtle/40 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="me-1 text-xs font-medium text-fg-secondary">Tenant overrides</span>
          {flag.overrides.length === 0 ? <span className="text-xs text-fg-tertiary">None — all tenants follow the global value.</span> : null}
          {flag.overrides.map((o) => (
            <span
              key={o.workspaceId}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border py-0.5 ps-2.5 pe-1 text-xs",
                o.enabled ? "border-success/30 bg-success-subtle text-success-text" : "border-line bg-muted text-fg-secondary",
              )}
              title={o.reason ?? undefined}
            >
              <Link href={`/admin/tenants/${o.workspaceId}`} className="font-medium hover:underline">
                {o.workspaceName}
              </Link>
              <button
                type="button"
                className="rounded px-1 font-semibold hover:bg-black/5 disabled:opacity-50"
                disabled={!canEdit || setOverride.isPending}
                onClick={() => setOverride.mutate({ params: { key: flag.key, workspaceId: o.workspaceId }, body: { enabled: !o.enabled, reason: o.reason ?? undefined } })}
              >
                {o.enabled ? "ON" : "OFF"}
              </button>
              <IconButton
                label={`Remove override for ${o.workspaceName}`}
                icon={<X />}
                size="xs"
                variant="ghost"
                round
                disabled={!canEdit || delOverride.isPending}
                onClick={() => delOverride.mutate({ params: { key: flag.key, workspaceId: o.workspaceId } })}
              />
            </span>
          ))}
          <Button size="xs" variant="ghost" leftIcon={<Plus />} disabled={!canEdit} onClick={() => setAddingOverride(true)} className="ms-auto">
            Add override
          </Button>
        </div>
      </div>
      <AddOverrideDialog open={addingOverride} onOpenChange={setAddingOverride} flag={flag} onSaved={apply} />
    </Card>
  );
}

function AddOverrideDialog({ open, onOpenChange, flag, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; flag: FeatureFlag; onSaved: (f: FeatureFlag) => void }) {
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<{ id: string; name: string } | null>(null);
  const [enabled, setEnabled] = React.useState(!flag.enabled);
  const [reason, setReason] = React.useState("");
  const errorMessage = useErrorMessage();
  React.useEffect(() => {
    if (!open) {
      setQ("");
      setPicked(null);
      setReason("");
      setEnabled(!flag.enabled);
    }
  }, [open, flag.enabled]);

  const tenants = useApiQuery("adminListTenants", { query: { q: q || undefined, limit: 8 } }, { enabled: open && q.length >= 2 });
  const save = useApiMutation("adminSetFlagOverride", {
    onSuccess: (f) => {
      onSaved(f);
      toast.success("Override saved");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader icon={<Flag />}>
          <DialogTitle>Override {flag.key}</DialogTitle>
          <DialogDescription>Force this flag on or off for one tenant. {flag.isKillSwitch && !flag.enabled ? "The kill switch is OFF, so an override cannot turn it on." : ""}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {picked ? (
            <div className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-13">
              <Building2 className="size-4 text-fg-tertiary" />
              <span className="flex-1 font-medium">{picked.name}</span>
              <IconButton label="Change tenant" icon={<X />} size="xs" variant="ghost" onClick={() => setPicked(null)} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <SearchInput size="sm" placeholder="Search tenant by name, email or id…" onDebouncedChange={setQ} autoFocus />
              <div className="flex max-h-56 flex-col overflow-y-auto rounded-lg border border-line">
                {q.length < 2 ? (
                  <p className="flex items-center gap-2 px-3 py-4 text-13 text-fg-tertiary">
                    <Search className="size-4" /> Type at least 2 characters
                  </p>
                ) : tenants.isPending ? (
                  <div className="flex flex-col gap-2 p-3">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ) : (tenants.data?.items ?? []).length === 0 ? (
                  <p className="px-3 py-4 text-13 text-fg-tertiary">No tenants found</p>
                ) : (
                  tenants.data?.items.map((t) => (
                    <button
                      key={t.workspaceId}
                      type="button"
                      onClick={() => setPicked({ id: t.workspaceId, name: t.name })}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-start text-13 hover:bg-hover"
                    >
                      <span className="truncate font-medium">{t.name}</span>
                      <span className="truncate text-11 text-fg-tertiary">{t.owner?.email ?? t.slug}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
          <Switch checked={enabled} onCheckedChange={setEnabled} label={enabled ? "Force ON for this tenant" : "Force OFF for this tenant"} />
          <Field label="Reason" hint="Optional, saved with the override and in the audit log.">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Pilot tenant for voice notes" />
          </Field>
          {save.isError ? <Alert tone="danger">{errorMessage(save.error)}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!picked}
            loading={save.isPending}
            onClick={() => picked && save.mutate({ params: { key: flag.key, workspaceId: picked.id }, body: { enabled, reason: reason.trim() || undefined } })}
          >
            Save override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateFlagDialog({ open, onOpenChange, existing }: { open: boolean; onOpenChange: (o: boolean) => void; existing: Set<string> }) {
  const [key, setKey] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [enabled, setEnabled] = React.useState(false);
  const [killSwitch, setKillSwitch] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const invalidate = useInvalidate();
  const errorMessage = useErrorMessage();
  React.useEffect(() => {
    if (!open) {
      setKey("");
      setDescription("");
      setEnabled(false);
      setKillSwitch(false);
      setTouched(false);
    }
  }, [open]);

  const keyError = !FlagKey.safeParse(key).success
    ? "2–64 chars: lowercase letters, digits, dots and underscores (e.g. ai.voice_notes)"
    : existing.has(key)
      ? "A flag with this key already exists"
      : undefined;
  const create = useApiMutation("adminUpsertFlag", {
    onSuccess: (f) => {
      toast.success(`${f.key} created`);
      void invalidate("adminListFlags");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (keyError) return;
            create.mutate({ params: { key }, body: { description: description.trim(), enabled, rolloutPercent: 100, isKillSwitch: killSwitch } });
          }}
          noValidate
        >
          <DialogHeader icon={<Flag />}>
            <DialogTitle>New feature flag</DialogTitle>
            <DialogDescription>Flags are read by the API, worker and web. Overrides can be added per tenant after creating.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Key" required error={touched ? keyError : undefined}>
              <Input value={key} onChange={(e) => setKey(e.target.value.trim().toLowerCase())} placeholder="comments.automation" className="font-mono" autoFocus />
            </Field>
            <Field label="Description">
              <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="What does this flag control?" />
            </Field>
            <Switch checked={enabled} onCheckedChange={setEnabled} label="Enabled globally" />
            <Switch checked={killSwitch} onCheckedChange={setKillSwitch} label="Kill switch" description="When OFF globally, overrides cannot re-enable it." />
            {create.isError ? <Alert tone="danger">{errorMessage(create.error)}</Alert> : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending} leftIcon={<Plus />}>
              Create flag
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

