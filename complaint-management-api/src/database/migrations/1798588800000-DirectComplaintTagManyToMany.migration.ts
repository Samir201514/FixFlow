import type { MigrationInterface, QueryRunner, Table } from 'typeorm';

const LEGACY_BACKUP_TABLE = 'complaint_tags_legacy_backup';

export class DirectComplaintTagManyToMany1798588800000
  implements MigrationInterface
{
  name = 'DirectComplaintTagManyToMany1798588800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await this.assertLegacySchema(queryRunner);
    if (await queryRunner.hasTable(LEGACY_BACKUP_TABLE)) {
      throw new Error(
        `Refusing to overwrite existing ${LEGACY_BACKUP_TABLE} recovery table`,
      );
    }

    await queryRunner.query(
      'LOCK TABLE "tags" IN SHARE ROW EXCLUSIVE MODE',
    );
    await queryRunner.query(
      'LOCK TABLE "complaint_tags" IN ACCESS EXCLUSIVE MODE',
    );

    const ambiguousNames = await queryRunner.query(`
      SELECT LOWER(ct."tagName") AS "normalizedName"
      FROM "complaint_tags" ct
      INNER JOIN "tags" t ON LOWER(t."name") = LOWER(ct."tagName")
      GROUP BY LOWER(ct."tagName")
      HAVING COUNT(DISTINCT t."tagId") > 1
      LIMIT 1
    `);
    if (ambiguousNames.length > 0) {
      throw new Error(
        'Cannot migrate complaint tags: a legacy name matches multiple catalog tags case-insensitively',
      );
    }

    const orphanComplaints = await queryRunner.query(`
      SELECT ct."complaintId"
      FROM "complaint_tags" ct
      LEFT JOIN "complaints" c ON c."complaintId" = ct."complaintId"
      WHERE c."complaintId" IS NULL
      LIMIT 1
    `);
    if (orphanComplaints.length > 0) {
      throw new Error(
        'Cannot migrate complaint tags: a legacy association references a missing complaint',
      );
    }

    await queryRunner.query(`
      WITH legacy_names AS (
        SELECT MIN("tagName") AS "name"
        FROM "complaint_tags"
        GROUP BY LOWER("tagName")
      )
      INSERT INTO "tags" ("name", "description", "createdAt")
      SELECT legacy_names."name", NULL, CURRENT_TIMESTAMP
      FROM legacy_names
      WHERE NOT EXISTS (
        SELECT 1
        FROM "tags" t
        WHERE LOWER(t."name") = LOWER(legacy_names."name")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "${LEGACY_BACKUP_TABLE}" AS
      SELECT
        ct."tagId" AS "legacyTagId",
        ct."complaintId",
        ct."tagName",
        t."tagId" AS "resolvedTagId"
      FROM "complaint_tags" ct
      INNER JOIN "tags" t ON LOWER(t."name") = LOWER(ct."tagName")
    `);

    const unresolvedAssociations = await queryRunner.query(`
      SELECT ct."tagId"
      FROM "complaint_tags" ct
      LEFT JOIN "tags" t ON LOWER(t."name") = LOWER(ct."tagName")
      WHERE t."tagId" IS NULL
      LIMIT 1
    `);
    if (unresolvedAssociations.length > 0) {
      throw new Error(
        'Cannot migrate complaint tags: a legacy name could not be mapped to a catalog tag',
      );
    }

    const [backupCounts] = await queryRunner.query(`
      SELECT
        (SELECT COUNT(*) FROM "complaint_tags") AS "sourceCount",
        (SELECT COUNT(*) FROM "${LEGACY_BACKUP_TABLE}") AS "backupCount"
    `);
    if (Number(backupCounts?.sourceCount) !== Number(backupCounts?.backupCount)) {
      throw new Error(
        'Cannot migrate complaint tags: the recovery copy does not contain every legacy row',
      );
    }

    await queryRunner.query('DROP TABLE "complaint_tags"');
    await queryRunner.query(`
      CREATE TABLE "complaint_tags" (
        "complaintId" integer NOT NULL,
        "tagId" integer NOT NULL,
        CONSTRAINT "PK_complaint_tags" PRIMARY KEY ("complaintId", "tagId"),
        CONSTRAINT "FK_complaint_tags_complaintId"
          FOREIGN KEY ("complaintId")
          REFERENCES "complaints" ("complaintId")
          ON DELETE CASCADE,
        CONSTRAINT "FK_complaint_tags_tagId"
          FOREIGN KEY ("tagId")
          REFERENCES "tags" ("tagId")
          ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_complaint_tags_tagId" ON "complaint_tags" ("tagId")',
    );
    await queryRunner.query(`
      INSERT INTO "complaint_tags" ("complaintId", "tagId")
      SELECT DISTINCT "complaintId", "resolvedTagId"
      FROM "${LEGACY_BACKUP_TABLE}"
    `);

    const [relationshipCounts] = await queryRunner.query(`
      SELECT
        (
          SELECT COUNT(*)
          FROM (
            SELECT DISTINCT "complaintId", "resolvedTagId"
            FROM "${LEGACY_BACKUP_TABLE}"
          ) mapped
        ) AS "expectedCount",
        (SELECT COUNT(*) FROM "complaint_tags") AS "actualCount"
    `);
    if (
      Number(relationshipCounts?.expectedCount) !==
      Number(relationshipCounts?.actualCount)
    ) {
      throw new Error(
        'Cannot migrate complaint tags: migrated relationship count does not match the mapped source',
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable(LEGACY_BACKUP_TABLE))) {
      throw new Error(
        `Cannot roll back complaint tags: ${LEGACY_BACKUP_TABLE} is missing`,
      );
    }
    if (!(await queryRunner.hasTable('complaint_tags'))) {
      throw new Error(
        'Cannot roll back complaint tags: the ManyToMany table is missing',
      );
    }

    await queryRunner.query(
      'LOCK TABLE "complaint_tags" IN ACCESS EXCLUSIVE MODE',
    );
    await queryRunner.query(
      'ALTER TABLE "complaint_tags" RENAME TO "complaint_tags_rollback_data"',
    );
    await queryRunner.query(`
      CREATE TABLE "complaint_tags" (
        "tagId" SERIAL NOT NULL,
        "complaintId" integer NOT NULL,
        "tagName" character varying(50) NOT NULL,
        CONSTRAINT "PK_complaint_tags_legacy" PRIMARY KEY ("tagId"),
        CONSTRAINT "FK_complaint_tags_legacy_complaintId"
          FOREIGN KEY ("complaintId")
          REFERENCES "complaints" ("complaintId")
          ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_complaint_tags_legacy_complaintId" ON "complaint_tags" ("complaintId")',
    );
    await queryRunner.query(`
      INSERT INTO "complaint_tags" ("tagId", "complaintId", "tagName")
      SELECT
        MIN(legacy."legacyTagId"),
        legacy."complaintId",
        MIN(legacy."tagName")
      FROM "${LEGACY_BACKUP_TABLE}" legacy
      INNER JOIN "complaint_tags_rollback_data" current
        ON current."complaintId" = legacy."complaintId"
        AND current."tagId" = legacy."resolvedTagId"
      GROUP BY legacy."complaintId", legacy."resolvedTagId"
    `);
    await queryRunner.query(`
      INSERT INTO "complaint_tags" ("complaintId", "tagName")
      SELECT current."complaintId", t."name"
      FROM "complaint_tags_rollback_data" current
      INNER JOIN "tags" t ON t."tagId" = current."tagId"
      WHERE NOT EXISTS (
        SELECT 1
        FROM "${LEGACY_BACKUP_TABLE}" legacy
        WHERE legacy."complaintId" = current."complaintId"
          AND legacy."resolvedTagId" = current."tagId"
      )
    `);
    await queryRunner.query(`
      SELECT setval(
        pg_get_serial_sequence('"complaint_tags"', 'tagId'),
        COALESCE((SELECT MAX("tagId") FROM "complaint_tags"), 1),
        EXISTS(SELECT 1 FROM "complaint_tags")
      )
    `);
    await queryRunner.query('DROP TABLE "complaint_tags_rollback_data"');
    await queryRunner.query(`DROP TABLE "${LEGACY_BACKUP_TABLE}"`);
  }

  private async assertLegacySchema(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('complaint_tags'))) {
      throw new Error('Cannot migrate complaint tags: legacy table is missing');
    }
    if (!(await queryRunner.hasTable('complaints'))) {
      throw new Error('Cannot migrate complaint tags: complaints table is missing');
    }
    const table = await queryRunner.getTable('complaint_tags');
    if (!table || !this.hasExpectedLegacyShape(table)) {
      throw new Error(
        'Cannot migrate complaint tags: complaint_tags schema differs from the reviewed legacy shape',
      );
    }
    const tagsTable = await queryRunner.getTable('tags');
    if (!tagsTable?.findColumnByName('tagId') || !tagsTable.findColumnByName('name')) {
      throw new Error(
        'Cannot migrate complaint tags: tags table is missing required columns',
      );
    }
  }

  private hasExpectedLegacyShape(table: Table): boolean {
    const columnNames = table.columns.map((column) => column.name).sort();
    const expectedColumnNames = ['complaintId', 'tagId', 'tagName'];
    const idColumn = table.findColumnByName('tagId');
    const complaintIdColumn = table.findColumnByName('complaintId');
    const tagNameColumn = table.findColumnByName('tagName');
    const complaintForeignKey = table.foreignKeys.find(
      (foreignKey) =>
        foreignKey.columnNames.length === 1 &&
        foreignKey.columnNames[0] === 'complaintId' &&
        foreignKey.referencedTableName === 'complaints' &&
        foreignKey.referencedColumnNames[0] === 'complaintId' &&
        foreignKey.onDelete?.toUpperCase() === 'CASCADE',
    );
    const complaintIndex = table.indices.find(
      (index) =>
        index.columnNames.length === 1 &&
        index.columnNames[0] === 'complaintId' &&
        !index.isUnique,
    );

    return (
      columnNames.length === expectedColumnNames.length &&
      columnNames.every((name, index) => name === expectedColumnNames[index]) &&
      table.primaryColumns.length === 1 &&
      table.primaryColumns[0].name === 'tagId' &&
      idColumn?.type === 'integer' &&
      idColumn.isGenerated &&
      complaintIdColumn?.type === 'integer' &&
      !complaintIdColumn.isNullable &&
      tagNameColumn?.type === 'character varying' &&
      tagNameColumn.length === '50' &&
      !tagNameColumn.isNullable &&
      table.foreignKeys.length === 1 &&
      complaintForeignKey !== undefined &&
      complaintIndex !== undefined
    );
  }
}
