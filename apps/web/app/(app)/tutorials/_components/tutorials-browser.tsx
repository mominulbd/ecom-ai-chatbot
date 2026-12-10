"use client";

import { TutorialCategory, type Tutorial } from "@ecom/contracts";
import { ArrowRight, Clock, ExternalLink, LifeBuoy, PlayCircle, SearchX, Sparkles, Video, Wifi } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { publicEnv } from "@/lib/env";
import { useApiQuery } from "@/lib/query";
import { cn } from "@/lib/utils";

type Category = TutorialCategory;
const CATEGORIES = TutorialCategory.options;

/** placementKey prefix -> screen where the viewer can "do this now". */
const PLACEMENT_ROUTES: [prefix: string, href: string][] = [
  ["channels.", "/channels"],
  ["catalog.", "/products"],
  ["orders.", "/orders"],
  ["delivery.", "/settings"],
  ["ai.persona", "/ai/persona"],
  ["ai.knowledge", "/ai/knowledge"],
  ["ai.test", "/ai/test-lab"],
  ["ai.", "/ai/persona"],
  ["comments.", "/comments"],
  ["inbox.", "/inbox"],
  ["team.", "/team"],
];

function deepLink(t: Tutorial): string | null {
  if (!t.placementKey) return null;
  return PLACEMENT_ROUTES.find(([p]) => t.placementKey?.startsWith(p))?.[1] ?? null;
}

