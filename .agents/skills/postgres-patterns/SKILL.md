---
name: postgres-patterns
description: PostgreSQL patterns for query optimization, schema design, indexing, transactions, concurrency, and database security. Use when designing PostgreSQL schemas, reviewing TypeORM entities or queries, writing migrations, or troubleshooting database performance.
metadata:
  origin: ECC
---

# PostgreSQL Patterns

Quick reference for PostgreSQL best practices used in FixFlow. For detailed database review, use the `database-reviewer` agent.

## Project Context

- Backend: NestJS with TypeScript.
- ORM: TypeORM.
- Database: PostgreSQL.
- Tests: Vitest.
- Schema synchronization is currently enabled in the project. It is not safe for production schema management; use reviewed migrations for production changes.
- Follow existing entities, repositories, services, and transaction patterns.
- Do not assume Supabase, its authentication functions, or Row Level Security policies are used.

## When to Activate

- Writing or reviewing SQL queries and migrations.
- Designing PostgreSQL schemas and indexes.
- Reviewing TypeORM entities, relations, and repositories.
- Troubleshooting slow queries.
- Reviewing transactions and concurrency.
- Configuring connection pooling or database timeouts.
- Investigating database security and data integrity.

## Quick Reference

### Index Cheat Sheet

| Query Pattern | Common Index Type | Example |
|--------------|------------|---------|
| `WHERE column = value` | B-tree (default) | `CREATE INDEX idx ON users (email)` |
| `WHERE column > value` | B-tree | `CREATE INDEX idx ON orders (created_at)` |
| `WHERE a = x AND b > y` | Composite B-tree | `CREATE INDEX idx ON orders (status, created_at)` |
| `WHERE jsonb_column @> '{}'` | GIN | `CREATE INDEX idx ON records USING gin (metadata)` |
| Full-text search | GIN | Index a `tsvector` expression or column |
| Large time-series range scans | BRIN | `CREATE INDEX idx ON events USING brin (created_at)` |

Index selection must follow actual query patterns and data distribution. Do not add indexes without a reason.

### Data Type Guidance

| Use Case | Consider | Avoid |
|----------|-------------|-------|
| IDs | Match existing entity and relationship types | Arbitrary type changes |
| Strings | `text` or an appropriate bounded type | Unnecessary length limits |
| Timestamps | `timestamptz` for timezone-aware instants | Assuming local timestamps are UTC |
| Money | `numeric(precision, scale)` | Floating-point types |
| Flags | `boolean` | String or integer flags |
| Structured data | `jsonb` when querying flexible documents is justified | Using JSON for ordinary relational data |

Do not blindly convert existing integer IDs to `bigint` or UUIDs. Preserve compatibility with the existing TypeORM entities and database schema.

### Common Patterns

**Composite Index Order**

Place equality-filtered columns before range-filtered columns when that matches the query workload.

```sql
CREATE INDEX idx_orders_status_created_at
ON orders (status, created_at);

-- Supports queries such as:
-- WHERE status = 'pending'
-- AND created_at > '2026-01-01'
```

**Covering Index**

```sql
CREATE INDEX idx_users_email
ON users (email)
INCLUDE (name, created_at);
```

An `INCLUDE` index may allow index-only scans for suitable queries. Verify with `EXPLAIN`; it does not guarantee that table access is eliminated.

**Partial Index**

```sql
CREATE INDEX idx_active_users_email
ON users (email)
WHERE is_active = true;
```

Use partial indexes when queries consistently target a subset of rows.

**UPSERT**

```sql
INSERT INTO settings (user_id, key, value)
VALUES (123, 'theme', 'dark')
ON CONFLICT (user_id, key)
DO UPDATE SET value = EXCLUDED.value;
```

The conflict target must have a suitable unique constraint or unique index.

**Cursor Pagination**

```sql
SELECT *
FROM products
WHERE id > $1
ORDER BY id
LIMIT 20;
```

Cursor pagination can avoid the growing scan cost of large `OFFSET` values. Use a stable, indexed ordering key. For non-unique ordering columns, include a unique tie-breaker.

**Queue Processing and Row Locking**

```sql
UPDATE jobs
SET status = 'processing'
WHERE id = (
  SELECT id
  FROM jobs
  WHERE status = 'pending'
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING *;
```

Use `SKIP LOCKED` for appropriate concurrent queue workloads, not as a general-purpose locking strategy. Handle the case where no row is returned.

### Transactions and Concurrency

- Use TypeORM transactions for operations that must succeed or fail together.
- Use the transaction-scoped EntityManager for every database operation inside a transaction.
- Do not mix the global repository with the transaction-scoped manager inside a transaction.
- Use database constraints to protect important invariants.
- Handle unique-constraint violations and other expected database errors appropriately.
- Consider optimistic or pessimistic locking when concurrent updates can cause lost updates or inconsistent state.
- Keep transactions short; avoid external network calls while holding database locks.
- Understand the selected isolation level before changing it.

