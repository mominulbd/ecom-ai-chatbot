"use client";

import {
  CreateWhatsAppTemplateBody,
  WA_TEMPLATE_LANGUAGES,
  WA_TEMPLATE_LIMITS,
  checkTemplateVariables,
  type WaTemplateCategory,
} from "@ecom/contracts";
import {
  Bold,
  Braces,
  CheckCircle2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Italic,
  Megaphone,
  MessageSquarePlus,
  MousePointerClick,
  Phone,
  Plus,
  Reply,
  Send,
  Strikethrough,
  Trash2,
  Type,
  Upload,
  Video,
  Wrench,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { apiFieldsToCodes, issuesToCodes } from "./template-meta";
import { TemplatePreview } from "./template-preview";
import { HEADER_ACCEPT, uploadMessageMedia } from "./upload";

type HeaderKind = "NONE" | "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT";
type ButtonDraft =
  | { key: string; type: "QUICK_REPLY"; text: string }
  | { key: string; type: "URL"; text: string; url: string; dynamic: boolean; example: string }
  | { key: string; type: "PHONE_NUMBER"; text: string; phoneNumber: string };

interface Draft {
  channelConnectionId: string;
  name: string;
  language: string;
  category: Exclude<WaTemplateCategory, "AUTHENTICATION">;
  allowCategoryChange: boolean;
  headerKind: HeaderKind;
  headerText: string;
  headerExample: string;
  headerMedia: { id: string; previewUrl: string | null; fileName: string } | null;
  body: string;
  bodyExamples: string[];
  footer: string;
  buttons: ButtonDraft[];
}

const newKey = () => Math.random().toString(36).slice(2);

/** Lowercase, underscores, ascii only (Meta's name rule). */
function toTemplateName(v: string): string {
  return v
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, WA_TEMPLATE_LIMITS.nameMax);
}

function toBody(d: Draft): unknown {
  const header =
    d.headerKind === "NONE"
      ? null
      : d.headerKind === "TEXT"
        ? { format: "TEXT", text: d.headerText, example: checkTemplateVariables(d.headerText).count > 0 ? d.headerExample || null : null }
        : { format: d.headerKind, exampleMediaId: d.headerMedia?.id ?? null, exampleUrl: null };
  return {
    channelConnectionId: d.channelConnectionId,
    name: d.name,
    language: d.language,
    category: d.category,
    allowCategoryChange: d.allowCategoryChange,
    components: {
      header,
      body: { text: d.body, examples: d.bodyExamples.slice(0, checkTemplateVariables(d.body).count) },
      footer: d.footer.trim() ? { text: d.footer } : null,
      buttons: d.buttons.map((b) =>
        b.type === "URL"
          ? { type: "URL", text: b.text, url: b.dynamic ? `${b.url.replace(/\{\{\s*1\s*\}\}$/, "")}{{1}}` : b.url, example: b.dynamic ? b.example || null : null }
          : b.type === "PHONE_NUMBER"
            ? { type: "PHONE_NUMBER", text: b.text, phoneNumber: b.phoneNumber }
            : { type: "QUICK_REPLY", text: b.text },
      ),
    },
  };
}

