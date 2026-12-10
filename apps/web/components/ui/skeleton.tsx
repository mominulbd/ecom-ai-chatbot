import { cn } from "@/lib/utils";

export function Skeleton({ className, shape = "line" }: { className?: string; shape?: "line" | "circle" | "block" }) {
  return (
    <div
      aria-hidden
      className={cn(
        "skeleton-shimmer",
        shape === "line" && "h-3.5 w-full rounded-sm",
        shape === "circle" && "size-9 rounded-full",
        shape === "block" && "h-24 w-full rounded-lg",
        className,
      )}
    />
  );
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={i === lines - 1 ? "w-3/5" : "w-full"} />
      ))}
    </div>
  );
}

export function SkeletonListItem({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 py-2.5", className)} aria-hidden>
      <Skeleton shape="circle" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="w-2/5" />
        <Skeleton className="h-3 w-4/5" />
      </div>
      <Skeleton className="h-3 w-10" />
    </div>
  );
}

/** Generic page-level loading placeholder (used by route `loading.tsx`). */
export function PageSkeleton({ label }: { label?: string }) {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label={label}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} shape="block" className="h-28" />
        ))}
      </div>
      <Skeleton shape="block" className="h-72" />
    </div>
  );
}
