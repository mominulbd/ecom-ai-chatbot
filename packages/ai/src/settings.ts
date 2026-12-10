import { AiSettings, BusinessType, Guardrails, MessagingChannel } from "@ecom/contracts";
import { aiSettings, eq, type Tx } from "@ecom/db";

type AiSettingsRow = typeof aiSettings.$inferSelect;

/** Maps an ai_settings row to the AiSettings DTO (defaults applied to guardrails/channels). */
export function toAiSettings(row: AiSettingsRow): AiSettings {
  const businessType = BusinessType.safeParse(row.businessType);
  const channels: Record<string, boolean> = {};
  for (const ch of MessagingChannel.options) channels[ch] = row.channels?.[ch] ?? true;
  return AiSettings.parse({
    enabled: row.enabled,
    businessName: row.businessName,
    businessType: businessType.success ? businessType.data : null,
    businessDescription: row.businessDescription,
    tone: row.tone,
    honorific: row.honorific,
    replyLanguage: row.replyLanguage,
    customInstructions: row.customInstructions,
    disclosureText: row.disclosureText,
    guardrails: Guardrails.parse(row.guardrails ?? {}),
    modelTier: row.modelTier,
    voiceNotesEnabled: row.voiceNotesEnabled,
    channels,
    commentsEnabled: row.commentsEnabled,
    updatedAt: row.updatedAt.toISOString(),
  });
}

/** Loads the workspace's AI settings inside a tenant transaction. Returns null if the row is missing. */
export async function loadAiSettings(tx: Tx, workspaceId: string): Promise<AiSettings | null> {
  const [row] = await tx.select().from(aiSettings).where(eq(aiSettings.workspaceId, workspaceId)).limit(1);
  return row ? toAiSettings(row) : null;
}
