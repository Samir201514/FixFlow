import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateAuditLogs1800000000000 } from './1800000000000-CreateAuditLogs.migration.js';

describe('CreateAuditLogs migration', () => {
  let migration: CreateAuditLogs1800000000000;
  let queryRunner: any;

  beforeEach(() => {
    migration = new CreateAuditLogs1800000000000();
    queryRunner = {
      hasTable: vi.fn().mockResolvedValue(false),
      query: vi.fn(async (sql: string) => {
        if (sql.includes('SELECT EXISTS')) {
          return [{ exists: false }];
        }
        return [];
      }),
    };
  });

  it('creates the enum and table when neither exists', async () => {
    await migration.up(queryRunner);

    const statements = queryRunner.query.mock.calls.map(
      ([sql]: [string]) => sql,
    );
    expect(statements.some((sql) => sql.includes('CREATE TYPE'))).toBe(true);
    expect(statements.some((sql) => sql.includes('CREATE TABLE "audit_logs"'))).toBe(
      true,
    );
  });

  it('adopts a matching table and enum without recreating or deleting data', async () => {
    queryRunner.hasTable.mockResolvedValue(true);
    queryRunner.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT EXISTS')) {
        return [{ exists: true }];
      }
      if (sql.includes('SELECT e.enumlabel')) {
        return [
          { enumlabel: 'AUTH' },
          { enumlabel: 'USER' },
          { enumlabel: 'COMPLAINT' },
          { enumlabel: 'ASSIGNMENT' },
          { enumlabel: 'ADMIN' },
        ];
      }
      if (sql.includes('constraint_type')) {
        return [{ column_name: 'auditId' }];
      }
      if (sql.includes('column_name')) {
        return matchingColumns();
      }
      if (sql.includes('array_agg(a.attname')) {
        return matchingIndexes();
      }
      return [];
    });

    await migration.up(queryRunner);

    const statements = queryRunner.query.mock.calls.map(
      ([sql]: [string]) => sql,
    );
    expect(statements.some((sql) => sql.includes('CREATE TABLE'))).toBe(false);
  });

  it('creates the table when only a matching enum exists', async () => {
    queryRunner.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT EXISTS')) {
        return [{ exists: true }];
      }
      if (sql.includes('SELECT e.enumlabel')) {
        return [
          { enumlabel: 'AUTH' },
          { enumlabel: 'USER' },
          { enumlabel: 'COMPLAINT' },
          { enumlabel: 'ASSIGNMENT' },
          { enumlabel: 'ADMIN' },
        ];
      }
      return [];
    });

    await migration.up(queryRunner);

    const statements = queryRunner.query.mock.calls.map(
      ([sql]: [string]) => sql,
    );
    expect(statements.some((sql) => sql.includes('CREATE TYPE'))).toBe(false);
    expect(statements.some((sql) => sql.includes('CREATE TABLE "audit_logs"'))).toBe(
      true,
    );
  });

  it('fails clearly when the table exists but the enum is missing', async () => {
    queryRunner.hasTable.mockResolvedValue(true);
    queryRunner.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT EXISTS')) {
        return [{ exists: false }];
      }
      return [];
    });

    await expect(migration.up(queryRunner)).rejects.toThrow(
      /table exists but audit_logs_category_enum is missing/,
    );
  });

  it('fails clearly when an existing table schema differs', async () => {
    queryRunner.hasTable.mockResolvedValue(true);
    queryRunner.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT EXISTS')) {
        return [{ exists: true }];
      }
      if (sql.includes('SELECT e.enumlabel')) {
        return [
          { enumlabel: 'AUTH' },
          { enumlabel: 'USER' },
          { enumlabel: 'COMPLAINT' },
          { enumlabel: 'ASSIGNMENT' },
          { enumlabel: 'ADMIN' },
        ];
      }
      if (sql.includes('column_name')) {
        return matchingColumns().filter(
          (column: Record<string, unknown>) => column.column_name !== 'metadata',
        );
      }
      return [];
    });

    await expect(migration.up(queryRunner)).rejects.toThrow(
      /table columns differ/,
    );
  });

  it('refuses rollback instead of deleting potentially populated audit data', async () => {
    queryRunner.hasTable.mockResolvedValue(true);
    await expect(migration.down(queryRunner)).rejects.toThrow(
      /audit_logs may contain Audit data/,
    );
  });
});

function matchingColumns(): Record<string, unknown>[] {
  return [
    column('auditId', 'integer', 'NO'),
    column('category', 'USER-DEFINED', 'NO', 'audit_logs_category_enum'),
    column('action', 'character varying', 'NO', undefined, 100),
    column('actorId', 'integer', 'YES'),
    column('actorRole', 'character varying', 'YES', undefined, 30),
    column('targetType', 'character varying', 'YES', undefined, 60),
    column('targetId', 'integer', 'YES'),
    column('metadata', 'jsonb', 'YES'),
    column('createdAt', 'timestamp with time zone', 'NO'),
  ];
}

function column(
  name: string,
  dataType: string,
  nullable: 'YES' | 'NO',
  udtName?: string,
  length?: number,
): Record<string, unknown> {
  return {
    column_name: name,
    data_type: dataType,
    udt_name: udtName,
    is_nullable: nullable,
    character_maximum_length: length ?? null,
    column_default: name === 'auditId' ? "nextval('audit_logs_auditId_seq'::regclass)" : null,
  };
}

function matchingIndexes(): { index_name: string; columns: string[] }[] {
  return [
    { index_name: 'category_created', columns: ['category', 'createdAt'] },
    { index_name: 'actor_created', columns: ['actorId', 'createdAt'] },
    { index_name: 'target', columns: ['targetType', 'targetId'] },
  ];
}
