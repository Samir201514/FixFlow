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

The current TypeORM configuration uses `autoLoadEntities: true` and `synchronize: true`. Automatic schema synchronization is not a production migration strategy. Use reviewed database migrations for production schema changes.

## 2. Main entities

The following entities are present in the source snapshot.

| Entity / table | Main purpose | Key relationships visible in entity |
|---|---|---|
| User | Accounts and roles | One-to-one StaffProfile; one-to-many Complaints, Notifications, and RefreshTokens |
| RefreshToken (`refresh_tokens`) | Rotating refresh-token sessions | Many belong to one User; stores session ID, token hash, expiry, use/revoke timestamps, and optional user agent |
| Department (`departments`) | Organizational department | Optional department head User; many StaffProfiles and Categories |
| StaffProfile | Staff employment/profile record | One User; belongs to one Department; many ComplaintAssignments |
| Category | Complaint classification and default priority | Belongs to Department; many Complaints |
| Complaint (`complaints`) | Main reported issue | Belongs to reporter User and Category; has assignments, history, tags, attachments, notifications, optional feedback |
| ComplaintAssignment (`complaint_assignments`) | Staff assignment lifecycle | Belongs to Complaint, StaffProfile, and assigning User |
| ComplaintHistory (`complaint_history`) | Complaint status history | Belongs to Complaint and changed-by User |
| ComplaintAttachment (`complaint_attachments`) | Attachment metadata and image storage reference | Belongs to Complaint and uploader User |
| ComplaintTag (`complaint_tags`) | Tag association on a complaint | Belongs to Complaint; stores `tagName` |
| Tag | Tag catalogue | Has complaint-tag relations in entity mapping |
| Notification | User notification and read state | Belongs to User; optionally references Complaint |
| Feedback | Feedback for a complaint | One-to-one Complaint relationship |
| Audit | Intended audit record | Empty class in this snapshot; no mapped table fields are defined |

### Complaint attachment persistence

`complaint_attachments` stores `complaintId`, `uploader_id`, the original `fileName`, `fileUrl`, nullable `fileType`, nullable `stored_file_name`, nullable `fileSize`, and `uploadedAt`. The stored filename is a server-generated UUID, not a path. Metadata-only records continue to use null for `stored_file_name` and `fileSize`; uploaded images store their actual MIME type and byte size. The binary file remains on local disk, not in PostgreSQL. Deleting a complaint cascades to its attachment rows. Deleting an uploader is restricted while their attachment rows exist.

Indexes cover `complaintId` and `uploaderId` so complaint and uploader filtered reads can be queried efficiently. Adding the two nullable metadata columns changes the entity schema; the development TypeORM configuration uses `synchronize: true`, but production deployments must apply a reviewed database migration before disabling synchronization. Local files are not managed by a database migration.

## 3. Relationship overview

```text
Department
  |-- StaffProfile -- User
  |       |
  |       +-- ComplaintAssignment -- Complaint -- User (reporter)
  |                                  |   |
  |                                  |   +-- Category -- Department
  |                                  |   +-- ComplaintHistory
  |                                  |   +-- ComplaintAttachment
  |                                  |   +-- ComplaintTag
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

- The audit entity is currently `export class Audit {}` and does not define a TypeORM `@Entity` or columns.
- `ComplaintTag` stores a `tagName` string and has a complaint relation; do not assume it is a conventional foreign-key join to the Tag catalogue without checking service logic.
- The `Tag` entity's relation mapping should be reviewed alongside `ComplaintTag` before changing tag persistence.
- TypeORM `synchronize: true` is enabled in `src/app.module.ts`. It may create or alter schema automatically based on entity metadata; it should not be used as the production migration process.
- This document describes entity metadata, not a live database inspection. Actual deployed schema may differ.
