import type { MigrationInterface, QueryRunner } from 'typeorm';
const NEW_INDEXES = [
  'IDX_staff_profiles_department_id',
  'IDX_complaint_assignments_complaint_id',
  'IDX_complaint_assignments_staff_assigned',
  'IDX_complaint_attachments_complaint_uploaded',
  'UQ_tags_name_ci',
  'UQ_departments_name_ci',
  'UQ_categories_department_name_ci',
];

export class AddQueryIndexes1800000001000 implements MigrationInterface {
  name = 'AddQueryIndexes1800000001000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await this.assertNoCaseInsensitiveDuplicates(
      queryRunner,
      `
        SELECT LOWER("name") AS "normalizedName"
        FROM "tags"
        GROUP BY LOWER("name")
        HAVING COUNT(*) > 1
        LIMIT 1
      `,
      'tags',
    );
    await this.assertNoCaseInsensitiveDuplicates(
      queryRunner,
      `
        SELECT LOWER("name") AS "normalizedName"
        FROM "departments"
        GROUP BY LOWER("name")
        HAVING COUNT(*) > 1
        LIMIT 1
      `,
      'departments',
    );
    await this.assertNoCaseInsensitiveDuplicates(
      queryRunner,
      `
        SELECT "department_id", LOWER("name") AS "normalizedName"
        FROM "categories"
        GROUP BY "department_id", LOWER("name")
        HAVING COUNT(*) > 1
        LIMIT 1
      `,
      'categories within the same department',
    );

    await queryRunner.query(
      'CREATE INDEX "IDX_staff_profiles_department_id" ON "staff_profiles" ("department_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_complaint_assignments_complaint_id" ON "complaint_assignments" ("complaint_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_complaint_assignments_staff_assigned" ON "complaint_assignments" ("staff_profile_id", "assignedAt", "assignmentId")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_complaint_attachments_complaint_uploaded" ON "complaint_attachments" ("complaintId", "uploadedAt")',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "UQ_tags_name_ci" ON "tags" (LOWER("name"))',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "UQ_departments_name_ci" ON "departments" (LOWER("name"))',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "UQ_categories_department_name_ci" ON "categories" ("department_id", LOWER("name"))',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const indexName of [...NEW_INDEXES].reverse()) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${indexName}"`);
    }
  }

  private async assertNoCaseInsensitiveDuplicates(
    queryRunner: QueryRunner,
    sql: string,
    label: string,
  ): Promise<void> {
    const duplicates: unknown[] = await queryRunner.query(sql);
    if (duplicates.length > 0) {
      throw new Error(
        `Cannot add case-insensitive unique index: duplicate names exist in ${label}. Resolve them without data loss, then rerun the migration.`,
      );
    }
  }

}
