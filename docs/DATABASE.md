# FixFlow Database Documentation

## 1. Database technology and configuration

The application uses PostgreSQL through TypeORM (`@nestjs/typeorm`, `typeorm`, and `pg`). Connection settings are loaded from `.env` through `ConfigModule`.

Required database variables in the supplied `.env.example` / validation schema:

- `DB_TYPE` (valid value: `postgres`)
- `DB_HOST`
- `DB_PORT` (default `5432`)
- `DB_USERNAME`
- `DB_PASSWORD`
- `DB_DATABASE`

The current application uses `autoLoadEntities: true` and `synchronize: true`. A standalone TypeORM DataSource and explicit `migration:show`, `migration:run`, and `migration:revert` scripts are configured, but migration registration and automatic migration execution are disabled in the application startup shown in this snapshot. Schema synchronization is suitable only for local/development use and is not a production-safe migration strategy.

## 2. Main entities

The following entities are present in the source snapshot.

| Entity / table | Main purpose | Key relationships visible in entity |
|---|---|---|
| User | Accounts and roles | One-to-one StaffProfile; one-to-many Complaints, Notifications, and RefreshTokens |
| RefreshToken (`refresh_tokens`) | Rotating refresh-token sessions | Many belong to one User; stores session ID, token hash, expiry, use/revoke timestamps, and optional user agent |
| PasswordResetOtp (`password_reset_otps`) | Password-reset OTP state | One-to-one with User; stores an OTP hash, expiry, resend cooldown, failed attempts, and used timestamp |
| PasswordResetToken (`password_reset_tokens`) | One-time password-reset authorization after OTP verification | One-to-one with User; stores a token hash, expiry, and used timestamp |
| Department (`departments`) | Organizational department | Optional department head User; many StaffProfiles and Categories |
| StaffProfile | Staff employment/profile record | One User; belongs to one Department; many ComplaintAssignments |
| Category | Complaint classification and default priority | Belongs to Department; many Complaints |
| Complaint (`complaints`) | Main reported issue | Belongs to reporter User and Category; has assignments, history, tags, attachments, notifications, optional feedback |
| ComplaintAssignment (`complaint_assignments`) | Staff assignment lifecycle | Belongs to Complaint, StaffProfile, and assigning User |
| ComplaintHistory (`complaint_history`) | Complaint status history | Belongs to Complaint and changed-by User |
| ComplaintAttachment (`complaint_attachments`) | Attachment metadata and image storage reference | Belongs to Complaint and uploader User |
| Complaint–Tag junction (`complaint_tags`) | Catalog tag associations | Many-to-many junction between Complaint and Tag; keyed by `complaintId` and `tagId` |
| Tag | Tag catalogue | Many-to-many relationship with Complaints |
| Notification | User notification and read state | Belongs to User; optionally references Complaint |
| Feedback | Feedback for a complaint | One-to-one Complaint relationship |
| Audit (`audit_logs`) | Persistent audit event log | Stores `auditId`, `category` (`AuditCategory`), `action`, `actorId`, `actorRole`, `targetType`, `targetId`, `metadata` (`jsonb`), and `createdAt` |

### Complaint attachment persistence

`complaint_attachments` stores `complaintId`, `uploader_id`, the original `fileName`, `fileUrl`, nullable `fileType`, nullable `stored_file_name`, nullable `fileSize`, and `uploadedAt`. The stored filename is a server-generated UUID, not a path. Metadata-only records continue to use null for `stored_file_name` and `fileSize`; uploaded images store their actual MIME type and byte size. The binary file remains on local disk, not in PostgreSQL. Deleting a complaint cascades to its attachment rows. Deleting an uploader is restricted while their attachment rows exist.

Indexes cover `complaintId` and `uploaderId` so complaint and uploader filtered reads can be queried efficiently. The current application has TypeORM synchronization enabled, while migration registration is commented out in startup. Deployments must still use a separately reviewed migration strategy for production; do not rely on synchronization for schema changes. Local files are not managed by a database migration.

## 3. Relationship overview

```text
Department
  |-- StaffProfile -- User
  |       |             +-- PasswordResetOtp
  |       |             +-- PasswordResetToken
  |       |
  |       +-- ComplaintAssignment -- Complaint -- User (reporter)
  |                                  |   |
  |                                  |   +-- Category -- Department
  |                                  |   +-- ComplaintHistory
  |                                  |   +-- ComplaintAttachment
  |                                  |   +-- complaint_tags (junction) -- Tag
  |                                  |   +-- Notification
  |                                  |   +-- Feedback
  |
  +-- Category
```

This is a conceptual summary, not a generated ER diagram. Consult the entity decorators for exact join-column names and delete behavior.

## 4. Important columns and constraints

### Complaint
The `complaints` entity includes:

- `complaintId`
- `reporterId`
- unique `trackingCode`
- `categoryId`
- `title`, `description`, `location`
- `priority` enum
- `status` enum (default `SUBMITTED`)
- `createdAt`, `updatedAt`, optional `resolvedAt`, soft-delete `deletedAt`

Indexes are declared for `(reporterId, status)`, `(status, priority)`, and `categoryId`.

### Complaint assignment
The `complaint_assignments` entity stores complaint, staff profile, assigning user, assignment status, notes/rejection/resolution text, and assignment lifecycle timestamps.

