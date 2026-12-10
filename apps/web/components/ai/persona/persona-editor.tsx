"use client";

import {
  BusinessType,
  type AiSettings,
  type BusinessType as BusinessTypeT,
  type EscalationLevel,
  type Guardrails,
  type Honorific,
  type MessagingChannel,
  type ModelTier,
  type ReplyLanguage,
  type Tone,
  type UpdateAiSettingsBody,
} from "@ecom/contracts";
import { parseTakaToMinor } from "@ecom/shared/format";
import {
  BadgePercent,
  Bot,
  Building2,
  Crown,
  Gauge,
  Handshake,
  Heart,
  Languages,
  Lock,
  MessageCircle,
  Mic,
  ShieldCheck,
  Smile,
  Sparkles,
  UserRound,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useApiQuery, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { OptionCards } from "../shared/option-cards";
import { SaveBar, useUnsavedChangesGuard } from "../shared/save-bar";
import { TagInput } from "../shared/tag-input";
import { PersonaPreview } from "./persona-preview";

const CHANNELS: MessagingChannel[] = ["messenger", "instagram", "whatsapp"];

interface FormState {
  enabled: boolean;
  businessName: string;
  businessType: BusinessTypeT | null;
  businessDescription: string;
  tone: Tone;
  honorific: Honorific;
  replyLanguage: ReplyLanguage;
  customInstructions: string;
  disclosureText: string;
  guardrails: Guardrails;
  /** Taka text for humanApprovalAboveMinor ("" = no limit). */
  approvalTaka: string;
  modelTier: ModelTier;
  voiceNotesEnabled: boolean;
  channels: Record<MessagingChannel, boolean>;
  commentsEnabled: boolean;
}

function toForm(s: AiSettings): FormState {
  return {
    enabled: s.enabled,
    businessName: s.businessName,
    businessType: s.businessType,
    businessDescription: s.businessDescription ?? "",
    tone: s.tone,
    honorific: s.honorific,
    replyLanguage: s.replyLanguage,
    customInstructions: s.customInstructions ?? "",
    disclosureText: s.disclosureText,
    guardrails: { ...s.guardrails },
    approvalTaka: s.guardrails.humanApprovalAboveMinor === null ? "" : String(Math.round(s.guardrails.humanApprovalAboveMinor / 100)),
    modelTier: s.modelTier,
    voiceNotesEnabled: s.voiceNotesEnabled,
    channels: {
      messenger: s.channels.messenger ?? true,
      instagram: s.channels.instagram ?? true,
      whatsapp: s.channels.whatsapp ?? true,
    },
    commentsEnabled: s.commentsEnabled,
  };
}

function approvalMinor(f: FormState): number | null | "invalid" {
  if (!f.approvalTaka.trim()) return null;
  const v = parseTakaToMinor(f.approvalTaka);
  return v === null || v < 0 ? "invalid" : v;
}

function buildPatch(base: FormState, f: FormState): UpdateAiSettingsBody {
  const body: UpdateAiSettingsBody = {};
  if (f.enabled !== base.enabled) body.enabled = f.enabled;
  if (f.businessName.trim() !== base.businessName) body.businessName = f.businessName.trim();
  if (f.businessType !== base.businessType && f.businessType) body.businessType = f.businessType;
  if (f.businessDescription.trim() !== base.businessDescription.trim()) body.businessDescription = f.businessDescription.trim() || null;
  if (f.tone !== base.tone) body.tone = f.tone;
  if (f.honorific !== base.honorific) body.honorific = f.honorific;
  if (f.replyLanguage !== base.replyLanguage) body.replyLanguage = f.replyLanguage;
  if (f.customInstructions.trim() !== base.customInstructions.trim()) body.customInstructions = f.customInstructions.trim() || null;
  if (f.disclosureText.trim() !== base.disclosureText.trim()) body.disclosureText = f.disclosureText.trim();
  const minor = approvalMinor(f);
  const nextGuardrails: Guardrails = { ...f.guardrails, humanApprovalAboveMinor: minor === "invalid" ? f.guardrails.humanApprovalAboveMinor : minor };
  if (JSON.stringify(nextGuardrails) !== JSON.stringify(base.guardrails)) body.guardrails = nextGuardrails;
  if (f.modelTier !== base.modelTier) body.modelTier = f.modelTier;
  if (f.voiceNotesEnabled !== base.voiceNotesEnabled) body.voiceNotesEnabled = f.voiceNotesEnabled;
  if (CHANNELS.some((c) => f.channels[c] !== base.channels[c])) body.channels = { ...f.channels };
  if (f.commentsEnabled !== base.commentsEnabled) body.commentsEnabled = f.commentsEnabled;
  return body;
}

function PersonaSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        {Array.from({ length: 4 }, (_, i) => (
          <Card key={i}>
            <div className="flex flex-col gap-4 p-5">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton shape="block" className="h-24" />
                <Skeleton shape="block" className="h-24" />
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Skeleton shape="block" className="hidden h-[520px] rounded-2xl lg:block" />
    </div>
  );
}

export function PersonaEditor() {
  const t = useTranslations("ai.persona");
  const tc = useTranslations("ai.common");
  const fmt = useFormat();
  const { can } = useSession();
  const canEdit = can("owner", "admin");
  const toastError = useToastError();
  const setData = useSetApiData();

  const query = useApiQuery("getAiSettings");
  const [base, setBase] = React.useState<FormState | null>(null);
  const [form, setForm] = React.useState<FormState | null>(null);
  const baseRef = React.useRef<FormState | null>(null);

  // Adopt server state when it first arrives, or when it changes while the user has no local edits.
  React.useEffect(() => {
    if (!query.data) return;
    const next = toForm(query.data);
    const prevBase = baseRef.current;
    baseRef.current = next;
    setForm((prevForm) => (prevForm && prevBase && JSON.stringify(prevForm) !== JSON.stringify(prevBase) ? prevForm : next));
    setBase(next);
  }, [query.data]);

  const mutation = useApiMutation("updateAiSettings", {
    onSuccess: (data) => {
      setData("getAiSettings", undefined, () => data);
      const next = toForm(data);
      baseRef.current = next;
      setBase(next);
      setForm(next);
      toast.success(t("saved"));
    },
    onError: (error) => toastError(t("saveFailed"), error),
  });

  const patch = React.useMemo(() => (base && form ? buildPatch(base, form) : {}), [base, form]);
  const dirty = Object.keys(patch).length > 0;
  useUnsavedChangesGuard(dirty);

  if (query.error) {
    return (
      <Card>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </Card>
    );
  }
  if (!form || !base) return <PersonaSkeleton />;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const setGuard = <K extends keyof Guardrails>(key: K, value: Guardrails[K]) =>
    setForm((f) => (f ? { ...f, guardrails: { ...f.guardrails, [key]: value } } : f));

  const nameError = !form.businessName.trim() ? t("business.nameRequired") : form.businessName.trim().length > 80 ? t("business.nameTooLong") : null;
  const disclosureLen = form.disclosureText.trim().length;
  const disclosureError = disclosureLen < 10 ? t("disclosure.tooShort") : disclosureLen > 300 ? t("disclosure.tooLong") : null;
  const discountError =
    !Number.isInteger(form.guardrails.maxDiscountPercent) || form.guardrails.maxDiscountPercent < 0 || form.guardrails.maxDiscountPercent > 50
      ? t("guardrails.discountRange")
      : null;
  const approvalError = approvalMinor(form) === "invalid" ? t("guardrails.approvalInvalid") : null;
  const invalidMessage = nameError ?? disclosureError ?? discountError ?? approvalError;

  const readOnly = !canEdit;
  const activeChannels = CHANNELS.filter((c) => form.channels[c]).length;

  const toneOptions = (["friendly", "professional", "warm", "energetic"] as const).map((v) => ({
    value: v,
    title: t(`tone.options.${v}.title`),
    description: t(`tone.options.${v}.description`),
    icon: { friendly: <Smile />, professional: <Building2 />, warm: <Heart />, energetic: <Zap /> }[v],
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        {readOnly ? <Alert tone="info">{tc("readOnly")}</Alert> : null}

        {/* Status */}
        <Card tint={form.enabled ? "ai" : "none"} className="overflow-hidden">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5",
                  form.enabled ? "bg-ai text-white shadow-sm" : "bg-muted text-fg-tertiary",
                )}
              >
                <Bot />
              </span>
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{t("status.title")}</h2>
                  <Badge tone={form.enabled ? "ai" : "neutral"} dot pulse={form.enabled}>
                    {form.enabled ? t("status.on") : t("status.off")}
                  </Badge>
                </div>
                <p className="max-w-xl text-13 text-fg-secondary">{form.enabled ? t("status.onDescription") : t("status.offDescription")}</p>
              </div>
            </div>
            <Switch
              tone="ai"
              checked={form.enabled}
              onCheckedChange={(v) => set("enabled", v)}
              disabled={readOnly}
              aria-label={t("status.title")}
            />
          </div>
          <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
            {CHANNELS.map((c) => (
              <label key={c} className="flex cursor-pointer items-center justify-between gap-3 bg-surface px-5 py-3.5">
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <ChannelIcon channel={c} size={18} />
                  {tc(`channels.${c}`)}
                </span>
                <Switch
                  size="sm"
                  tone="ai"
                  checked={form.channels[c]}
                  disabled={readOnly || !form.enabled}
                  onCheckedChange={(v) => set("channels", { ...form.channels, [c]: v })}
                  aria-label={tc(`channels.${c}`)}
                />
              </label>
            ))}
            <label className="flex cursor-pointer items-center justify-between gap-3 bg-surface px-5 py-3.5">
              <span className="flex items-center gap-2.5 text-sm font-medium">
                <ChannelIcon channel="facebook" size={18} />
                {t("status.comments")}
              </span>
              <Switch
                size="sm"
                tone="ai"
                checked={form.commentsEnabled}
                disabled={readOnly || !form.enabled}
                onCheckedChange={(v) => set("commentsEnabled", v)}
                aria-label={t("status.comments")}
              />
            </label>
          </div>
          {form.enabled && activeChannels === 0 && !form.commentsEnabled ? (
            <div className="border-t border-line px-5 py-3">
              <p className="text-13 text-warning-text">{t("status.noChannels")}</p>
            </div>
          ) : null}
        </Card>

        {/* Business */}
        <Card>
          <CardHeader icon={<Building2 />} title={t("business.title")} description={t("business.description")} />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("business.name")} required error={nameError} hint={t("business.nameHint")}>
              <Input value={form.businessName} maxLength={80} disabled={readOnly} onChange={(e) => set("businessName", e.target.value)} />
            </Field>
            <Field label={t("business.type")} hint={t("business.typeHint")}>
              {(props) => (
                <Select value={form.businessType ?? undefined} onValueChange={(v) => set("businessType", v as BusinessTypeT)} disabled={readOnly}>
                  <SelectTrigger id={props.id} aria-describedby={props["aria-describedby"]}>
                    <SelectValue placeholder={t("business.typePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {BusinessType.options.map((bt) => (
                      <SelectItem key={bt} value={bt}>
                        {t(`businessTypes.${bt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field className="sm:col-span-2" label={t("business.about")} hint={t("business.aboutHint")}>
              <Textarea
                value={form.businessDescription}
                maxLength={2000}
                showCount
                rows={4}
                disabled={readOnly}
                placeholder={t("business.aboutPlaceholder")}
                onChange={(e) => set("businessDescription", e.target.value)}
              />
            </Field>
          </CardContent>
        </Card>

        {/* Voice */}
        <Card>
          <CardHeader icon={<Sparkles />} title={t("tone.title")} description={t("tone.description")} />
          <CardContent className="flex flex-col gap-6">
            <OptionCards label={t("tone.title")} value={form.tone} onChange={(v) => set("tone", v)} options={toneOptions} columns={2} disabled={readOnly} />

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <Handshake className="size-4 text-fg-tertiary" />
                  {t("honorific.title")}
                </h4>
                <p className="text-13 text-fg-secondary">{t("honorific.description")}</p>
              </div>
              <OptionCards
                label={t("honorific.title")}
                value={form.honorific}
                onChange={(v) => set("honorific", v)}
                disabled={readOnly}
                options={(["apni", "tumi"] as const).map((v) => ({
                  value: v,
                  title: t(`honorific.options.${v}.title`),
                  description: t(`honorific.options.${v}.description`),
                  example: t(`honorific.options.${v}.example`),
                  icon: v === "apni" ? <UserRound /> : <Users />,
                  badge: v === "apni" ? <Badge size="sm" tone="brand">{tc("recommended")}</Badge> : undefined,
                }))}
              />
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <Languages className="size-4 text-fg-tertiary" />
                  {t("language.title")}
                </h4>
                <p className="text-13 text-fg-secondary">{t("language.description")}</p>
              </div>
              <OptionCards
                label={t("language.title")}
                value={form.replyLanguage}
                onChange={(v) => set("replyLanguage", v)}
                columns={4}
                disabled={readOnly}
                options={(["auto", "bn", "banglish", "en"] as const).map((v) => ({
                  value: v,
                  title: t(`language.options.${v}.title`),
                  description: t(`language.options.${v}.description`),
                  badge: v === "auto" ? <Badge size="sm" tone="brand">{tc("recommended")}</Badge> : undefined,
                }))}
              />
            </div>
          </CardContent>
        </Card>

        {/* Disclosure */}
        <Card>
          <CardHeader icon={<ShieldCheck />} title={t("disclosure.title")} description={t("disclosure.description")} actions={<Badge tone="info" icon={<Lock />}>{t("disclosure.alwaysOn")}</Badge>} />
          <CardContent className="flex flex-col gap-3">
            <Field label={t("disclosure.label")} error={disclosureError} hint={t("disclosure.hint")}>
              <Textarea
                value={form.disclosureText}
                maxLength={300}
                showCount
                rows={3}
                disabled={readOnly}
                onChange={(e) => set("disclosureText", e.target.value)}
              />
            </Field>
          </CardContent>
        </Card>

        {/* Custom instructions */}
        <Card>
          <CardHeader icon={<MessageCircle />} title={t("instructions.title")} description={t("instructions.description")} />
          <CardContent className="flex flex-col gap-3">
            <Textarea
              value={form.customInstructions}
              maxLength={4000}
              showCount
              rows={6}
              disabled={readOnly}
              placeholder={t("instructions.placeholder")}
              onChange={(e) => set("customInstructions", e.target.value)}
              aria-label={t("instructions.title")}
            />
            <ul className="grid gap-2 text-13 text-fg-secondary sm:grid-cols-2">
              {(["tip1", "tip2", "tip3", "tip4"] as const).map((k) => (
                <li key={k} className="flex gap-2 rounded-lg bg-subtle px-3 py-2">
                  <Sparkles className="mt-0.5 size-3.5 shrink-0 text-ai" />
                  {t(`instructions.${k}`)}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Guardrails */}
        <Card>
          <CardHeader icon={<ShieldCheck />} title={t("guardrails.title")} description={t("guardrails.description")} />
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <Gauge className="size-4 text-fg-tertiary" />
                  {t("guardrails.escalation.title")}
                </h4>
                <p className="text-13 text-fg-secondary">{t("guardrails.escalation.description")}</p>
              </div>
              <SegmentedControl<EscalationLevel>
                label={t("guardrails.escalation.title")}
                value={form.guardrails.escalation}
                onValueChange={(v) => !readOnly && setGuard("escalation", v)}
                options={(["cautious", "balanced", "autonomous"] as const).map((v) => ({ value: v, label: t(`guardrails.escalation.options.${v}.title`) }))}
                className="w-fit"
              />
              <p className="rounded-lg border border-line-subtle bg-subtle px-3 py-2 text-13 text-fg-secondary">
                {t(`guardrails.escalation.options.${form.guardrails.escalation}.description`)}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("guardrails.handoffKeywords")} hint={t("guardrails.handoffKeywordsHint")} className="sm:col-span-2">
                {(props) => (
                  <TagInput
                    {...props}
                    value={form.guardrails.handoffKeywords}
                    onChange={(v) => setGuard("handoffKeywords", v)}
                    max={30}
                    maxLength={60}
                    disabled={readOnly}
                    placeholder={t("guardrails.handoffKeywordsPlaceholder")}
                  />
                )}
              </Field>
              <Field label={t("guardrails.blockedTopics")} hint={t("guardrails.blockedTopicsHint")}>
                {(props) => (
                  <TagInput
                    {...props}
                    tone="danger"
                    value={form.guardrails.blockedTopics}
                    onChange={(v) => setGuard("blockedTopics", v)}
                    max={20}
                    maxLength={80}
                    disabled={readOnly}
                    placeholder={t("guardrails.blockedTopicsPlaceholder")}
                  />
                )}
              </Field>
              <Field label={t("guardrails.allowedTopics")} hint={t("guardrails.allowedTopicsHint")}>
                {(props) => (
                  <TagInput
                    {...props}
                    value={form.guardrails.allowedTopics}
                    onChange={(v) => setGuard("allowedTopics", v)}
                    max={20}
                    maxLength={80}
                    disabled={readOnly}
                    placeholder={t("guardrails.allowedTopicsPlaceholder")}
                  />
                )}
              </Field>
              <Field label={t("guardrails.maxDiscount")} hint={t("guardrails.maxDiscountHint")} error={discountError}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={50}
                  step={1}
                  disabled={readOnly}
                  value={Number.isFinite(form.guardrails.maxDiscountPercent) ? form.guardrails.maxDiscountPercent : ""}
                  trailing={<BadgePercent className="size-4 text-fg-tertiary" />}
                  onChange={(e) => setGuard("maxDiscountPercent", e.target.value === "" ? 0 : Number(e.target.value))}
                />
              </Field>
              <Field label={t("guardrails.approvalAbove")} hint={t("guardrails.approvalAboveHint")} error={approvalError}>
                <Input
                  inputMode="numeric"
                  prefix="৳"
                  disabled={readOnly}
                  placeholder={t("guardrails.noLimit")}
                  value={form.approvalTaka}
                  onChange={(e) => set("approvalTaka", e.target.value)}
                />
              </Field>
            </div>

            <div className="flex flex-col divide-y divide-line-subtle rounded-xl border border-line">
              <div className="px-4 py-3">
                <Switch
                  label={t("guardrails.hidePrices")}
                  description={t("guardrails.hidePricesHint")}
                  checked={form.guardrails.hidePricesInComments}
                  onCheckedChange={(v) => setGuard("hidePricesInComments", v)}
                  disabled={readOnly}
                />
              </div>
              <div className="px-4 py-3">
                <Switch
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <Mic className="size-3.5 text-fg-tertiary" />
                      {t("guardrails.voiceNotes")}
                    </span>
                  }
                  description={t("guardrails.voiceNotesHint")}
                  checked={form.voiceNotesEnabled}
                  onCheckedChange={(v) => set("voiceNotesEnabled", v)}
                  disabled={readOnly}
                />
              </div>
            </div>
            <p className="flex items-start gap-2 text-13 text-fg-tertiary">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" />
              {t("guardrails.verifierNote")}
            </p>
          </CardContent>
        </Card>

        {/* Model tier */}
        <Card>
          <CardHeader icon={<Crown />} title={t("model.title")} description={t("model.description")} />
          <CardContent>
            <OptionCards
              label={t("model.title")}
              value={form.modelTier}
              onChange={(v) => set("modelTier", v)}
              tone="ai"
              disabled={readOnly}
              options={[
                {
                  value: "standard",
                  title: t("model.standard.title"),
                  description: t("model.standard.description"),
                  example: t("model.standard.cost", { credits: fmt.number(1) }),
                  icon: <Zap />,
                  badge: <Badge size="sm" tone="ai">{tc("recommended")}</Badge>,
                },
                {
                  value: "pro",
                  title: t("model.pro.title"),
                  description: t("model.pro.description"),
                  example: t("model.pro.cost", { credits: fmt.number(5) }),
                  icon: <Crown />,
                  badge: <Badge size="sm" tone="neutral">{tc("comingSoon")}</Badge>,
                  disabled: base.modelTier !== "pro",
                },
              ]}
            />
          </CardContent>
        </Card>

        <div className="flex flex-col items-start gap-3 rounded-xl border border-ai/20 bg-ai-subtle/50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-semibold text-fg">{t("testCta.title")}</p>
            <p className="text-13 text-fg-secondary">{t("testCta.description")}</p>
          </div>
          <Link href="/ai/test-lab" className={buttonVariants({ variant: "ai", size: "sm" })}>
            <Sparkles className="size-4" />
            {t("testCta.action")}
          </Link>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-6">
          <PersonaPreview
            businessName={form.businessName.trim() || base.businessName}
            tone={form.tone}
            honorific={form.honorific}
            replyLanguage={form.replyLanguage}
            disclosure={form.disclosureText}
            enabled={form.enabled}
          />
        </div>
      </aside>

      <div className="lg:col-span-2">
        <SaveBar
          dirty={dirty}
          saving={mutation.isPending}
          invalidMessage={invalidMessage}
          readOnly={readOnly}
          onSave={() => {
            if (invalidMessage) return;
            mutation.mutate({ body: patch });
          }}
          onDiscard={() => setForm(base)}
        />
      </div>
    </div>
  );
}
