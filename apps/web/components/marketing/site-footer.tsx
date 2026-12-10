import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/shell/logo";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { publicEnv } from "@/lib/env";

export async function SiteFooter() {
  const t = await getTranslations("common");
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
        <div className="flex max-w-sm flex-col gap-3">
          <Logo />
          <p className="text-sm text-fg-secondary">{t("app.tagline")}</p>
          <div className="flex items-center gap-3">
            {(["messenger", "facebook", "instagram", "whatsapp"] as const).map((c) => (
              <ChannelIcon key={c} channel={c} size={18} title={t(`channels.${c}`)} />
            ))}
          </div>
        </div>
        <nav className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <Link href="/privacy" className="text-fg-secondary hover:text-fg">
            {t("footer.privacy")}
          </Link>
          <Link href="/terms" className="text-fg-secondary hover:text-fg">
            {t("footer.terms")}
          </Link>
          <Link href="/data-deletion" className="text-fg-secondary hover:text-fg">
            {t("footer.dataDeletion")}
          </Link>
          <a href={`mailto:${publicEnv.supportEmail}`} className="text-fg-secondary hover:text-fg">
            {publicEnv.supportEmail}
          </a>
        </nav>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-fg-tertiary sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
          <span>{t("footer.madeIn")} 🇧🇩</span>
        </div>
      </div>
    </footer>
  );
}
