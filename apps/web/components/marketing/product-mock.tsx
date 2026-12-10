import { BadgeCheck, Check, Sparkles } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { ChannelIcon } from "@/components/ui/channel-icon";

/** Static, illustrative product screenshot built from real UI primitives (no images to load). */
export async function ProductMock() {
  const t = await getTranslations("landing.mock");
  const list = [
    { name: t("list1"), preview: t("list1Preview"), channel: "whatsapp" as const, unread: true },
    { name: t("list2"), preview: t("list2Preview"), channel: "instagram" as const, unread: false },
    { name: t("list3"), preview: t("list3Preview"), channel: "messenger" as const, unread: false },
  ];
  return (
    <div className="relative">
      <div aria-hidden className="absolute -inset-x-10 -inset-y-8 -z-10 rounded-[40px] bg-[radial-gradient(ellipse_at_top,rgb(99_102_241/0.22),transparent_65%)]" />
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-lg ring-1 ring-black/[0.03]">
        <div className="flex items-center gap-1.5 border-b border-line bg-subtle px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-red-400/80" />
          <span className="size-2.5 rounded-full bg-amber-400/80" />
          <span className="size-2.5 rounded-full bg-emerald-400/80" />
          <span className="ms-3 text-xs font-medium text-fg-tertiary">{t("inbox")}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr]">
          <ul className="hidden flex-col border-e border-line bg-subtle/60 p-2 sm:flex">
            <li className="flex items-center gap-2.5 rounded-lg bg-brand-subtle p-2">
              <Avatar name={t("customer")} channel="messenger" size="sm" />
              <div className="min-w-0">
                <p className="truncate text-13 font-semibold">{t("customer")}</p>
                <p className="truncate text-xs text-fg-tertiary">{t("q2")}</p>
              </div>
            </li>
            {list.map((c) => (
              <li key={c.name} className="flex items-center gap-2.5 rounded-lg p-2">
                <Avatar name={c.name} channel={c.channel} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className={c.unread ? "truncate text-13 font-semibold" : "truncate text-13 font-medium"}>{c.name}</p>
                  <p className="truncate text-xs text-fg-tertiary">{c.preview}</p>
                </div>
                {c.unread ? <span className="size-2 rounded-full bg-brand" /> : null}
              </li>
            ))}
          </ul>
          <div className="flex flex-col">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <Avatar name={t("customer")} channel="messenger" size="sm" />
              <span className="text-sm font-semibold">{t("customer")}</span>
              <ChannelIcon channel="messenger" size={14} />
              <span className="ms-auto inline-flex items-center gap-1 rounded-full bg-ai-subtle px-2 py-0.5 text-11 font-medium text-ai-text">
                <Sparkles className="size-3" />
                {t("aiHandling")}
              </span>
            </div>
            <div className="flex flex-col gap-3 p-4 text-13">
              <div className="max-w-[80%] self-start rounded-2xl rounded-ss-sm bg-muted px-3.5 py-2">{t("q1")}</div>
              <div className="flex max-w-[85%] flex-col items-end gap-1 self-end">
                <div className="rounded-2xl rounded-se-sm bg-ai px-3.5 py-2 text-white">{t("a1")}</div>
                <span className="inline-flex items-center gap-1 text-11 text-success-text">
                  <BadgeCheck className="size-3.5" />
                  {t("verified")}
                </span>
              </div>
              <div className="max-w-[80%] self-start rounded-2xl rounded-ss-sm bg-muted px-3.5 py-2">{t("q2")}</div>
              <div className="w-64 max-w-full self-end rounded-xl border border-line bg-surface p-3 shadow-sm">
                <p className="text-11 font-semibold tracking-wide text-fg-tertiary uppercase">{t("orderTitle")}</p>
                <p className="mt-1 font-medium">{t("orderItem")}</p>
                <p className="text-xs text-fg-secondary">{t("orderTotal")}</p>
                <span className="mt-2.5 inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-md bg-brand text-xs font-medium text-white">
                  <Check className="size-3.5" />
                  {t("confirm")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
