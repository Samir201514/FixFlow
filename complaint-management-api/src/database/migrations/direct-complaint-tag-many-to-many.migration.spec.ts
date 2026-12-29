import { Table, TableColumn, TableForeignKey, TableIndex } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DirectComplaintTagManyToMany1798588800000 } from './1798588800000-DirectComplaintTagManyToMany.migration.js';

describe('DirectComplaintTagManyToMany migration', () => {
  let migration: DirectComplaintTagManyToMany1798588800000;
  let queryRunner: any;

  beforeEach(() => {
    migration = new DirectComplaintTagManyToMany1798588800000();
    queryRunner = {
      hasTable: vi.fn(async (tableName: string) =>
        ['complaint_tags', 'complaints', 'tags'].includes(tableName),
      ),
      getTable: vi.fn(async (tableName: string) =>
        tableName === 'complaint_tags' ? legacyComplaintTagsTable() : tagsTable(),
      ),
      query: vi.fn(async (sql: string) => {
        if (sql.includes('HAVING COUNT(DISTINCT t."tagId") > 1')) {
          return [];
        }
        if (sql.includes('"expectedCount"')) {
          return [{ expectedCount: '2', actualCount: '2' }];
        }
        if (sql.includes('"sourceCount"')) {
          return [{ sourceCount: '2', backupCount: '2' }];
        }
        return [];
      }),
    };
  });

  it('backs up legacy rows and creates the composite-key junction with cascading FKs', async () => {
    await migration.up(queryRunner);

    const statements = queryRunner.query.mock.calls.map(([sql]: [string]) => sql);
    expect(
      statements.some((sql: string) =>
        sql.includes('CREATE TABLE "complaint_tags_legacy_backup" AS'),
      ),
    ).toBe(true);
    expect(
      statements.some((sql: string) =>
        sql.includes('LOWER(t."name") = LOWER(ct."tagName")'),
      ),
    ).toBe(true);
    expect(
      statements.some((sql: string) =>
        sql.includes('PRIMARY KEY ("complaintId", "tagId")'),
      ),
    ).toBe(true);
    const junctionSql = statements.find((sql: string) =>
      sql.includes('CREATE TABLE "complaint_tags"'),
    );
    expect(junctionSql?.match(/ON DELETE CASCADE/g)).toHaveLength(2);
    expect(
      statements.some((sql: string) =>
        sql.includes('SELECT DISTINCT "complaintId", "resolvedTagId"'),
      ),
    ).toBe(true);
  });

  it('stops without changing schema when case-insensitive catalog matching is ambiguous', async () => {
    queryRunner.query.mockImplementation(async (sql: string) => {
      if (sql.includes('HAVING COUNT(DISTINCT t."tagId") > 1')) {
        return [{ normalizedName: 'network' }];
      }
      return [];
    });

    await expect(migration.up(queryRunner)).rejects.toThrow(
      /matches multiple catalog tags case-insensitively/,
    );

    expect(
      queryRunner.query.mock.calls.some(([sql]: [string]) =>
        /CREATE TABLE|INSERT INTO|DROP TABLE/.test(sql),
      ),
    ).toBe(false);
  });

  it('refuses to migrate an unexpected legacy table shape', async () => {
    queryRunner.getTable.mockResolvedValue(new Table({ name: 'complaint_tags' }));

    await expect(migration.up(queryRunner)).rejects.toThrow(
      /schema differs from the reviewed legacy shape/,
    );
    expect(queryRunner.query).not.toHaveBeenCalled();
  });

  it('requires the retained recovery copy before rollback', async () => {
    queryRunner.hasTable.mockImplementation(async (tableName: string) =>
      tableName === 'complaint_tags',
    );

    await expect(migration.down(queryRunner)).rejects.toThrow(
      /complaint_tags_legacy_backup is missing/,
    );
  });

  it('restores legacy associations and retains post-migration associations on rollback', async () => {
    queryRunner.hasTable.mockImplementation(async () => true);

    await migration.down(queryRunner);

    const statements = queryRunner.query.mock.calls.map(([sql]: [string]) => sql);
    expect(
      statements.some(
        (sql: string) =>
          sql.includes('FROM "complaint_tags_legacy_backup" legacy') &&
          sql.includes('current."tagId" = legacy."resolvedTagId"'),
      ),
    ).toBe(true);
    expect(
      statements.some(
        (sql: string) =>
          sql.includes('INSERT INTO "complaint_tags" ("complaintId", "tagName")') &&
          sql.includes('INNER JOIN "tags" t ON t."tagId" = current."tagId"'),
      ),
    ).toBe(true);
    expect(statements.at(-1)).toBe('DROP TABLE "complaint_tags_legacy_backup"');
  });
});

function legacyComplaintTagsTable(): Table {
  return new Table({
    name: 'complaint_tags',
    columns: [
      new TableColumn({
        name: 'tagId',
        type: 'integer',
        isPrimary: true,
        isGenerated: true,
        generationStrategy: 'increment',
      }),
      new TableColumn({ name: 'complaintId', type: 'integer' }),
      new TableColumn({
        name: 'tagName',
        type: 'character varying',
        length: '50',
      }),
    ],
    indices: [new TableIndex({ columnNames: ['complaintId'] })],
    foreignKeys: [
      new TableForeignKey({
        columnNames: ['complaintId'],
        referencedTableName: 'complaints',
        referencedColumnNames: ['complaintId'],
        onDelete: 'CASCADE',
      }),
    ],
  });
}

function tagsTable(): Table {
  return new Table({
    name: 'tags',
    columns: [
      new TableColumn({ name: 'tagId', type: 'integer', isPrimary: true }),
      new TableColumn({ name: 'name', type: 'character varying', length: '50' }),
    ],
  });
}
