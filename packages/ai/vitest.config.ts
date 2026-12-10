import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { conditions: ["@ecom/source"] },
  ssr: { resolve: { conditions: ["@ecom/source"] } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
