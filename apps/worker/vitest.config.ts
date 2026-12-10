import { defineConfig } from "vitest/config";

/** Resolve workspace packages from their TypeScript sources (the "@ecom/source" export condition). */
export default defineConfig({
  resolve: { conditions: ["@ecom/source"] },
  ssr: { resolve: { conditions: ["@ecom/source"] } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
