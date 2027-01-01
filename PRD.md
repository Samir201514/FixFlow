# FixFlow — Product Requirements Document

## 1. Product overview

**FixFlow** is a complaint and issue-resolution management REST API. It is intended to provide a structured workflow for submitting complaints, reviewing and prioritizing them, assigning work to staff, tracking progress, recording resolution, and collecting reporter feedback.

The supplied project contains the backend application only. A frontend and deployment manifests are not included. The repository does include local Postman collection resources and a Postman workspace-sync workflow; these do not by themselves guarantee a configured external workspace or a complete test run.

## 2. Users and roles

The backend defines three roles:

- **USER** — submits and tracks complaints and can confirm or reopen a resolution.
- **STAFF** — handles assigned complaints, records progress, and resolves work.
- **ADMIN** — manages operational data and complaint review/assignment workflows.

The role enum is defined in `src/common/enums/user-roles.enum.ts`. Actual access control is endpoint-specific; see `docs/API_DOCUMENTATION.md` and `docs/BUSINESS_RULES.md`.

## 3. Product capabilities

The source tree contains modules for:

- Authentication and user management
- Complaints, complaint status history, assignments, and complaint tags
- Categories, tags, departments, and staff profiles
- Complaint attachments
- Notifications
- Feedback
- An audit module scaffold

The existence of a module does not prove that every associated workflow is complete. Current implementation notes and gaps are documented in the supporting documents.

## 4. Main complaint workflow

The complaint status enum defines:

`SUBMITTED`, `UNDER_REVIEW`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `REJECTED`, and `REOPENED`.

The explicit transition/role rules currently implemented in `src/complaints/utils/complaint-transition.ts` are:

| From | To | Allowed role |
|---|---|---|
| SUBMITTED | UNDER_REVIEW | ADMIN |
| UNDER_REVIEW | ASSIGNED | ADMIN |
| ASSIGNED | ASSIGNED | ADMIN |
| ASSIGNED | IN_PROGRESS | STAFF |
| ASSIGNED | UNDER_REVIEW | STAFF |
| IN_PROGRESS | ASSIGNED | ADMIN |
| IN_PROGRESS | RESOLVED | STAFF |
| RESOLVED | CLOSED | USER |
| RESOLVED | REOPENED | USER |
| REOPENED | UNDER_REVIEW | ADMIN |

`REJECTED` is present in the enum, but no transition involving it is defined in this transition map. Do not infer an allowed transition that is not listed.

## 5. Assignment workflow

The assignment status enum defines:

`ACTIVE`, `ACCEPTED`, `REJECTED`, `COMPLETED`, and `REASSIGNED`.

The assignment entity includes complaint, staff profile, assigning user, notes/reason fields, and assignment/response/completion/unassignment timestamps. A partial unique index is declared for one assignment per complaint whose status is `ACTIVE` or `ACCEPTED`.

## 6. Technical requirements reflected in the supplied backend

- NestJS with TypeScript and ESM
- PostgreSQL through TypeORM
- JWT-based authentication
- Role metadata and guards
- DTO validation through `class-validator` / `class-transformer`
- Swagger UI at `/api/docs`
- Global success response interceptor and exception filter
- Request ID and request logging middleware
- Vitest-based test scripts

See `docs/ARCHITECTURE.md` for the current technical design and `docs/DATABASE.md` for entity relationships.

## 7. API expectations

The controllers expose endpoints for authentication, users, complaints, assignments, departments, staff profiles, categories, tags, notifications, feedback, and complaint attachments. Complaint tags are catalog associations selected during complaint creation; separate complaint-tag routes are not exposed. Attachment support includes authenticated metadata operations and local image uploads for JPEG, PNG, and WebP (up to 5 MiB); the audit controller exposes CRUD-shaped routes, but its service and entity are scaffolds rather than a functioning persistent audit implementation.

The implemented authentication workflow includes login, refresh-token rotation, logout, session listing/revocation, authenticated password changes, and public password recovery: request a five-digit emailed OTP, verify it to receive a five-minute one-time reset token, then reset the password with that token. Password changes and successful resets revoke all refresh-token sessions for the user. Login also has per-IP throttling and failed-password account lockout.

The route inventory and declared controller-level access rules are maintained in `docs/API_DOCUMENTATION.md`.

## 8. Non-functional and security expectations

- Validate and whitelist incoming DTO properties.
- Require JWT authentication and role authorization for protected operations.
- Enforce ownership and access rules in service logic, not only in client behavior.
- Never return password data or secrets.
- Use database migrations for controlled production schema changes.
- Keep logs useful without exposing credentials or sensitive payloads.
- Test authentication, authorization, ownership, status transitions, assignment concurrency, and error responses.

These are requirements and review expectations; they should not be read as confirmation that every item is fully implemented in the supplied snapshot.

## 9. Current known implementation gaps / verification items

The following are directly observable in the supplied archive:

1. TypeORM synchronization is currently enabled in application startup, while migration registration is disabled. This is a development-oriented configuration, not a production-safe migration strategy. The repository has a manual upgrade migration for the legacy complaint-tag table but does not yet contain a baseline migration for a new empty database.
2. `src/audit/entities/audit.entity.ts` exports an empty class, and `src/audit/audit.service.ts` returns placeholder strings. The audit CRUD routes are not a completed persistent audit feature.
3. `src/tag/tag.controller.ts` has `@Roles()` metadata but does not apply `JwtAuthGuard` or `RolesGuard` at controller level. Metadata alone does not enforce the declared roles.
4. Complaint images are stored on local disk, so multiple application instances do not share files unless they use a shared mounted upload directory. There is no cloud object-storage integration or automatic cleanup for files orphaned by external filesystem changes.
5. The supplied tests include default app-controller coverage, an e2e app test, and focused AuthService login-security cases. The repository does not establish comprehensive tests for all business workflows or the JWT strategy.
6. The `REJECTED` complaint status has no transition entry in the current transition utility.

Re-check these items against source before changing this document; they may be addressed in later project versions.

## 10. Out of scope for this repository snapshot

The repository does not contain a frontend application, frontend-specific requirements, or deployment manifests. A local Postman collection and sync workflow are present, but a configured external workspace and full endpoint coverage are **Not verified**.
