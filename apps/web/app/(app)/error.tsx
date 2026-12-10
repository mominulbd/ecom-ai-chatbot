"use client";

import { useEffect } from "react";
import { PageContainer } from "@/components/shell/page-container";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";

/** Error boundary for every (app) page: keeps the shell, shows a retryable error card. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <PageContainer>
      <Card>
        <ErrorState error={error} onRetry={reset} />
      </Card>
    </PageContainer>
  );
}
