"use client";

import type { KnowledgeDocument, KnowledgeItemPage } from "@ecom/contracts";
import { FileText, Layers, MessageCircleQuestion, SearchCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { StatTile } from "@/components/ui/stat-tile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFormat } from "@/hooks/use-format";
import { DocumentsPanel } from "./documents-panel";
import { QaPanel } from "./qa-panel";
import { RetrievalTester } from "./retrieval-tester";

const TABS = ["qa", "documents", "search"] as const;
type Tab = (typeof TABS)[number];

export function KnowledgeView() {
  const t = useTranslations("knowledge");
  const fmt = useFormat();
  const router = useRouter();
  const params = useSearchParams();
  const fromUrl = params.get("tab");
  const tab: Tab = TABS.includes(fromUrl as Tab) ? (fromUrl as Tab) : "qa";

  const [qaPage, setQaPage] = React.useState<KnowledgeItemPage | undefined>(undefined);
  const [docs, setDocs] = React.useState<KnowledgeDocument[] | undefined>(undefined);
  const onQa = React.useCallback((p: KnowledgeItemPage | undefined) => setQaPage(p), []);
  const onDocs = React.useCallback((d: KnowledgeDocument[] | undefined) => setDocs(d), []);

  const qaCount = qaPage ? (qaPage.nextCursor ? `${fmt.number(qaPage.items.length)}+` : fmt.number(qaPage.items.length)) : undefined;
  const readyDocs = docs?.filter((d) => d.status === "ready").length;
  const chunks = docs?.reduce((sum, d) => sum + (d.status === "ready" ? d.chunkCount : 0), 0);
  const processing = docs?.filter((d) => d.status === "uploaded" || d.status === "processing").length ?? 0;

  function setTab(next: string) {
    const sp = new URLSearchParams(params.toString());
    if (next === "qa") sp.delete("tab");
    else sp.set("tab", next);
    const qs = sp.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={t("stats.qa")}
          value={qaCount ?? "—"}
          loading={qaPage === undefined}
          icon={<MessageCircleQuestion />}
          accent="ai"
          footer={t("stats.qaHint")}
        />
        <StatTile
          label={t("stats.documents")}
          value={readyDocs !== undefined ? fmt.number(readyDocs) : "—"}
          loading={docs === undefined}
          icon={<FileText />}
          accent="brand"
          footer={processing > 0 ? t("stats.processing", { n: fmt.number(processing) }) : t("stats.documentsHint")}
        />
        <StatTile
          label={t("stats.chunks")}
          value={chunks !== undefined ? fmt.number(chunks) : "—"}
          loading={docs === undefined}
          icon={<Layers />}
          accent="info"
          footer={t("stats.chunksHint")}
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="qa" icon={<MessageCircleQuestion />}>
            {t("tabs.qa")}
          </TabsTrigger>
          <TabsTrigger value="documents" icon={<FileText />} count={processing > 0 ? fmt.number(processing) : undefined}>
            {t("tabs.documents")}
          </TabsTrigger>
          <TabsTrigger value="search" icon={<SearchCheck />}>
            {t("tabs.search")}
          </TabsTrigger>
        </TabsList>
        {/* Panels stay mounted so the stats above stay live and uploads keep running when switching tabs. */}
        <TabsContent value="qa" forceMount hidden={tab !== "qa"}>
          <QaPanel onCountChange={onQa} />
        </TabsContent>
        <TabsContent value="documents" forceMount hidden={tab !== "documents"}>
          <DocumentsPanel onDocs={onDocs} />
        </TabsContent>
        <TabsContent value="search">
          <RetrievalTester />
        </TabsContent>
      </Tabs>
    </div>
  );
}
