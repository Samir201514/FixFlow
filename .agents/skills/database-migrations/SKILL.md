---
name: database-migrations
description: Safe PostgreSQL schema and data migrations using TypeORM. Use when changing entities, tables, columns, indexes, constraints, relationships, or performing database backfills and production schema changes.
metadata:
  origin: ECC
---

# Database Migration Patterns

Safe, controlled, and reviewable database schema changes for FixFlow.

## Project Context

- Backend: NestJS + TypeScript.
- ORM: TypeORM.
- Database: PostgreSQL.
- TypeScript uses ESM imports with `.js` extensions in relative imports.
- Inspect the existing DataSource configuration, entity definitions, and package scripts before running migration commands.
- The project currently uses TypeORM schema synchronization. This is not a safe production schema management strategy.
- Do not assume migration scripts or migration directories are already configured.

## When to Activate

- Creating or altering database tables.
- Adding, changing, or removing columns.
- Adding or removing indexes and constraints.
- Changing entity relationships.
- Performing data migrations or backfills.
- Preparing production deployments.
- Investigating migration failures or schema drift.
- Planning zero-downtime database changes.

## Core Principles

1. **Production schema changes must be controlled:** use versioned migration files rather than manually modifying production tables.
2. **Deployed migrations are immutable:** never edit a migration that has already run in a shared or production environment.
3. **Separate schema and data changes when practical:** avoid unnecessarily long migrations and difficult recovery procedures.
4. **Understand locks:** even operations that avoid table rewrites can require strong locks.
5. **Test before production:** test migrations against realistic data and verify both schema and data.
6. **Plan recovery:** understand whether a migration can be reversed safely or requires a new forward migration.
7. **Preserve existing data:** never use destructive schema operations without explicit requirements and a verified recovery plan.

## Migration Safety Checklist

Before applying a migration:

- [ ] Inspect the current entity definitions and database schema.
- [ ] Check the existing TypeORM DataSource configuration.
- [ ] Review the migration SQL generated or written.
- [ ] Check whether existing rows satisfy new constraints.
- [ ] Review locks and potential downtime.
- [ ] Separate large backfills from schema changes where practical.
- [ ] Test against representative data.
- [ ] Check application compatibility during deployment.
- [ ] Prepare a recovery or forward-fix plan.
- [ ] Update `docs/DATABASE.md` when the schema changes.

## TypeORM Migration Workflow

First inspect the actual project configuration:

```bash
cd complaint-management-api

cat package.json
```

Find the TypeORM DataSource configuration and check:

- DataSource export.
- Entity registration.
- Migration file paths.
- Migration table configuration.
- TypeScript and compiled JavaScript support.
- Transaction mode.
- Existing migration scripts.

Do not assume a command works until the project configuration supports it.

### Typical TypeORM CLI Operations

These are examples, not verified FixFlow package scripts.

```bash
# Generate a migration from entity/schema differences
npx typeorm-ts-node-esm migration:generate \
  src/database/migrations/AddUserColumn \
  -d src/database/data-source.ts

# Create an empty migration
npx typeorm-ts-node-esm migration:create \
  src/database/migrations/AddUserColumn

# Show migration status
npx typeorm-ts-node-esm migration:show \
  -d src/database/data-source.ts

# Apply pending migrations
npx typeorm-ts-node-esm migration:run \
  -d src/database/data-source.ts

# Revert the most recent migration
npx typeorm-ts-node-esm migration:revert \
  -d src/database/data-source.ts
```

The actual executable, DataSource path, and commands depend on the installed TypeORM version and project configuration. Do not add these commands to `package.json` without verifying that the required dependencies and configuration exist.

