-- Hand-written: row-level security for tenant tables (research/10 §2.2).
--
-- Every tenant query runs inside withWorkspace(db, workspaceId, fn), which does
--   select set_config('app.workspace_id', '<uuid>', true)   -- transaction-local (SET LOCAL)
-- Platform work that is inherently cross-tenant runs inside withSystem(db, fn), which sets
--   select set_config('app.bypass_rls', 'on', true)
-- FORCE ROW LEVEL SECURITY makes the policies apply to the table owner too. Superusers always bypass RLS,
-- so the runtime connection (DATABASE_URL) MUST use a non-superuser role without BYPASSRLS (ecom_app).
-- Keep this table list in sync with RLS_TABLES in src/schema/index.ts.

CREATE OR REPLACE FUNCTION app_current_workspace_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE AS
$$ SELECT nullif(current_setting('app.workspace_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_rls_bypassed() RETURNS boolean
  LANGUAGE sql STABLE PARALLEL SAFE AS
$$ SELECT coalesce(current_setting('app.bypass_rls', true), '') = 'on' $$;
--> statement-breakpoint
DO $$
DECLARE
  t text;
  tenant_tables text[] := ARRAY[
    'audit_logs',
    'workspace_sequences',
    'channel_connections',
    'contacts',
    'contact_identities',
    'conversations',
    'messages',
    'notes',
    'tags',
    'conversation_tags',
    'comments',
    'media_assets',
    'products',
    'product_variants',
    'product_images',
    'delivery_zones',
    'orders',
    'order_items',
    'order_events',
    'knowledge_items',
    'knowledge_documents',
    'knowledge_chunks',
    'ai_settings',
    'playbooks',
    'playbook_runs',
    'llm_usage',
    'usage_counters',
    'outbox_events'
  ];
BEGIN
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (app_rls_bypassed() OR workspace_id = app_current_workspace_id())
         WITH CHECK (app_rls_bypassed() OR workspace_id = app_current_workspace_id())',
      t
    );
  END LOOP;
END
$$;
