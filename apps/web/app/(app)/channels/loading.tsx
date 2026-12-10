import { PageContainer } from "@/components/shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function ChannelsLoading() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-6" aria-busy>
        <div className="flex items-center gap-3">
          <Skeleton shape="block" className="size-11 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} shape="block" className="h-72 rounded-2xl" />
          ))}
        </div>
        <Skeleton shape="block" className="h-64 rounded-xl" />
      </div>
    </PageContainer>
  );
}