/** YouTube id from an embed/watch URL (for thumbnails and the external link). */
function youtubeId(url: string): string | null {
  const m = /(?:embed\/|watch\?v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/.exec(url);
  return m?.[1] ?? null;
}

function thumbnailOf(t: Tutorial): string | null {
  if (t.thumbnailUrl) return t.thumbnailUrl;
  if (t.videoProvider === "youtube") {
    const id = youtubeId(t.videoUrl);
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  }
  return null;
}

function embedSrc(t: Tutorial, locale: string): string {
  if (t.videoProvider !== "youtube") return t.videoUrl;
  const u = new URL(t.videoUrl);
  u.searchParams.set("autoplay", "1");
  u.searchParams.set("rel", "0");
  u.searchParams.set("modestbranding", "1");
  u.searchParams.set("playsinline", "1");
  u.searchParams.set("cc_load_policy", "1");
  u.searchParams.set("hl", locale);
  return u.toString();
}

/** Help & Tutorials: category chips, search, recommended row (unfinished setup steps), video grid and player. */
export function TutorialsBrowser() {
  const t = useTranslations("tutorials");
  const fmt = useFormat();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = useApiQuery("listTutorials", undefined, { staleTime: 10 * 60_000 });
  const setup = useApiQuery("homeSetup", undefined, { staleTime: 60_000 });
  const [category, setCategory] = React.useState<Category | "all">("all");
  const [search, setSearch] = React.useState("");

  const items = React.useMemo(() => q.data?.items ?? [], [q.data]);
  const openSlug = params.get("v");
  const playing = openSlug ? (items.find((i) => i.slug === openSlug) ?? null) : null;

  const open = (slug: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (slug) sp.set("v", slug);
    else sp.delete("v");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const title = (v: Tutorial) => (fmt.locale === "bn" ? v.title.bn || v.title.en : v.title.en || v.title.bn);
  const description = (v: Tutorial) => (fmt.locale === "bn" ? v.description.bn || v.description.en : v.description.en || v.description.bn);

  const counts = React.useMemo(() => {
    const m = new Map<Category, number>();
    for (const i of items) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [items]);

  const needle = search.trim().toLowerCase();
  const filtered = items.filter(
    (v) =>
      (category === "all" || v.category === category) &&
      (!needle ||
        [v.title.bn, v.title.en, v.description.bn, v.description.en].some((s) => s.toLowerCase().includes(needle))),
  );

  const recommendedSlugs = new Set((setup.data?.steps ?? []).filter((s) => !s.done && s.tutorialSlug).map((s) => s.tutorialSlug as string));
  const recommended = items.filter((v) => recommendedSlugs.has(v.slug)).slice(0, 3);
  const totalMinutes = Math.round(items.reduce((s, v) => s + v.durationSec, 0) / 60);

  return (
    <div className="flex flex-col gap-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface px-6 py-8 shadow-xs sm:px-8">
        <div aria-hidden className="pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-brand/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 end-40 size-64 rounded-full bg-brand/5 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex max-w-2xl flex-col gap-3">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-brand-subtle px-3 py-1 text-xs font-medium text-brand-text">
              <Video className="size-3.5" />
              {t("hero.eyebrow")}
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{t("hero.title")}</h1>
            <p className="text-sm leading-relaxed text-fg-secondary">{t("hero.description")}</p>
          </div>
          {q.data && items.length > 0 ? (
            <div className="flex gap-6">
              <HeroStat value={fmt.number(items.length, 0)} label={t("stats.videos")} />
              <HeroStat value={fmt.number(Math.max(1, totalMinutes), 0)} label={t("stats.minutes")} />
            </div>
          ) : null}
        </div>
      </section>

      {q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        </Card>
      ) : q.isPending ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Card key={i} className="overflow-hidden p-0">
              <Skeleton shape="block" className="aspect-video w-full rounded-none" />
              <div className="flex flex-col gap-2 p-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            size="lg"
            icon={<Video />}
            title={t("empty.title")}
            description={t("empty.description")}
            actions={
              <a href={`mailto:${publicEnv.supportEmail}`} className={buttonVariants({ variant: "secondary" })}>
                <LifeBuoy className="size-4" />
                {t("player.contactSupport")}
              </a>
            }
          />
        </Card>
      ) : (
        <>
          {recommended.length > 0 && category === "all" && !needle ? (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-brand" />
                <h2 className="text-base font-semibold">{t("recommended.title")}</h2>
                <span className="text-13 text-fg-tertiary">· {t("recommended.description")}</span>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {recommended.map((v) => (
                  <VideoCard key={v.id} v={v} title={title(v)} description={description(v)} onPlay={() => open(v.slug)} highlight />
                ))}
              </div>
            </section>
          ) : null}

          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t("all")}>
                <CategoryChip active={category === "all"} onClick={() => setCategory("all")} label={t("all")} count={fmt.number(items.length, 0)} />
                {CATEGORIES.filter((c) => counts.has(c)).map((c) => (
                  <CategoryChip key={c} active={category === c} onClick={() => setCategory(c)} label={t(`categories.${c}`)} count={fmt.number(counts.get(c) ?? 0, 0)} />
                ))}
              </div>
              <SearchInput size="sm" containerClassName="w-full lg:w-72" placeholder={t("searchPlaceholder")} value={search} onValueChange={setSearch} />
            </div>

            {filtered.length === 0 ? (
              <Card>
                <EmptyState
                  size="sm"
                  tone="neutral"
                  icon={<SearchX />}
                  title={t("noResults.title")}
                  description={t("noResults.description")}
                  actions={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setCategory("all");
                      }}
                    >
                      {t("noResults.clear")}
                    </Button>
                  }
                />
              </Card>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((v) => (
                  <VideoCard key={v.id} v={v} title={title(v)} description={description(v)} onPlay={() => open(v.slug)} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <PlayerDialog
        tutorial={playing}
        related={playing ? items.filter((i) => i.category === playing.category && i.id !== playing.id).slice(0, 3) : []}
        title={title}
        description={description}
        onClose={() => open(null)}
        onPlay={(slug) => open(slug)}
      />
    </div>
  );
}

function HeroStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-2xl font-semibold tabular text-fg">{value}</span>
      <span className="text-xs text-fg-tertiary">{label}</span>
    </div>
  );
}

function CategoryChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-13 font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none",
        active ? "border-transparent bg-brand text-fg-on-brand shadow-xs" : "border-line bg-surface text-fg-secondary hover:bg-hover hover:text-fg",
      )}
    >
      {label}
      <span className={cn("tabular text-xs", active ? "text-white/80" : "text-fg-tertiary")}>{count}</span>
    </button>
  );
}

function Thumbnail({ v, className }: { v: Tutorial; className?: string }) {
  const src = thumbnailOf(v);
  const [failed, setFailed] = React.useState(false);
  return (
    <div className={cn("relative aspect-video w-full overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900", className)}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          onLoad={(e) => {
            // YouTube returns a 120px grey placeholder for unknown ids instead of a 404.
            if ((e.currentTarget as HTMLImageElement).naturalWidth <= 120) setFailed(true);
          }}
          className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div aria-hidden className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_20%,white_1px,transparent_1px)] [background-size:18px_18px]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
    </div>
  );
}

