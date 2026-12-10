"use client";

import type * as React from "react";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryProvider } from "@/lib/query";
import { ThemeProvider, useTheme, type ThemePreference } from "./theme";

function ThemedToaster() {
  const { resolved } = useTheme();
  return <Toaster theme={resolved} />;
}

/** Client providers shared by every route group (mounted once in the root layout). */
export function Providers({ theme, children }: { theme: ThemePreference; children: React.ReactNode }) {
  return (
    <ThemeProvider initial={theme}>
      <QueryProvider>
        <TooltipProvider delayDuration={250} skipDelayDuration={150}>
          {children}
          <ThemedToaster />
        </TooltipProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
