# Postgres init scripts (production)

Mounted read-only at `/docker-entrypoint-initdb.d` of the `postgres` service. Scripts here run **once**, on the
first start with an empty `pgdata` volume.

The deploy workflow copies `packages/db/sql/create-app-role.sh` here as `10-create-app-role.sh` (single source of
truth, owned by `@ecom/db`). It creates the RLS-bound runtime role `APP_DB_USER` with `APP_DB_PASSWORD` and enables
the `vector` and `pg_trgm` extensions. Table grants are re-applied by the `migrate` service on every deploy.

If the volume already exists (for example after restoring a backup), create the role by hand with
`packages/db/sql/create-app-role.sql`.
