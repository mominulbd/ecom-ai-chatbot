import type * as React from "react";
import { cn } from "@/lib/utils";

/** Standard page container used by every (app) page: max width + responsive padding. */
export function PageContainer({ className, children, wide }: { className?: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={cn("mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8", wide ? "max-w-[1600px]" : "max-w-7xl", className)}>{children}</div>;
}
