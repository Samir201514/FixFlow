import type { MigrationInterface, QueryRunner } from 'typeorm';

const TABLE_NAME = 'audit_logs';
const ENUM_NAME = 'audit_logs_category_enum';

const EXPECTED_ENUM_VALUES = ['AUTH', 'USER', 'COMPLAINT', 'ASSIGNMENT', 'ADMIN'];

export class CreateAuditLogs1800000000000 implements MigrationInterface {
  name = 'CreateAuditLogs1800000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable(TABLE_NAME);
    const enumExists = await this.enumExists(queryRunner);

    if (tableExists) {
      if (!enumExists) {
        throw new Error(
          'Cannot adopt audit_logs: table exists but audit_logs_category_enum is missing. Restore or manually reconcile the enum; audit data was not changed.',
        );
      }
      await this.validateEnum(queryRunner);
      await this.validateTable(queryRunner);
      return;
    }

    if (enumExists) {
      await this.validateEnum(queryRunner);
    } else {
      await queryRunner.query(`
        CREATE TYPE "${ENUM_NAME}" AS ENUM (
          'AUTH',
          'USER',
          'COMPLAINT',
          'ASSIGNMENT',
          'ADMIN'
        )
      `);
    }

    await queryRunner.query(`
      CREATE TABLE "${TABLE_NAME}" (
        "auditId" SERIAL NOT NULL,
        "category" "${ENUM_NAME}" NOT NULL,
        "action" character varying(100) NOT NULL,
        "actorId" integer,
        "actorRole" character varying(30),
        "targetType" character varying(60),
        "targetId" integer,
        "metadata" jsonb,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_logs" PRIMARY KEY ("auditId")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_audit_category_created" ON "audit_logs" ("category", "createdAt")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_audit_actor_created" ON "audit_logs" ("actorId", "createdAt")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_audit_target" ON "audit_logs" ("targetType", "targetId")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable(TABLE_NAME)) {
      throw new Error(
        'Cannot roll back 1800000000000-CreateAuditLogs: audit_logs may contain Audit data. Data-preserving rollback is intentionally refused; remove the migration record or repair the schema only through a separately reviewed forward migration.',
      );
    }
  }

  private async enumExists(queryRunner: QueryRunner): Promise<boolean> {
    const rows = await queryRunner.query(
      `
        SELECT EXISTS (
          SELECT 1
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = $1
            AND n.nspname = current_schema()
            AND t.typtype = 'e'
        ) AS exists
      `,
      [ENUM_NAME],
    );
    return rows.length > 0 && rows[0].exists === true;
  }

  private async validateEnum(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(
      `
        SELECT e.enumlabel
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = $1
          AND n.nspname = current_schema()
        ORDER BY e.enumsortorder
      `,
      [ENUM_NAME],
    );
    const values = rows.map((row: { enumlabel: string }) => row.enumlabel);
    if (
      values.length !== EXPECTED_ENUM_VALUES.length ||
      values.some((value: string, index: number) => value !== EXPECTED_ENUM_VALUES[index])
    ) {
      throw new Error(
        `Cannot adopt audit_logs_category_enum: enum values differ from the expected values (${EXPECTED_ENUM_VALUES.join(', ')}). Audit data was not changed.`,
      );
    }
  }

  private async validateTable(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(
      `
        SELECT
          column_name,
          data_type,
          udt_name,
          is_nullable,
          character_maximum_length,
          column_default
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = $1
        ORDER BY ordinal_position
      `,
      [TABLE_NAME],
    );

    const columns: Map<string, Record<string, unknown>> = new Map(
      rows.map((row: Record<string, unknown>) => [
        String(row.column_name),
        row,
      ]),
    );
    const expectedColumns = [
      'auditId',
      'category',
      'action',
      'actorId',
      'actorRole',
      'targetType',
      'targetId',
      'metadata',
      'createdAt',
    ];
    if (
      columns.size !== expectedColumns.length ||
      expectedColumns.some((name) => !columns.has(name))
    ) {
      throw new Error(
        'Cannot adopt audit_logs: table columns differ from the expected Audit entity schema. Audit data was not changed.',
      );
    }

    this.requireColumn(columns, 'auditId', 'integer', 'NO');
    this.requireColumn(columns, 'category', 'USER-DEFINED', 'NO', ENUM_NAME);
    this.requireColumn(columns, 'action', 'character varying', 'NO', undefined, 100);
    this.requireColumn(columns, 'actorId', 'integer', 'YES');
    this.requireColumn(columns, 'actorRole', 'character varying', 'YES', undefined, 30);
    this.requireColumn(columns, 'targetType', 'character varying', 'YES', undefined, 60);
    this.requireColumn(columns, 'targetId', 'integer', 'YES');
    this.requireColumn(columns, 'metadata', 'jsonb', 'YES');
    this.requireColumn(columns, 'createdAt', 'timestamp with time zone', 'NO');

    const auditIdDefaultValue =
      columns.get('auditId')?.column_default;
    const auditIdDefault =
      typeof auditIdDefaultValue === 'string' ? auditIdDefaultValue : '';
    if (!auditIdDefault.includes('nextval')) {
      throw new Error(
        'Cannot adopt audit_logs: auditId is not a PostgreSQL serial/identity primary key matching the Audit entity. Audit data was not changed.',
      );
    }

    const primaryKeys = await queryRunner.query(
      `
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        WHERE tc.table_schema = current_schema()
          AND tc.table_name = $1
          AND tc.constraint_type = 'PRIMARY KEY'
      `,
      [TABLE_NAME],
    );
    if (
      primaryKeys.length !== 1 ||
      primaryKeys[0].column_name !== 'auditId'
    ) {
      throw new Error(
        'Cannot adopt audit_logs: primary key differs from the expected auditId primary key. Audit data was not changed.',
      );
    }

    const indexes = await queryRunner.query(
      `
        SELECT i.relname AS index_name,
               array_agg(a.attname ORDER BY k.ordinality) AS columns
        FROM pg_index ix
        JOIN pg_class t ON t.oid = ix.indrelid
        JOIN pg_class i ON i.oid = ix.indexrelid
        CROSS JOIN LATERAL unnest(ix.indkey::smallint[]) WITH ORDINALITY k(attnum, ordinality)
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
        WHERE t.relname = $1
          AND t.relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())
          AND NOT ix.indisprimary
        GROUP BY i.relname
      `,
      [TABLE_NAME],
    );
    const indexColumns = new Set(
      indexes.map((index: { columns: string[] }) =>
        Array.isArray(index.columns) ? index.columns.join(',') : '',
      ),
    );
    for (const expected of [
      'category,createdAt',
      'actorId,createdAt',
      'targetType,targetId',
    ]) {
      if (!indexColumns.has(expected)) {
        throw new Error(
          `Cannot adopt audit_logs: missing expected index on ${expected}. Audit data was not changed.`,
        );
      }
    }
  }

  private requireColumn(
    columns: Map<string, Record<string, unknown>>,
    name: string,
    dataType: string,
    nullable: 'YES' | 'NO',
    udtName?: string,
    length?: number,
  ): void {
    const column = columns.get(name);
    if (!column) {
      throw new Error(`Cannot adopt audit_logs: missing column ${name}.`);
    }
    if (
      column.data_type !== dataType ||
      column.is_nullable !== nullable ||
      (udtName !== undefined && column.udt_name !== udtName) ||
      (length !== undefined && Number(column.character_maximum_length) !== length)
    ) {
      throw new Error(
        `Cannot adopt audit_logs: column ${name} differs from the expected entity schema. Audit data was not changed.`,
      );
    }
  }
}
