import { createHash } from "node:crypto";

/**
 * Deterministic rollout bucket 0..99 for (flag, workspace): a workspace stays in or out of a partial
 * rollout as the percentage grows.
 */
export function rolloutBucket(flagKey: string, workspaceId: string): number {
  const h = createHash("sha256").update(`${flagKey}:${workspaceId}`).digest();
  return h.readUInt32BE(0) % 100;
}

/**
 * Effective value of a flag for a workspace:
 * 1. a kill switch that is globally OFF is OFF everywhere (overrides cannot re-enable it)
 * 2. a per-workspace override wins
 * 3. otherwise global `enabled` AND the workspace falls inside `rolloutPercent`
 */
export function evaluateFlag(
  flag: { key: string; enabled: boolean; rolloutPercent: number; isKillSwitch: boolean },
  workspaceId: string,
  override: boolean | null | undefined,
): boolean {
  if (flag.isKillSwitch && !flag.enabled) return false;
  if (override !== null && override !== undefined) return override;
  if (!flag.enabled) return false;
  if (flag.rolloutPercent >= 100) return true;
  if (flag.rolloutPercent <= 0) return false;
  return rolloutBucket(flag.key, workspaceId) < flag.rolloutPercent;
}
