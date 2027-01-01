# FixFlow Business Rules

## 1. Roles

The application defines three roles in `src/common/enums/user-roles.enum.ts`.

| Role | Responsibilities represented in the controllers |
|---|---|
| USER | Register, submit and track own complaints, confirm or reopen resolution, submit feedback |
| STAFF | View assigned work, accept/reject assignments, add progress, resolve work |
| ADMIN | Review complaints, manage assignments, users, departments, categories, and staff profiles |

Controller metadata is not sufficient by itself to enforce a role. The controller must apply `RolesGuard` (or equivalent enforcement), and service-level ownership checks should also be verified.

## 2. Complaint statuses

The complaint enum defines:

- `SUBMITTED`
- `UNDER_REVIEW`
- `ASSIGNED`
- `IN_PROGRESS`
- `RESOLVED`
- `CLOSED`
- `REJECTED`
- `REOPENED`

## 3. Explicit complaint transitions

The following matrix is taken directly from `src/complaints/utils/complaint-transition.ts`.

| Current status | Requested status | Allowed role |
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

The helper throws a conflict error when the transition is not defined and a forbidden error when the transition exists but the actor's role is not allowed.

**Important:** `REJECTED` exists in the enum but has no transition entry in this helper. Do not infer a transition into or out of `REJECTED` from the enum alone.

## 4. Assignment statuses

The assignment enum defines:

| Status | Meaning suggested by current naming |
|---|---|
| ACTIVE | Assignment has been created and is awaiting staff response |
| ACCEPTED | Staff accepted the assignment |
| REJECTED | Staff rejected the assignment |
| COMPLETED | Assignment work has been completed |
| REASSIGNED | Assignment was superseded/reassigned |

The exact state changes and side effects are implemented in `src/complaint-assignments/complaint-assignments.service.ts`; inspect that service before changing the workflow.

The assignment entity declares a partial unique index that permits at most one assignment row per complaint with status `ACTIVE` or `ACCEPTED`.

## 5. Controller-declared access rules

The route access metadata is summarized in `docs/API_DOCUMENTATION.md`. Key rules visible in the controllers include:

- Complaint submission: USER or ADMIN.
- Complaint review: ADMIN.
- Complaint assignment and reassignment: ADMIN.
- Assignment acceptance, rejection, progress, and resolution: STAFF.
- Reporter confirmation and reopening: USER.
- Department management: ADMIN at controller level.
- Category creation, update, and deletion: ADMIN.
- Staff profile creation and update: ADMIN.
- User account status: USER/STAFF may deactivate only their own account through the authenticated status endpoint. Self-reactivation requires the account's email OTP flow and is unavailable to ADMIN or soft-deleted accounts. ADMIN may change another account's status but cannot change their own account status.
- Feedback submission: USER; feedback listing: ADMIN.
- Complaint tags: complaint creation accepts up to five unique IDs from the Tag catalogue and saves their associations in the same transaction. The complaint update DTO excludes `tagIds`; separate post-creation tag assignment/removal routes are not provided.

Some endpoints rely on service-level authorization/ownership checks or have no role metadata. Always inspect both controller guards and service logic.

## 6. Security-sensitive implementation observations

These observations apply to the supplied ZIP snapshot:

1. `TagsController` declares `@Roles(UserRoles.ADMIN)` on mutation routes, which is enforced globally by `JwtAuthGuard` and `RolesGuard` registered via `APP_GUARD` in `AuthModule`.
2. `AuditController` is restricted to `ADMIN` (`@Roles(UserRoles.ADMIN)`) and exposes read-only endpoints (`GET /audit`, `GET /audit/:id`).
3. `PATCH /users/:id` has no `@Roles()` metadata in `UsersController`; `UsersService.updateUser` enforces that non-admins can only update their own profile, cannot change `role` or `isActive`, and cannot change `password` through `PATCH /users/:id` (they must use `/auth/change-password`). `DELETE /users/:id` and `PATCH /users/:id/status` have no role metadata: USER/STAFF may only delete or deactivate their own account, while ADMIN may operate on other users and cannot delete or change the status of their own account. Self-reactivation is available only through `/auth/reactivation/request` and `/auth/reactivation/verify`, which verify the account owner's email OTP; ADMIN and soft-deleted accounts are ineligible. Deletion locks the target account, checks for ACTIVE or ACCEPTED assignments, and atomically clears department-head references, deactivates the account, and soft-deletes it. Assignment creation locks the same account while validating eligibility, preventing a new active assignment from racing with account deletion. The authenticated actor comes from JWT request context; the client cannot select the actor ID or role.
4. The attachment API requires JWT authentication. Upload and read operations use the existing complaint access rules: reporter, ADMIN, or STAFF with an `ACTIVE` or `ACCEPTED` assignment. Rejected, reassigned, and completed assignments do not grant current access. Update/delete operations also require the actor to pass the complaint access check first; after that, only the uploader, complaint reporter, or ADMIN may manage the attachment. Assigned staff cannot manage another user's attachment. Metadata-only attachment creation remains available. Uploaded-image records allow display-name changes, but their generated image URL and detected MIME type are immutable. Metadata-only URLs may be HTTP(S) URLs or relative paths and are never fetched by the backend.
5. The global validation pipe rejects non-whitelisted DTO properties. Preserve this behavior when adding endpoints.
6. Authenticated users can change their own password through `/auth/change-password`. The current password must match, the new password must satisfy the DTO's complexity and length rules, and it must differ from the current password. A successful password change revokes all refresh-token sessions owned by that user.
7. Public password recovery uses three requests: `/auth/forgot-password` sends a five-digit OTP only for an active account but returns a generic response for unknown or inactive accounts; `/auth/verify-reset-otp` validates and consumes the OTP, returning a reset token valid for five minutes; `/auth/reset-password` consumes that token to update the password. A soft-deleted or inactive user cannot reset a password. Account self-reactivation uses `/auth/reactivation/request` and `/auth/reactivation/verify`; it sends an OTP only to an inactive, non-soft-deleted USER/STAFF account, returns a generic request response, and reuses the existing OTP storage, five-minute expiry, 120-second resend cooldown, and five-attempt limit. Successful reactivation consumes the OTP, revokes prior refresh-token sessions, records `ACCOUNT_REACTIVATED` in the `AUTH` category with the verified user as actor and target, and requires a fresh login. ADMIN and soft-deleted accounts cannot self-reactivate.
8. The login endpoint and all public OTP-related password-reset and account-reactivation endpoints allow five requests per IP address per 60 seconds. Independently, five incorrect password attempts within a 15-minute window lock the account for 15 minutes.
9. Audit events cover administrator-created users, complaint updates and deletions/status changes, assignment operations/progress, and auth/account changes. Self-reactivation is an `AUTH` / `ACCOUNT_REACTIVATED` event; self-service account deactivation/deletion uses the `USER` category, while administrator account-management actions use `ADMIN`. Ordinary public registration is not recorded as an administrator-created `USER_CREATED` event.

## 7. Rules for future changes

- Enforce both role permissions and resource ownership.
- Validate every state transition against the transition helper and relevant service logic.
- Keep assignment concurrency constraints intact.
- Record complaint status changes in history where the current workflow expects it.
- Ensure users can only access their own private complaint/notification/feedback data unless an explicit staff/admin rule permits broader access.
- Do not treat the existence of a status, DTO, module, or route as proof that its full business process is implemented.
- Update this document whenever the transition map, roles, ownership policy, or workflow changes.
