#!/usr/bin/env node
/**
 * Dev runner for the Nest API. tsx/esbuild cannot emit decorator metadata (Nest DI needs it), so we
 * compile with tsc in watch mode and restart node on output changes.
 * Workspace packages are consumed from their dist (turbo `dev` runs their `tsc --watch` in parallel).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tsc = join(root, "node_modules", ".bin", "tsc");

const first = spawnSync(tsc, ["-p", "tsconfig.build.json"], { cwd: root, stdio: "inherit" });
if (first.status !== 0 && !existsSync(join(root, "dist", "main.js"))) process.exit(first.status ?? 1);

const children = [
  spawn(tsc, ["-p", "tsconfig.build.json", "--watch", "--preserveWatchOutput"], { cwd: root, stdio: "inherit" }),
  spawn(process.execPath, ["--watch", "--enable-source-maps", "--env-file-if-exists=../../.env", "dist/main.js"], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  }),
];

const stop = () => {
  for (const c of children) c.kill("SIGTERM");
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
