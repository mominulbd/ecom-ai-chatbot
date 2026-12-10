import { PageContainer } from "@/components/shell/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function WhatsAppTemplatesLoading() {
  return (
    <PageContainer>
      <div className="flex flex-col gap-6" aria-busy>
        <div className="flex items-center gap-3">
          <Skeleton shape="block" className="size-11 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} shape="block" className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton shape="block" className="h-80 rounded-xl" />
      </div>
    </PageContainer>
  );
}
