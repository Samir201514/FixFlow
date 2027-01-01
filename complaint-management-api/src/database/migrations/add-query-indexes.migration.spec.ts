import type { QueryRunner } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AddQueryIndexes1800000001000 } from './1800000001000-AddQueryIndexes.migration.js';

describe('AddQueryIndexes migration', () => {
  let migration: AddQueryIndexes1800000001000;
  let queryRunner: QueryRunner;
  let runQuery: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    migration = new AddQueryIndexes1800000001000();
    runQuery = vi.fn().mockResolvedValue([]);
    queryRunner = {
      query: runQuery,
    } as unknown as QueryRunner;
  });

  it('creates query indexes and adds case-insensitive uniqueness without removing existing indexes', async () => {
    await migration.up(queryRunner);

    const statements = runQuery.mock.calls.map(([sql]: [string]) => sql);
    expect(
      statements.some((sql: string) =>
        sql.includes(
          'CREATE INDEX "IDX_complaint_assignments_staff_assigned"',
        ),
      ),
    ).toBe(true);
    expect(
      statements.some((sql: string) =>
        sql.includes('CREATE UNIQUE INDEX "UQ_tags_name_ci"'),
      ),
    ).toBe(true);
    expect(
      statements.some((sql: string) =>
        sql.includes(
          'CREATE UNIQUE INDEX "UQ_categories_department_name_ci"',
        ),
      ),
    ).toBe(true);
  });

  it('aborts before changing indexes when case-insensitive names collide', async () => {
    runQuery.mockImplementation(async (sql: string) =>
      sql.includes('FROM "categories"')
        ? [{ department_id: 2, normalizedName: 'billing' }]
        : [],
    );

    await expect(migration.up(queryRunner)).rejects.toThrow(
      /duplicate names exist in categories within the same department/,
    );

    expect(
      runQuery.mock.calls.some(([sql]: [string]) =>
        /CREATE INDEX|DROP INDEX/.test(sql),
      ),
    ).toBe(false);
  });

  it('drops the indexes created by the migration on rollback', async () => {
    await migration.down(queryRunner);

    const statements = runQuery.mock.calls.map(([sql]: [string]) => sql);
    expect(
      statements.filter((sql: string) => sql.startsWith('DROP INDEX IF EXISTS')),
    ).toHaveLength(7);
  });
});