### TypeORM Considerations

- Keep entity definitions consistent with the actual PostgreSQL schema.
- Review relation ownership, nullability, cascade behavior, and delete behavior.
- Avoid unnecessary eager relations and unbounded relation loading.
- Select only required columns for large or frequently accessed queries.
- Watch for N+1 queries.
- Use query parameters or TypeORM's parameterized query APIs; never concatenate untrusted input into SQL.
- Inspect generated SQL when query behavior is unclear.
- Use migrations for reviewed production schema changes.
- Do not treat `synchronize: true` as a production migration strategy.

### Query Performance Investigation

Start with the actual query and its execution plan:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT *
FROM orders
WHERE status = 'pending';
```

`EXPLAIN ANALYZE` executes the query. Be careful when applying it to statements that modify data.

Investigate:

- Sequential scans on large tables.
- Unexpected nested-loop joins.
- Large row-estimate differences.
- Sorts or hash operations spilling to disk.
- Missing or unused indexes.
- Excessive rows returned or fetched.
- N+1 queries from application code.

Do not assume an index is beneficial simply because a column appears in a `WHERE` clause. Compare query plans and workload.

### Anti-Pattern Detection

**Find foreign keys without a supporting index**

```sql
SELECT
  c.conrelid::regclass AS table_name,
  a.attname AS column_name
FROM pg_constraint c
JOIN LATERAL unnest(c.conkey) AS fk(attnum) ON true
JOIN pg_attribute a
  ON a.attrelid = c.conrelid
  AND a.attnum = fk.attnum
WHERE c.contype = 'f'
  AND NOT EXISTS (
    SELECT 1
    FROM pg_index i
    WHERE i.indrelid = c.conrelid
      AND i.indisvalid
      AND fk.attnum = ANY(i.indkey)
  );
```

This is a screening query, not a complete composite-index analysis. Review the actual index column order and workload before adding an index.

**Find slow queries**

Requires `pg_stat_statements` to be installed and available:

```sql
SELECT
  query,
  mean_exec_time,
  calls
FROM pg_stat_statements
WHERE mean_exec_time > 100
ORDER BY mean_exec_time DESC;
```

Treat query text and statistics as potentially sensitive. Do not expose credentials or personal data in reports.

**Check table activity and dead tuples**

```sql
SELECT
  relname,
  n_dead_tup,
  last_vacuum,
  last_autovacuum
FROM pg_stat_user_tables
WHERE n_dead_tup > 1000
ORDER BY n_dead_tup DESC;
```

Dead tuple counts alone do not prove table bloat. Check table size, vacuum activity, and workload before taking action.

### Configuration and Security

Database configuration depends on available memory, connection limits, workload, hosting restrictions, and operational requirements.

Review these settings where the deployment environment permits:

- `max_connections`
- `work_mem`
- `statement_timeout`
- `idle_in_transaction_session_timeout`
- Connection pool size and timeout settings

Do not apply generic `ALTER SYSTEM` values without checking the hosting environment and current configuration. Do not assume the application has permission to modify server-wide settings.

Security practices:

- Use parameterized queries.
- Apply least-privilege database permissions.
- Keep credentials in environment variables or approved secret management.
- Never commit database passwords or connection strings containing credentials.
- Do not expose SQL errors, internal database details, or sensitive query data in API responses.
- Validate input at the API boundary.
- Do not assume PostgreSQL RLS is configured or required; follow the project's existing authorization architecture.

## FixFlow Review Checklist

- [ ] Query behavior matches the service and repository requirements.
- [ ] Filters, joins, sorting, and pagination are efficient.
- [ ] Indexes support actual query patterns.
- [ ] Entity relations and database constraints are correct.
- [ ] Transactions use the correct transaction-scoped manager.
- [ ] Concurrent updates cannot silently violate important invariants.
- [ ] SQL is parameterized.
- [ ] Migrations are safe and reviewed.
- [ ] No production reliance on TypeORM schema synchronization.
- [ ] Tests cover relevant database behavior.
- [ ] `docs/DATABASE.md` is updated when schema behavior changes.

## Related

- Agent: `database-reviewer` - Full database review workflow.
- Agent: `security-reviewer` - Security vulnerability review.
- Skill: `nestjs-patterns` - NestJS application patterns.
- Skill: `typescript-patterns` - TypeScript patterns.
- Skill: `backend-patterns` - API and backend patterns.

---

*Adapted from ECC PostgreSQL patterns. Original attribution: Supabase Agent Skills (MIT License).* 