export function TemplateForm({ initialChannelId }: { initialChannelId: string | null }) {
  const t = useTranslations("channels.templates");
  const tf = useTranslations("channels.templates.form");
  const tv = useTranslations("channels.templates.validation");
  const fmt = useFormat();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const { can } = useSession();
  const canManage = can("owner", "admin");

  const channels = useApiQuery("listChannels");
  const waChannels = React.useMemo(() => (channels.data?.items ?? []).filter((c) => c.type === "whatsapp"), [channels.data]);

  const [d, setD] = React.useState<Draft>({
    channelConnectionId: initialChannelId ?? "",
    name: "",
    language: "bn",
    category: "UTILITY",
    allowCategoryChange: true,
    headerKind: "NONE",
    headerText: "",
    headerExample: "",
    headerMedia: null,
    body: "",
    bodyExamples: [],
    footer: "",
    buttons: [],
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));
  React.useEffect(() => {
    if (!d.channelConnectionId && waChannels[0]) setD((prev) => ({ ...prev, channelConnectionId: waChannels[0]!.id }));
  }, [d.channelConnectionId, waChannels]);

  const [submitted, setSubmitted] = React.useState(false);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string>>({});
  const [uploading, setUploading] = React.useState(false);
  const bodyRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const bodyVars = checkTemplateVariables(d.body);
  const headerVars = d.headerKind === "TEXT" ? checkTemplateVariables(d.headerText).count : 0;
  const parsed = CreateWhatsAppTemplateBody.safeParse(toBody(d));
  const clientErrors = parsed.success ? {} : issuesToCodes(parsed.error.issues);
  const errors = { ...clientErrors, ...serverErrors };
  const err = (path: string) => {
    const code = errors[path];
    if (!code || (!submitted && !serverErrors[path] && !LIVE_CODES.has(code))) return undefined;
    return tv.has(code) ? tv(code) : tv("invalid");
  };

  // Keep one example slot per body variable.
  React.useEffect(() => {
    setD((prev) => (prev.bodyExamples.length === bodyVars.count ? prev : { ...prev, bodyExamples: Array.from({ length: bodyVars.count }, (_, i) => prev.bodyExamples[i] ?? "") }));
  }, [bodyVars.count]);

  const create = useApiMutation("createWhatsAppTemplate");

  function insertAtCursor(snippet: string, wrap?: boolean) {
    const el = bodyRef.current;
    const start = el?.selectionStart ?? d.body.length;
    const end = el?.selectionEnd ?? d.body.length;
    const selected = d.body.slice(start, end);
    const text = wrap ? `${snippet}${selected || tf("body.sample")}${snippet}` : snippet;
    const next = d.body.slice(0, start) + text + d.body.slice(end);
    set("body", next.slice(0, WA_TEMPLATE_LIMITS.bodyMax));
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + text.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  function addVariable() {
    const next = bodyVars.error ? 1 : bodyVars.count + 1;
    const before = d.body.slice(0, bodyRef.current?.selectionStart ?? d.body.length);
    insertAtCursor(`${before && !/\s$/.test(before) ? " " : ""}{{${next}}}`);
  }

  function addButton(type: ButtonDraft["type"]) {
    setD((prev) => {
      const b: ButtonDraft =
        type === "QUICK_REPLY"
          ? { key: newKey(), type, text: "" }
          : type === "URL"
            ? { key: newKey(), type, text: "", url: "https://", dynamic: false, example: "" }
            : { key: newKey(), type, text: "", phoneNumber: "+880" };
      // Keep quick replies grouped together (Meta rule): quick replies first, then call-to-action buttons.
      const qr = prev.buttons.filter((x) => x.type === "QUICK_REPLY");
      const cta = prev.buttons.filter((x) => x.type !== "QUICK_REPLY");
      return { ...prev, buttons: type === "QUICK_REPLY" ? [...qr, b, ...cta] : [...qr, ...cta, b] };
    });
  }
  const updateButton = (key: string, patch: Partial<ButtonDraft>) =>
    setD((prev) => ({ ...prev, buttons: prev.buttons.map((b) => (b.key === key ? ({ ...b, ...patch } as ButtonDraft) : b)) }));

  const count = (type: ButtonDraft["type"]) => d.buttons.filter((b) => b.type === type).length;
  const buttonLimits = {
    QUICK_REPLY: count("QUICK_REPLY") >= WA_TEMPLATE_LIMITS.quickReplyMax,
    URL: count("URL") >= WA_TEMPLATE_LIMITS.urlButtonsMax,
    PHONE_NUMBER: count("PHONE_NUMBER") >= WA_TEMPLATE_LIMITS.phoneButtonsMax,
  };
  const buttonsFull = d.buttons.length >= WA_TEMPLATE_LIMITS.buttonsMax;

  async function onPickFile(file: File) {
    setUploading(true);
    try {
      const asset = await uploadMessageMedia(file);
      set("headerMedia", { id: asset.id, previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null, fileName: file.name });
      setServerErrors((e) => ({ ...e, "components.header.exampleMediaId": "" }));
    } catch (e) {
      toast.error(tf("header.uploadFailed"), e instanceof ApiError ? { description: errorMessage(e) } : undefined);
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    setSubmitted(true);
    if (!parsed.success) {
      toast.error(tf("fixErrors"));
      return;
    }
    try {
      const created = await create.mutateAsync({ body: parsed.data });
      void invalidate("listWhatsAppTemplates");
      toast.success(tf("submitted", { name: created.name }), { description: tf("submittedHint") });
      router.push(`/channels/whatsapp/templates?channel=${created.channelConnectionId}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "VALIDATION_FAILED") {
        const codes = apiFieldsToCodes(e.fields);
        setServerErrors(codes);
      }
      toast.error(tf("submitFailed"), { description: errorMessage(e) });
    }
  }

  if (channels.isPending) return <Skeleton shape="block" className="h-96 rounded-xl" />;
  if (!canManage) {
    return <EmptyState size="lg" icon={<Wrench />} title={tf("noAccess")} description={t("readOnly")} />;
  }

  const preview = {
    header:
      d.headerKind === "NONE"
        ? null
        : d.headerKind === "TEXT"
          ? { format: "TEXT" as const, text: d.headerText }
          : { format: d.headerKind, exampleUrl: d.headerMedia?.previewUrl ?? null },
    body: { text: d.body },
    footer: d.footer ? { text: d.footer } : null,
    buttons: d.buttons.map((b) => ({ type: b.type, text: b.text })),
  };
  const channel = waChannels.find((c) => c.id === d.channelConnectionId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t("breadcrumb"), href: "/channels" },
          { label: t("title"), href: `/channels/whatsapp/templates${d.channelConnectionId ? `?channel=${d.channelConnectionId}` : ""}` },
          { label: tf("title") },
        ]}
        icon={<MessageSquarePlus />}
        title={tf("title")}
        description={tf("description")}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          {/* Basics */}
          <Card>
            <CardHeader icon={<FileText />} title={tf("basics.title")} description={tf("basics.description")} />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {waChannels.length > 1 ? (
                <Field label={tf("basics.channel")} className="sm:col-span-2">
                  {(ids) => (
                    <Select value={d.channelConnectionId} onValueChange={(v) => set("channelConnectionId", v)}>
                      <SelectTrigger {...ids}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {waChannels.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                            {c.username ? ` · ${c.username}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              ) : null}
              <Field label={tf("basics.name")} hint={tf("basics.nameHint")} error={err("name")} required>
                <Input value={d.name} onChange={(e) => set("name", toTemplateName(e.target.value))} placeholder="order_shipped" className="font-mono" maxLength={WA_TEMPLATE_LIMITS.nameMax} />
              </Field>
              <Field label={tf("basics.language")} hint={tf("basics.languageHint")} error={err("language")} required>
                {(ids) => (
                  <Select value={d.language} onValueChange={(v) => set("language", v)}>
                    <SelectTrigger {...ids}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WA_TEMPLATE_LANGUAGES.map((l) => (
                        <SelectItem key={l} value={l}>
                          {tf(`languages.${l}`)} <span className="font-mono text-fg-tertiary">({l})</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <div className="flex flex-col gap-2 sm:col-span-2">
                <span className="text-sm font-medium text-fg">{tf("basics.category")}</span>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={tf("basics.category")}>
                  {(["UTILITY", "MARKETING"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={d.category === c}
                      onClick={() => set("category", c)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3.5 text-start transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                        d.category === c ? "border-brand bg-brand-subtle/40" : "border-line hover:border-line-hover hover:bg-hover",
                      )}
                    >
                      <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", d.category === c ? "bg-brand text-fg-on-brand" : "bg-muted text-fg-secondary")}>
                        {c === "UTILITY" ? <Wrench className="size-4" /> : <Megaphone className="size-4" />}
                      </span>
                      <span className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold text-fg">{t(`category.${c}`)}</span>
                        <span className="text-xs text-fg-secondary">{tf(`basics.categoryHint.${c}`)}</span>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-fg-tertiary">{tf("basics.authNote")}</p>
              </div>
            </CardContent>
          </Card>

          {/* Header */}
          <Card>
            <CardHeader icon={<Type />} title={tf("header.title")} description={tf("header.description")} actions={<Badge tone="neutral">{tf("optional")}</Badge>} />
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tf("header.title")}>
                {(["NONE", "TEXT", "IMAGE", "VIDEO", "DOCUMENT"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={d.headerKind === k}
                    onClick={() => setD((prev) => ({ ...prev, headerKind: k, headerMedia: k === prev.headerKind ? prev.headerMedia : null }))}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-13 font-medium transition-colors [&_svg]:size-3.5",
                      d.headerKind === k ? "border-brand bg-brand-subtle text-brand-text" : "border-line text-fg-secondary hover:bg-hover hover:text-fg",
                    )}
                  >
                    {k === "TEXT" ? <Type /> : k === "IMAGE" ? <ImageIcon /> : k === "VIDEO" ? <Video /> : k === "DOCUMENT" ? <FileText /> : <X />}
                    {k === "NONE" ? tf("header.none") : t(`header.formats.${k}`)}
                  </button>
                ))}
              </div>
              {d.headerKind === "TEXT" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={tf("header.text")} hint={tf("header.textHint", { max: fmt.number(WA_TEMPLATE_LIMITS.headerTextMax) })} error={err("components.header.text")}>
                    <Input
                      value={d.headerText}
                      maxLength={WA_TEMPLATE_LIMITS.headerTextMax}
                      onChange={(e) => set("headerText", e.target.value)}
                      trailing={
                        headerVars === 0 ? (
                          <button type="button" className="text-xs font-medium text-brand-text hover:underline" onClick={() => set("headerText", `${d.headerText}${d.headerText && !d.headerText.endsWith(" ") ? " " : ""}{{1}}`.slice(0, WA_TEMPLATE_LIMITS.headerTextMax))}>
                            {tf("addVariable")}
                          </button>
                        ) : undefined
                      }
                    />
                  </Field>
                  {headerVars > 0 ? (
                    <Field label={tf("header.example")} hint={tf("exampleHint")} error={err("components.header.example")}>
                      <Input value={d.headerExample} maxLength={WA_TEMPLATE_LIMITS.headerTextMax} onChange={(e) => set("headerExample", e.target.value)} placeholder="#1042" />
                    </Field>
                  ) : null}
                </div>
              ) : d.headerKind !== "NONE" ? (
                <div className="flex flex-col gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept={HEADER_ACCEPT[d.headerKind]}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void onPickFile(f);
                      e.target.value = "";
                    }}
                  />
                  <div className={cn("flex items-center gap-3 rounded-xl border border-dashed p-4", err("components.header.exampleMediaId") ? "border-danger" : "border-line")}>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-fg-secondary">
                      {uploading ? <Spinner /> : d.headerMedia ? <CheckCircle2 className="size-5 text-success" /> : <Upload className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{d.headerMedia ? d.headerMedia.fileName : tf("header.sampleTitle")}</p>
                      <p className="text-xs text-fg-tertiary">{tf(`header.sampleHint.${d.headerKind}`)}</p>
                    </div>
                    <Button size="sm" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                      {d.headerMedia ? tf("header.replace") : tf("header.upload")}
                    </Button>
                  </div>
                  {err("components.header.exampleMediaId") ? <p className="text-xs text-danger-text">{err("components.header.exampleMediaId")}</p> : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Body */}
          <Card>
            <CardHeader icon={<MessageSquarePlus />} title={tf("body.title")} description={tf("body.description")} actions={<Badge tone="danger">{tf("required")}</Badge>} />
            <CardContent className="flex flex-col gap-4">
              <div className="rounded-xl border border-line focus-within:border-brand focus-within:shadow-focus">
                <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
                  <IconButton size="sm" variant="ghost" label={tf("body.bold")} icon={<Bold />} onClick={() => insertAtCursor("*", true)} />
                  <IconButton size="sm" variant="ghost" label={tf("body.italic")} icon={<Italic />} onClick={() => insertAtCursor("_", true)} />
                  <IconButton size="sm" variant="ghost" label={tf("body.strike")} icon={<Strikethrough />} onClick={() => insertAtCursor("~", true)} />
                  <span className="mx-1 h-5 w-px bg-line" />
                  <Button size="xs" variant="brand-subtle" leftIcon={<Braces />} onClick={addVariable}>
                    {tf("addVariable")}
                  </Button>
                  <span className={cn("ms-auto text-11 tabular", d.body.length > WA_TEMPLATE_LIMITS.bodyMax * 0.9 ? "text-warning-text" : "text-fg-tertiary")}>
                    {fmt.number(d.body.length)} / {fmt.number(WA_TEMPLATE_LIMITS.bodyMax)}
                  </span>
                </div>
                <Textarea
                  ref={bodyRef}
                  value={d.body}
                  onChange={(e) => set("body", e.target.value)}
                  maxLength={WA_TEMPLATE_LIMITS.bodyMax}
                  rows={6}
                  placeholder={tf("body.placeholder")}
                  aria-label={tf("body.title")}
                  aria-invalid={Boolean(err("components.body.text"))}
                  className="border-0 shadow-none focus:shadow-none focus-visible:shadow-none"
                />
              </div>
              {err("components.body.text") ? <p className="-mt-2 text-xs text-danger-text">{err("components.body.text")}</p> : null}
              {bodyVars.count > 0 ? (
                <div className="flex flex-col gap-3 rounded-xl bg-muted/60 p-4">
                  <div>
                    <p className="text-sm font-semibold text-fg">{tf("body.examplesTitle")}</p>
                    <p className="text-xs text-fg-secondary">{tf("body.examplesHint")}</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {d.bodyExamples.map((ex, i) => (
                      <Field key={i} label={<span className="font-mono">{`{{${i + 1}}}`}</span>} error={submitted && !ex.trim() ? tv("example_required") : undefined}>
                        <Input
                          value={ex}
                          maxLength={200}
                          onChange={(e) => set("bodyExamples", d.bodyExamples.map((v, j) => (j === i ? e.target.value : v)))}
                          placeholder={tf("body.examplePlaceholder")}
                        />
                      </Field>
                    ))}
                  </div>
                  {err("components.body.examples") && !d.bodyExamples.some((x) => !x.trim()) ? <p className="text-xs text-danger-text">{err("components.body.examples")}</p> : null}
                </div>
              ) : (
                <p className="text-xs text-fg-tertiary">{tf("body.variablesHint")}</p>
              )}
            </CardContent>
          </Card>

          {/* Footer */}
          <Card>
            <CardHeader icon={<Type />} title={tf("footer.title")} description={tf("footer.description")} actions={<Badge tone="neutral">{tf("optional")}</Badge>} />
            <CardContent>
              <Field hint={tf("footer.hint", { max: fmt.number(WA_TEMPLATE_LIMITS.footerMax) })} error={err("components.footer.text")}>
                <Input value={d.footer} maxLength={WA_TEMPLATE_LIMITS.footerMax} onChange={(e) => set("footer", e.target.value)} placeholder={tf("footer.placeholder")} aria-label={tf("footer.title")} />
              </Field>
            </CardContent>
          </Card>

          {/* Buttons */}
          <Card>
            <CardHeader
              icon={<MousePointerClick />}
              title={tf("buttons.title")}
              description={tf("buttons.description")}
              actions={
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="secondary" leftIcon={<Plus />} disabled={buttonsFull}>
                      {tf("buttons.add")}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-56">
                    <DropdownMenuItem icon={<Reply />} disabled={buttonLimits.QUICK_REPLY} onSelect={() => addButton("QUICK_REPLY")}>
                      {tf("buttons.types.QUICK_REPLY")}
                    </DropdownMenuItem>
                    <DropdownMenuItem icon={<ExternalLink />} disabled={buttonLimits.URL} onSelect={() => addButton("URL")}>
                      {tf("buttons.types.URL")}
                    </DropdownMenuItem>
                    <DropdownMenuItem icon={<Phone />} disabled={buttonLimits.PHONE_NUMBER} onSelect={() => addButton("PHONE_NUMBER")}>
                      {tf("buttons.types.PHONE_NUMBER")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              }
            />
            <CardContent className="flex flex-col gap-3">
              {d.buttons.length === 0 ? (
                <p className="text-13 text-fg-tertiary">{tf("buttons.empty")}</p>
              ) : (
                d.buttons.map((b, i) => (
                  <div key={b.key} className="flex flex-col gap-3 rounded-xl border border-line p-3.5">
                    <div className="flex items-center gap-2">
                      <Badge size="sm" tone={b.type === "QUICK_REPLY" ? "neutral" : "brand"} icon={b.type === "QUICK_REPLY" ? <Reply className="size-3" /> : b.type === "URL" ? <ExternalLink className="size-3" /> : <Phone className="size-3" />}>
                        {tf(`buttons.types.${b.type}`)}
                      </Badge>
                      <IconButton size="sm" variant="ghost" className="ms-auto" label={tf("buttons.remove")} icon={<Trash2 />} onClick={() => set("buttons", d.buttons.filter((x) => x.key !== b.key))} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={tf("buttons.text")} error={err(`components.buttons.${i}.text`)}>
                        <Input value={b.text} maxLength={WA_TEMPLATE_LIMITS.buttonTextMax} onChange={(e) => updateButton(b.key, { text: e.target.value })} placeholder={tf(`buttons.placeholders.${b.type}`)} />
                      </Field>
                      {b.type === "URL" ? (
                        <Field label={tf("buttons.url")} error={err(`components.buttons.${i}.url`)}>
                          <Input value={b.url} maxLength={WA_TEMPLATE_LIMITS.urlMax} onChange={(e) => updateButton(b.key, { url: e.target.value })} className="font-mono" inputMode="url" />
                        </Field>
                      ) : b.type === "PHONE_NUMBER" ? (
                        <Field label={tf("buttons.phone")} hint={tf("buttons.phoneHint")} error={err(`components.buttons.${i}.phoneNumber`)}>
                          <Input value={b.phoneNumber} maxLength={WA_TEMPLATE_LIMITS.phoneMax} onChange={(e) => updateButton(b.key, { phoneNumber: e.target.value })} className="font-mono" inputMode="tel" />
                        </Field>
                      ) : null}
                    </div>
                    {b.type === "URL" ? (
                      <div className="flex flex-col gap-3">
                        <label className="flex items-center gap-2 text-13 text-fg-secondary">
                          <Checkbox checked={b.dynamic} onCheckedChange={(v) => updateButton(b.key, { dynamic: v === true })} />
                          {tf("buttons.dynamic")}
                        </label>
                        {b.dynamic ? (
                          <Field label={tf("buttons.dynamicExample")} hint={<span className="font-mono">{`${b.url.replace(/\{\{\s*1\s*\}\}$/, "")}${b.example || "1042"}`}</span>} error={err(`components.buttons.${i}.example`)}>
                            <Input value={b.example} onChange={(e) => updateButton(b.key, { example: e.target.value })} placeholder="1042" className="font-mono" />
                          </Field>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
              {err("components.buttons") ? <p className="text-xs text-danger-text">{err("components.buttons")}</p> : null}
              <p className="text-xs text-fg-tertiary">
                {tf("buttons.limits", {
                  total: fmt.number(WA_TEMPLATE_LIMITS.buttonsMax),
                  url: fmt.number(WA_TEMPLATE_LIMITS.urlButtonsMax),
                  phone: fmt.number(WA_TEMPLATE_LIMITS.phoneButtonsMax),
                })}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Preview + submit */}
        <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:h-fit">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-fg">{tf("preview")}</p>
            <Badge tone="outline" size="sm">
              {t(`category.${d.category}`)} · {d.language}
            </Badge>
          </div>
          <TemplatePreview
            components={preview}
            values={{ header: d.headerExample ? [d.headerExample] : [], body: d.bodyExamples }}
            headerMediaUrl={d.headerMedia?.previewUrl ?? null}
            businessName={channel?.name}
          />
          <Card>
            <CardContent className="flex flex-col gap-3 pt-5">
              <label className="flex items-start gap-2.5 text-13 text-fg-secondary">
                <Checkbox className="mt-0.5" checked={d.allowCategoryChange} onCheckedChange={(v) => set("allowCategoryChange", v === true)} />
                <span>
                  <span className="font-medium text-fg">{tf("allowCategoryChange")}</span>
                  <br />
                  {tf("allowCategoryChangeHint")}
                </span>
              </label>
              {submitted && !parsed.success ? <Alert tone="danger">{tf("fixErrors")}</Alert> : null}
              <Button block leftIcon={<Send />} loading={create.isPending} disabled={uploading || !d.channelConnectionId} onClick={() => void submit()}>
                {tf("submit")}
              </Button>
              <p className="text-xs text-fg-tertiary">{tf("reviewNote")}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Errors shown while typing (before the first submit): structural mistakes only, not "unfinished" states. */
const LIVE_CODES = new Set(["variables_not_sequential", "variables_malformed", "variables_must_be_numbers", "header_one_variable", "footer_no_variables"]);
