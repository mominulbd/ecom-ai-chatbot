import { defineConfig } from "vitest/config";

// Resolve workspace packages from their TypeScript sources (same as `tsx --conditions=@ecom/source`).
export default defineConfig({
  resolve: { conditions: ["@ecom/source"] },
  ssr: { resolve: { conditions: ["@ecom/source"] } },
  test: { environment: "node" },
});
