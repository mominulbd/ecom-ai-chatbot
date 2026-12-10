-- Manual equivalent of create-app-role.sh (run as the database owner / superuser).
-- Replace the password. The runtime role must NOT be superuser and must NOT have BYPASSRLS.
CREATE ROLE ecom_app LOGIN PASSWORD 'change-me' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
GRANT CONNECT ON DATABASE ecom TO ecom_app;
GRANT USAGE ON SCHEMA public TO ecom_app;
-- Table/sequence grants are (re)applied by `pnpm db:migrate` after every migration run.
