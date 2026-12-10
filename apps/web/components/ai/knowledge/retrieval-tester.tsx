"use client";

import type { KnowledgeSearchResponse } from "@ecom/contracts";
import { FileText, MessageCircleQuestion, SearchCheck, SearchX, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation } from "@/lib/query";

const EXAMPLES = ["delivery", "return", "payment"] as const;

/** "What would the AI find?" — runs the same hybrid retrieval the AI uses and shows matches with scores. */
export function RetrievalTester() {
  const t = useTranslations("knowledge.search");
  const fmt = useFormat();
  const [query, setQuery] = React.useState("");
  const [asked, setAsked] = React.useState<string | null>(null);
  const search = useApiMutation("searchKnowledge");

  function run(q: string) {
    const v = q.trim();
    if (!v) return;
    setAsked(v);
    search.mutate({ body: { query: v, limit: 8 } });
  }

  const results: KnowledgeSearchResponse["results"] = search.data?.results ?? [];

  return (
    <Card>
      <CardHeader icon={<SearchCheck />} title={t("title")} description={t("description")} />
      <CardContent className="flex flex-col gap-5">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            run(query);
          }}
        >
          <Input
            value={query}
            maxLength={500}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("placeholder")}
            containerClassName="flex-1"
            aria-label={t("title")}
          />
          <Button type="submit" variant="ai" loading={search.isPending} leftIcon={<Sparkles />} disabled={!query.trim()}>
            {t("run")}
          </Button>
        </form>
        {!asked ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-fg-tertiary">{t("try")}</span>
            {EXAMPLES.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const q = t(`examples.${k}`);
                  setQuery(q);
                  run(q);
                }}
                className="rounded-full border border-line px-3 py-1 text-13 text-fg-secondary transition-colors hover:border-ai/40 hover:bg-ai-subtle hover:text-ai-text focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t(`examples.${k}`)}
              </button>
            ))}
          </div>
        ) : null}

        {search.isPending ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} shape="block" className="h-20 rounded-xl" />
            ))}
          </div>
        ) : search.error ? (
          <ErrorState size="sm" error={search.error} onRetry={() => asked && run(asked)} />
        ) : asked && results.length === 0 ? (
          <EmptyState size="sm" tone="neutral" icon={<SearchX />} title={t("noMatchTitle")} description={t("noMatchDescription")} />
        ) : results.length > 0 ? (
          <ol className="flex flex-col gap-3">
            {results.map((r, i) => {
              const pct = Math.round(r.score * 100);
              return (
                <li key={`${r.kind}-${r.id}`} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-11 font-semibold tabular">{fmt.number(i + 1)}</span>
                      <Badge size="sm" tone={r.kind === "knowledge_item" ? "ai" : "info"} icon={r.kind === "knowledge_item" ? <MessageCircleQuestion /> : <FileText />}>
                        {t(`kind.${r.kind}`)}
                      </Badge>
                      <span className="truncate text-sm font-medium">{r.sourceTitle}</span>
                    </div>
                    <div className="w-36">
                      <Progress size="sm" tone={pct >= 60 ? "success" : pct >= 35 ? "warning" : "danger"} value={pct} valueLabel={fmt.percent(pct)} label={t("match")} />
                    </div>
                  </div>
                  <p className="line-clamp-4 whitespace-pre-line text-13 leading-relaxed text-fg-secondary">{r.content}</p>
                </li>
              );
            })}
          </ol>
        ) : null}
      </CardContent>
    </Card>
  );
}
