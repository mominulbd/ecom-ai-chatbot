"use client";

import type { KnowledgeItem } from "@ecom/contracts";
import { Lightbulb, MessageCircleQuestion } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import type { ApiError } from "@/lib/api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import { TagInput } from "../shared/tag-input";

export interface QaDraft {
  question: string;
  answer: string;
  tags: string[];
  isActive: boolean;
}

export interface QaEditorSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Item being edited; null = create. */
  item: KnowledgeItem | null;
  /** Prefill for create (starter templates). */
  initial?: Partial<QaDraft>;
}

const EMPTY: QaDraft = { question: "", answer: "", tags: [], isActive: true };

function fieldError(error: ApiError | null, path: string): string | undefined {
  return error?.fields?.[path]?.[0];
}

export function QaEditorSheet({ open, onOpenChange, item, initial }: QaEditorSheetProps) {
  const t = useTranslations("knowledge.editor");
  const tc = useTranslations("common.actions");
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const [draft, setDraft] = React.useState<QaDraft>(EMPTY);
  const [touched, setTouched] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTouched(false);
    setDraft(item ? { question: item.question, answer: item.answer, tags: item.tags, isActive: item.isActive } : { ...EMPTY, ...initial });
  }, [open, item, initial]);

  const onDone = (msg: string) => {
    void invalidate("listKnowledgeItems");
    toast.success(msg);
    onOpenChange(false);
  };
  const create = useApiMutation("createKnowledgeItem", {
    onSuccess: () => onDone(t("created")),
    onError: (e) => toastError(t("saveFailed"), e),
  });
  const update = useApiMutation("updateKnowledgeItem", {
    onSuccess: () => onDone(t("updated")),
    onError: (e) => toastError(t("saveFailed"), e),
  });
  const pending = create.isPending || update.isPending;
  const serverError = (create.error ?? update.error) as ApiError | null;

  const q = draft.question.trim();
  const a = draft.answer.trim();
  const qError = touched && q.length < 2 ? t("questionRequired") : fieldError(serverError, "question");
  const aError = touched && a.length < 1 ? t("answerRequired") : fieldError(serverError, "answer");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (q.length < 2 || a.length < 1) return;
    const body = { question: q, answer: a, tags: draft.tags, isActive: draft.isActive };
    if (item) update.mutate({ params: { itemId: item.id }, body });
    else create.mutate({ body });
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <SheetContent width="lg" closeLabel={tc("close")}>
        <form onSubmit={submit} className="flex h-full min-h-0 flex-col">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <MessageCircleQuestion className="size-5 text-ai" />
              {item ? t("editTitle") : t("createTitle")}
            </SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </SheetHeader>
          <SheetBody className="flex flex-col gap-5">
            <Field label={t("question")} required error={qError} hint={t("questionHint")}>
              <Textarea
                autoFocus
                autoResize
                rows={2}
                maxRows={5}
                maxLength={500}
                value={draft.question}
                placeholder={t("questionPlaceholder")}
                onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))}
              />
            </Field>
            <Field label={t("answer")} required error={aError} hint={t("answerHint")}>
              <Textarea
                rows={8}
                maxLength={4000}
                showCount
                value={draft.answer}
                placeholder={t("answerPlaceholder")}
                onChange={(e) => setDraft((d) => ({ ...d, answer: e.target.value }))}
              />
            </Field>
            <Field label={t("tags")} hint={t("tagsHint")}>
              {(props) => (
                <TagInput {...props} value={draft.tags} onChange={(tags) => setDraft((d) => ({ ...d, tags }))} max={10} maxLength={40} placeholder={t("tagsPlaceholder")} />
              )}
            </Field>
            <div className="rounded-xl border border-line px-4 py-3">
              <Switch
                tone="ai"
                label={t("active")}
                description={t("activeHint")}
                checked={draft.isActive}
                onCheckedChange={(v) => setDraft((d) => ({ ...d, isActive: v }))}
              />
            </div>
            <div className="flex gap-3 rounded-xl border border-ai/15 bg-ai-subtle/50 p-4">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-ai" />
              <div className="flex flex-col gap-1.5 text-13 text-fg-secondary">
                <p className="font-medium text-fg">{t("tipsTitle")}</p>
                <ul className="flex list-disc flex-col gap-1 ps-4">
                  <li>{t("tip1")}</li>
                  <li>{t("tip2")}</li>
                  <li>{t("tip3")}</li>
                </ul>
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
              {tc("cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={pending}>
              {item ? tc("save") : t("add")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
