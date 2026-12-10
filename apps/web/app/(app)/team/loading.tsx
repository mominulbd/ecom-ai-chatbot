import { Skeleton, SkeletonListItem } from "@/components/ui/skeleton";

export default function TeamLoading() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8" aria-busy>
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-9 w-36" shape="block" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" shape="block" />
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </div>
    </div>
  );
}
