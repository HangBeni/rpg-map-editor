# Migration guards

- Create tables, columns, indexes and extensions with `IF NOT EXISTS`.
- Create enum types and new constraints inside catalog-checked `DO` blocks.
- Replace functions and triggers with `CREATE OR REPLACE`.
- Drop tables, columns, indexes, types and constraints with `IF EXISTS`.
- When changing a constraint or enum definition, retain the guarded drop followed
  by creation. Skipping an existing object would leave its old definition active.
- Keep required type/default/nullability changes and data backfills. Do not hide
  invalid data or a missing prerequisite table with a blanket exception handler.

Existence guards do not reconcile incompatible schemas. Apply migrations through
Drizzle's journal; do not delete its ledger or replay historical SQL against a
current database. Historical backfills and drops are not a schema repair tool.
Already-recorded migrations are not rerun merely because their files changed.

## Manual validation

1. On a disposable PostgreSQL 17 database, run the complete migration chain.
2. Run migrations again; the journal should leave no pending migrations.
3. On a separate copy stopped at migration `0033`, verify that `0034` succeeds
   with the three image columns already present from `0030`.
4. Check the final image column definitions, cue constraints, and existing rows.
5. Back up the production database, copy the updated migrations to the VM, and
   run `sudo make deploy`. The rebuild includes the SQL in the migration image.

Never use `down -v`, reset the database, or substitute `db:push` for this rollout.