function VideoCard({ v, title, description, onPlay, highlight }: { v: Tutorial; title: string; description: string; onPlay: () => void; highlight?: boolean }) {
  const t = useTranslations("tutorials");
  const fmt = useFormat();
  const minutes = Math.max(1, Math.round(v.durationSec / 60));
  return (
    <button
      type="button"
      onClick={onPlay}
      className={cn(
        "group flex flex-col overflow-hidden rounded-xl border bg-surface text-start shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:shadow-focus focus-visible:outline-none",
        highlight ? "border-brand/30 ring-1 ring-brand/10" : "border-line",
      )}
    >
      <div className="relative">
        <Thumbnail v={v} />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-white/95 text-brand shadow-lg transition-transform group-hover:scale-110">
            <PlayCircle className="size-8" strokeWidth={1.75} />
          </span>
        </span>
        <span className="absolute end-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-11 font-medium text-white tabular">
          <Clock className="size-3" />
          {t("minutes", { count: fmt.number(minutes, 0) })}
        </span>
        {v.isNew ? (
          <span className="absolute start-2.5 top-2.5">
            <Badge tone="solid" size="sm">
              {t("new")}
            </Badge>
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <span className="text-11 font-medium tracking-wide text-brand-text uppercase">{t(`categories.${v.category}`)}</span>
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg">{title}</h3>
        {description ? <p className="line-clamp-2 text-13 leading-relaxed text-fg-secondary">{description}</p> : null}
      </div>
    </button>
  );
}

function PlayerDialog({
  tutorial,
  related,
  title,
  description,
  onClose,
  onPlay,
}: {
  tutorial: Tutorial | null;
  related: Tutorial[];
  title: (v: Tutorial) => string;
  description: (v: Tutorial) => string;
  onClose: () => void;
  onPlay: (slug: string) => void;
}) {
  const t = useTranslations("tutorials");
  const fmt = useFormat();
  const link = tutorial ? deepLink(tutorial) : null;
  const ytId = tutorial?.videoProvider === "youtube" ? youtubeId(tutorial.videoUrl) : null;

  return (
    <Dialog open={tutorial !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="xl" className="overflow-hidden p-0" closeLabel={t("player.close")}>
        {tutorial ? (
          <div className="flex flex-col">
            <div className="relative aspect-video w-full bg-black">
              {tutorial.videoProvider === "url" ? (
                <video key={tutorial.id} src={tutorial.videoUrl} controls autoPlay playsInline preload="metadata" className="size-full">
                  {t("player.unavailable")}
                </video>
              ) : (
                <iframe
                  key={tutorial.id}
                  src={embedSrc(tutorial, fmt.locale)}
                  title={title(tutorial)}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="absolute inset-0 size-full border-0"
                />
              )}
            </div>
            <div className="flex flex-col gap-5 p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-11 font-medium tracking-wide text-brand-text uppercase">{t(`categories.${tutorial.category}`)}</span>
                  <DialogTitle className="text-lg font-semibold leading-snug">{title(tutorial)}</DialogTitle>
                  <DialogDescription className="text-13 leading-relaxed text-fg-secondary">{description(tutorial)}</DialogDescription>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {link ? (
                    <Link href={link} className={buttonVariants({ size: "sm" })}>
                      {t("player.doItNow")}
                      <ArrowRight className="size-4 rtl:rotate-180" />
                    </Link>
                  ) : null}
                  {ytId ? (
                    <a href={`https://www.youtube.com/watch?v=${ytId}`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      <ExternalLink className="size-4" />
                      {t("player.openExternally")}
                    </a>
                  ) : null}
                </div>
              </div>
              <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-fg-secondary">
                <Wifi className="mt-0.5 size-3.5 shrink-0" />
                {t("player.lowData")}
              </p>
              {related.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <span className="text-13 font-semibold">{t("player.related", { category: t(`categories.${tutorial.category}`) })}</span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {related.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onPlay(r.slug)}
                        className="group flex items-center gap-3 rounded-lg border border-line p-2 text-start transition-colors hover:bg-hover"
                      >
                        <span className="w-20 shrink-0 overflow-hidden rounded-md">
                          <Thumbnail v={r} />
                        </span>
                        <span className="line-clamp-2 text-xs font-medium">{title(r)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3 border-t border-line pt-4 text-13">
                <span className="text-fg-secondary">{t("player.stuck")}</span>
                <a href={`mailto:${publicEnv.supportEmail}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  <LifeBuoy className="size-4" />
                  {t("player.contactSupport")}
                </a>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
