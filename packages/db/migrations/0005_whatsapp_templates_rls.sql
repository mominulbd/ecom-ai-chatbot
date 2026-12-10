-- Hand-written: row-level security for whatsapp_templates (same policy as 0002_rls_policies.sql).
-- app_current_workspace_id() / app_rls_bypassed() are defined in 0002. Keep RLS_TABLES in src/schema/index.ts in sync.
DO $$
DECLARE
  t text;
  tenant_tables text[] := ARRAY['whatsapp_templates'];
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
