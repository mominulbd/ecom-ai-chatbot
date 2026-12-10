import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

/** Plain GET form (works without JavaScript) that opens /data-deletion/status?code=… */
export async function StatusLookupForm({ defaultCode, className, compact }: { defaultCode?: string; className?: string; compact?: boolean }) {
  const t = await getTranslations("legal.dataDeletion.statusCard");
  return (
    <form action="/data-deletion/status" method="get" className={cn("flex flex-col gap-3", className)}>
      {compact ? null : (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-fg">{t("title")}</p>
          <p className="text-13 text-fg-secondary">{t("description")}</p>
        </div>
      )}
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="deletion-code">
          {t("placeholder")}
        </label>
        <input
          id="deletion-code"
          name="code"
          required
          minLength={4}
          maxLength={64}
          defaultValue={defaultCode}
          placeholder={t("placeholder")}
          autoComplete="off"
          spellCheck={false}
          className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 font-mono text-sm text-fg shadow-xs placeholder:font-sans placeholder:text-fg-tertiary focus-visible:border-brand focus-visible:shadow-focus focus-visible:outline-none"
        />
        <button type="submit" className={buttonVariants({ size: "md" })}>
          <Search className="size-4" />
          <span className="hidden sm:inline">{t("submit")}</span>
        </button>
      </div>
    </form>
  );
}
