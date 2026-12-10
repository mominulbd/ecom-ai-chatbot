"use client";

import type { CsvImportResult } from "@ecom/contracts";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, FileText, RotateCcw, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileDrop } from "@/components/ui/file-drop";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useFormat } from "@/hooks/use-format";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useApiMutation, useInvalidate } from "@/lib/query";
import { cn } from "@/lib/utils";
import { downloadCsvTemplate } from "./csv-template";

const MAX_BYTES = 5 * 1024 * 1024;
type Step = "pick" | "review" | "done";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "success" | "warning" | "brand" | "neutral" }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-lg border px-3 py-2.5",
        tone === "success" && "border-success/20 bg-success-subtle",
        tone === "warning" && "border-warning/25 bg-warning-subtle",
        tone === "brand" && "border-brand/15 bg-brand-subtle",
        (!tone || tone === "neutral") && "border-line bg-subtle",
      )}
    >
      <span className="text-11 font-medium text-fg-secondary">{label}</span>
      <span className="tabular text-lg font-semibold text-fg">{value}</span>
    </div>
  );
}

export function CsvImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("catalog.import");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const [step, setStep] = React.useState<Step>("pick");
  const [file, setFile] = React.useState<File | null>(null);
  const [report, setReport] = React.useState<CsvImportResult | null>(null);
  const mutation = useApiMutation("importProductsCsv");

  const reset = () => {
    setStep("pick");
    setFile(null);
    setReport(null);
    mutation.reset();
  };

  const run = async (dryRun: boolean) => {
    if (!file) return;
    const body = new FormData();
    body.append("file", file, file.name);
    try {
      const res = await mutation.mutateAsync({ query: { dryRun: dryRun ? "true" : "false" }, body });
      setReport(res);
      if (dryRun) setStep("review");
      else {
        setStep("done");
        await invalidate("listProducts", "listCategories", "getProduct");
        toast.success(t("successToast"));
      }
    } catch {
      /* rendered below */
    }
  };

  const willImport = report ? report.totalRows - report.skipped : 0;
  const codeLabel = (code: string, fallback: string) => (t.has(`codes.${code}`) ? t(`codes.${code}`) : fallback);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setTimeout(reset, 200);
      }}
    >
      <DialogContent size="lg">
        <DialogHeader icon={<FileSpreadsheet />}>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {step === "pick" ? (
            <>
              <div className="flex items-start gap-3 rounded-lg border border-line bg-subtle p-3">
                <FileText className="mt-0.5 size-4 shrink-0 text-fg-tertiary" />
                <div className="flex flex-1 flex-col gap-1 text-13 text-fg-secondary">
                  <p>{t("howTo")}</p>
                  <p className="font-mono text-11 text-fg-tertiary">name, sku, price, stock, option1_name, option1_value…</p>
                </div>
                <Button variant="secondary" size="xs" onClick={() => void downloadCsvTemplate()}>
                  {t("template")}
                </Button>
              </div>
              <FileDrop
                accept=".csv,text/csv"
                maxSize={MAX_BYTES}
                onFiles={(files) => setFile(files[0] ?? null)}
                onReject={(m) => toast.error(m)}
                title={file ? file.name : t("dropTitle")}
                hint={file ? t("fileSize", { size: fmt.number(Math.max(1, Math.round(file.size / 1024))) }) : t("dropHint")}
              />
            </>
          ) : null}

          {step !== "pick" && report ? (
            <>
              {step === "done" ? (
                <Alert tone="success" icon={<CheckCircle2 />} title={t("doneTitle")}>
                  {t("doneDescription", { count: fmt.number(willImport) })}
                </Alert>
              ) : report.errors.length ? (
                <Alert tone="warning" icon={<AlertTriangle />} title={t("reviewWarningTitle", { count: fmt.number(report.skipped) })}>
                  {t("reviewWarningDescription")}
                </Alert>
              ) : (
                <Alert tone="success" title={t("reviewOkTitle")}>
                  {t("reviewOkDescription", { count: fmt.number(report.totalRows) })}
                </Alert>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat label={t("statRows")} value={fmt.number(report.totalRows)} />
                <Stat label={t("statProductsCreated")} value={fmt.number(report.productsCreated)} tone="brand" />
                <Stat label={t("statProductsUpdated")} value={fmt.number(report.productsUpdated)} tone="brand" />
                <Stat label={t("statVariantsCreated")} value={fmt.number(report.variantsCreated)} tone="success" />
                <Stat label={t("statVariantsUpdated")} value={fmt.number(report.variantsUpdated)} tone="success" />
                <Stat label={t("statSkipped")} value={fmt.number(report.skipped)} tone={report.skipped ? "warning" : "neutral"} />
              </div>
              {report.errors.length ? (
                <div className="flex flex-col gap-2">
                  <h4 className="text-13 font-semibold text-fg">{t("errorsTitle", { count: fmt.number(report.errors.length) })}</h4>
                  <ScrollArea className="rounded-lg border border-line" viewportClassName="max-h-64">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-20">{t("colRow")}</TableHead>
                          <TableHead className="w-36">{t("colColumn")}</TableHead>
                          <TableHead>{t("colProblem")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {report.errors.map((e, i) => (
                          <TableRow key={`${e.row}-${e.column}-${i}`}>
                            <TableCell className="tabular font-mono text-13">{e.row > 0 ? e.row : "—"}</TableCell>
                            <TableCell className="font-mono text-xs text-fg-secondary">{e.column ?? "—"}</TableCell>
                            <TableCell className="text-13">{codeLabel(e.code, e.message)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              ) : null}
            </>
          ) : null}

          {mutation.isError ? <Alert tone="danger">{errorMessage(mutation.error)}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          {step === "pick" ? (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {t("cancel")}
              </Button>
              <Button disabled={!file} loading={mutation.isPending} leftIcon={<FileSpreadsheet />} onClick={() => void run(true)}>
                {t("check")}
              </Button>
            </>
          ) : step === "review" ? (
            <>
              <Button variant="ghost" leftIcon={<RotateCcw />} onClick={reset}>
                {t("another")}
              </Button>
              <Button disabled={willImport <= 0} loading={mutation.isPending} leftIcon={<Upload />} onClick={() => void run(false)}>
                {t("importRows", { count: fmt.number(willImport) })}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={reset}>
                {t("another")}
              </Button>
              <Button onClick={() => onOpenChange(false)}>{t("close")}</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