A partial unique index named `uq_one_active_assignment` is declared on `complaintId` for rows whose status is `ACTIVE` or `ACCEPTED`.

### Complaint history
The `complaint_history` entity stores the complaint, actor, old/new status, optional remarks, and change timestamp. An index is declared on `(complaintId, changedAt)`.

### Complaint–Tag junction
`complaint_tags` is the owning Complaint–Tag ManyToMany junction table. It contains `complaintId` and `tagId` with a composite primary key and cascading foreign keys to `complaints` and `tags`; the composite key supports complaint-side lookup and an explicit index supports Tag-side lookup. Complaint creation resolves catalog `tagIds` inside its transaction; filters and complaint detail read this relation directly. Tag assignment is not mutable through the complaint update endpoint.

The migration `1798588800000-DirectComplaintTagManyToMany` runs in one transaction, backs up legacy association rows in `complaint_tags_legacy_backup`, matches names to catalog tags case-insensitively, creates catalog tags for unmatched names, and deduplicates identical complaint–tag pairs. The backup remains until an operator verifies the migration. Ambiguous case-insensitive catalog matches or an unexpected legacy schema cause the migration to fail instead of discarding data.

Rollback reconstructs the legacy association schema from the recovery copy and current junction rows. It preserves current relationships, restores original legacy names where their relationships remain, and includes relationships created after migration using current catalog names. Rollback is a manual operation; do not remove the recovery table before verification.

### User
The User entity stores name, unique email, password, phone, role, active state, timestamps, and soft-delete timestamp. The password column is marked `select: false` and `@Exclude()` in the supplied entity. Keep password material out of API responses.

## 5. Enums

### User roles
`USER`, `STAFF`, `ADMIN`

### Complaint priorities
`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`

### Complaint statuses
`SUBMITTED`, `UNDER_REVIEW`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `REJECTED`, `REOPENED`

### Assignment statuses
`ACTIVE`, `ACCEPTED`, `REJECTED`, `COMPLETED`, `REASSIGNED`

The canonical enum definitions are in `src/common/enums/`, `src/complaints/enums/`, and `src/complaint-assignments/enums/`.

## 6. Schema limitations and verification

- `AuditLog` (`audit_logs`) defines `@Entity('audit_logs')` with indexes on `(category, createdAt)`, `(actorId, createdAt)`, and `(targetType, targetId)`.
- The legacy `complaint_tags` schema used an association-row ID and copied `tagName`; the live migration source table must match that reviewed shape.
- `synchronize: true` is currently configured in `src/app.module.ts`. The standalone TypeORM DataSource contains explicit migrations, but application startup does not enable migration execution. The synchronization setting remains development-oriented and must be replaced with a controlled migration workflow for production.
- This document describes entity metadata, not a live database inspection. Actual deployed schema may differ.
- This repository has no baseline migration for creating all tables in a new empty database; the added migration upgrades an existing legacy schema only.
- The standalone DataSource registers `1798588800000-DirectComplaintTagManyToMany`, `1800000000000-CreateAuditLogs`, and `1800000001000-AddQueryIndexes`.
- `1800000000000-CreateAuditLogs` creates the `audit_logs` table, `audit_logs_category_enum`, and audit indexes. It must be run against databases that do not already have this table before production deployment.
- The Audit migration adopts an existing matching table and enum without recreating or deleting data. If only the enum exists, it creates the table using the existing enum. If the table exists without the enum, or if the table/enum schema differs from the entity, it fails with an actionable error and makes no data-destructive changes.
- `1800000001000-AddQueryIndexes` adds indexes for staff-profile department lookups, complaint-assignment lookup/listing, and complaint attachment listing. The new `(complaintId, uploadedAt)` index supports the ordered attachment list; the existing attachment-only `complaintId` index is retained because no live plan or usage evidence is available to justify removing it.
- The same index migration adds unique expression indexes on `LOWER(name)` for tags and departments, and on `(department_id, LOWER(name))` for categories. Before creating them it checks for existing case-insensitive duplicates and aborts without changing rows if any exist. The existing case-sensitive unique constraints remain in place; they are redundant for uniqueness once the expression indexes exist, but are retained for compatibility and rollback safety.
- The new index migration uses ordinary transactional `CREATE INDEX`, consistent with the standalone DataSource's `migrationsTransactionMode: 'all'`. Schedule it for a maintenance window: index construction may block writes on the affected tables. It leaves existing indexes intact. The migration has not been applied to any database as part of this work.
- The added indexes are represented in entity metadata with explicit names. The three audit index names also match their migration names. The case-insensitive expression indexes use `synchronize: false` metadata because TypeORM cannot create their expressions; the migration is their sole creator.
- The migration intentionally does not use `IF NOT EXISTS`: a same-name index collision must be inspected rather than silently adopted, since rollback must only remove indexes created by this migration. Apply the migration before deploying code whose entity metadata can create these indexes through synchronization. Production migrations are not fully controlled until synchronization is disabled for production and the full schema has a reviewed migration baseline.
- The migration tests use a mocked `QueryRunner`; this repository has no dedicated PostgreSQL test database configuration. PostgreSQL execution plans, index sizes, and usage statistics remain unverified.