### Example Migration

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserDisplayName implements MigrationInterface {
  name = 'AddUserDisplayName';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN display_name TEXT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      DROP COLUMN display_name
    `);
  }
}
```

The table and column names must match the actual database schema.

Important:

- TypeORM migration files must follow the project's configured naming and loading conventions.
- `up()` applies the change.
- `down()` attempts to reverse it.
- A rollback may lose data or fail when later changes depend on the migrated schema.
- Production recovery should not rely on blindly running `down()`.

## PostgreSQL Migration Patterns

### Adding a Column Safely

```sql
-- Add a nullable column
ALTER TABLE users
ADD COLUMN display_name TEXT;
```

For a suitable non-volatile default on PostgreSQL 11 or later:

```sql
ALTER TABLE users
ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;
```

A non-volatile default can avoid rewriting every existing row, but the operation still requires an `ACCESS EXCLUSIVE` lock.

Important:

- Avoid holding strong locks for long periods.
- Consider a suitable `lock_timeout`.
- Do not add a `NOT NULL` column without a default to a populated table.
- An empty table has different constraints from a populated table.
- Review the actual PostgreSQL version and table size.

### Adding an Index Without Blocking Normal Writes

```sql
CREATE INDEX CONCURRENTLY idx_users_email
ON users (email);
```

Normal `CREATE INDEX` can block writes while the index is built.

`CREATE INDEX CONCURRENTLY` allows normal writes during index construction, but:

- It takes longer.
- It performs additional work.
- It cannot execute inside a transaction block.
- A failed operation can leave an invalid index that needs investigation.

For TypeORM, a migration using concurrent index creation may require:

```typescript
transaction = false;
```

Verify the configured TypeORM migration transaction mode and version before relying on this property. Do not assume every migration configuration supports per-migration transaction overrides.

### Renaming a Column Safely

For production deployments, prefer expand-contract rather than immediately renaming a column that application versions still use.

Example: replacing `username` with `display_name`.

**Phase 1: Expand**

```sql
ALTER TABLE users
ADD COLUMN display_name TEXT;
```

Deploy application code that continues reading the old column and writes both columns atomically.

Ensure all write paths are covered, including:

- API requests.
- Background jobs.
- Imports.
- Administrative operations.
- Other application instances.

**Phase 2: Backfill**

Process existing rows in bounded batches.

```sql
UPDATE users
SET display_name = username
WHERE id > 0
  AND id <= 10000
  AND display_name IS DISTINCT FROM username;
```

Commit each batch independently.

Choose bounds appropriate for the actual primary key. Do not assume IDs always start at 1 or are contiguous.

**Phase 3: Validate**

```sql
SELECT COUNT(*) AS mismatched_rows
FROM users
WHERE display_name IS DISTINCT FROM username;
```

Require zero mismatches before switching reads.

**Phase 4: Read cutover**

Deploy code that reads `display_name` while continuing to write both columns throughout the rollback window.

**Phase 5: Contract**

After verifying all old application instances and readers have stopped using `username`, remove the old column in a separate migration.

```sql
ALTER TABLE users
DROP COLUMN username;
```

Do not drop the old column until all dependencies and rollback requirements have been checked.

### Removing a Column Safely

Use a staged approach:

1. Identify every application reference to the column.
2. Deploy code that no longer reads or writes it.
3. Verify old application instances and other consumers are drained.
4. Check database constraints, indexes, views, and other dependencies.
5. Drop the column in a separate migration.

```sql
ALTER TABLE orders
DROP COLUMN legacy_status;
```

Dropping a column is potentially destructive. Confirm data retention and recovery requirements first.

## Large Data Migrations

Avoid updating millions of rows in one long-running transaction.

Use bounded batches:

```sql
UPDATE users
SET normalized_email = LOWER(email)
WHERE id > 0
  AND id <= 10000
  AND normalized_email IS NULL;
```

Then advance the range and commit each batch independently.

Guidelines:

- Choose batch sizes based on actual database performance.
- Track progress.
- Make operations restartable.
- Use appropriate indexes.
- Avoid unnecessary row updates.
- Monitor locks, replication lag, and database load where applicable.
- Handle failures without losing progress.
- Validate the final result.

For concurrent workers, `FOR UPDATE SKIP LOCKED` may be appropriate, but only when the processing design requires multiple workers and correctly handles empty batches and retries.

Do not put a large application-wide backfill into one TypeORM transaction.

## TypeORM Entity and Schema Consistency

When changing an entity:

1. Inspect the existing entity and its relationships.
2. Understand the actual PostgreSQL column names and types.
3. Update the entity definition.
4. Create a migration for the schema change.
5. Review generated SQL.
6. Test the migration.
7. Update affected application code and tests.
8. Update database documentation.

Review carefully:

- Primary keys.
- Foreign keys.
- Nullability.
- Unique constraints.
- Default values.
- Delete and update behavior.
- Indexes.
- Enum mappings.
- Relation ownership.
- Column types and precision.

Do not blindly change existing integer IDs to UUID or bigint.

## Migration Transactions

TypeORM normally executes migrations transactionally, depending on its configuration.

Consider:

- Whether all operations support transactions.
- Whether an operation requires execution outside a transaction.
- Whether the migration can partially succeed.
- Whether a failure leaves an invalid or incomplete database state.
- Whether the migration can safely be retried.

Do not disable transactions globally merely to support one concurrent index migration.

## Production Deployment Strategy

For changes requiring application and database compatibility, use expand-contract.

```text
EXPAND
  Add compatible schema elements.
  Deploy code that supports both old and new schema.
  Keep existing behavior working.

MIGRATE
  Backfill existing data in batches.
  Validate data consistency.
  Switch reads to the new schema.
  Keep rollback compatibility during the rollback window.

CONTRACT
  Remove old application references.
  Verify all old consumers are drained.
  Remove obsolete schema elements in a separate migration.
```

The phases represent deployment gates, not guaranteed downtime-free operations. Evaluate locks, application compatibility, and operational risks for every change.

## FixFlow-Specific Rules

- TypeORM `synchronize` is currently enabled. Do not treat it as a production migration strategy.
- Inspect `AppDataSource` and the existing database configuration before introducing migrations.
- Do not assume migrations are already configured or that the example CLI commands work.
- Preserve existing entity relationships and database naming conventions.
- Be especially careful with authentication, refresh-token, session, and user-related schema changes.
- Never drop existing user or authentication data to resolve a migration problem.
- Do not run destructive database commands without explicit authorization.
- Do not change `.env` credentials or expose database secrets.
- Do not modify existing migrations that have already been deployed.
- Do not create a new migration system when an existing one is already configured.

## Anti-Patterns

| Anti-Pattern | Why It Fails | Better Approach |
|---|---|---|
| Manual production schema edits | No reliable migration history | Versioned migration files |
| Editing deployed migrations | Causes schema drift | Create a new migration |
| Relying on production synchronization | Uncontrolled schema changes | Reviewed migrations |
| Adding NOT NULL without handling existing rows | Can fail on populated tables | Expand, backfill, constrain |
| Blocking index creation on large tables | Can block writes | Consider concurrent index creation |
| One huge backfill transaction | Long locks and expensive rollback | Bounded committed batches |
| Dropping columns immediately | Old application versions may fail | Expand-contract |
| Blindly reverting production migrations | Can lose data | Reviewed forward recovery |
| Running unverified migration commands | Can damage the database | Inspect DataSource and CLI configuration |

## Verification Checklist

- [ ] Existing DataSource and migration configuration inspected.
- [ ] Entity and database schema changes are consistent.
- [ ] Migration SQL reviewed.
- [ ] Existing data is preserved.
- [ ] Locking and transaction behavior understood.
- [ ] Migration tested on a representative database.
- [ ] Application compatibility checked.
- [ ] Failure and recovery scenarios considered.
- [ ] Relevant Vitest tests updated.
- [ ] Build and lint pass.
- [ ] `docs/DATABASE.md` updated.
- [ ] No credentials or sensitive data exposed.

## Related

- Agent: `database-reviewer` - Database review and migration safety.
- Agent: `security-reviewer` - Database and application security.
- Skill: `postgres-patterns` - PostgreSQL query and schema patterns.
- Skill: `nestjs-patterns` - NestJS application patterns.
- Skill: `backend-patterns` - Backend architecture patterns.
- Skill: `verification-loop` - Change verification.

---

*Adapted from ECC Database Migration Patterns.*