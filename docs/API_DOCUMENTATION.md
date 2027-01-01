# FixFlow API Documentation

## 1. Base information

- Base URL: `http://localhost:3000` when running locally with the example port.
- Swagger UI: `http://localhost:3000/api/docs`.
- Authentication: JWT bearer token for protected routes. Swagger is configured with bearer authentication.
- HTTP security headers: Helmet middleware is enabled at application bootstrap.
- Request validation: global `ValidationPipe` transforms DTOs, strips unknown properties, and rejects non-whitelisted properties.

This is a controller-route inventory derived from the supplied source snapshot. It is not a substitute for the live Swagger schema or DTO definitions.

## 2. Response formats

Successful responses are wrapped by the global response interceptor:

```json
{
  "success": true,
  "message": "Request successful",
  "data": {},
  "meta": null
}
```

Error responses are formatted by the global exception filter:

```json
{
  "success": false,
  "statusCode": 400,
  "error": "BadRequestException",
  "message": "Error description",
  "method": "POST",
  "path": "/requested/path",
  "requestId": "uuid-or-null",
  "timestamp": "ISO-8601 timestamp"
}
```

The examples show the response structure; actual payloads depend on the endpoint.

## 3. Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register a USER account |
| POST | `/auth/login` | Public | Authenticate and receive access and refresh tokens |
| GET | `/auth/profile` | JWT | Retrieve authenticated user's profile |
| POST | `/auth/refresh` | Public (refresh token) | Rotate the refresh token and receive a new access token |
| POST | `/auth/logout` | JWT | Revoke the refresh-token session supplied in the request body |
| POST | `/auth/logout-all` | JWT | Revoke all refresh-token sessions for the authenticated user |
| GET | `/auth/sessions` | JWT | List active login sessions |
| DELETE | `/auth/sessions/:sessionId` | JWT | Revoke one active login session |
| POST | `/auth/change-password` | JWT | Change the authenticated user's password and revoke all refresh-token sessions |
| POST | `/auth/forgot-password` | Public, rate-limited | Request a password-reset OTP by email |
| POST | `/auth/verify-reset-otp` | Public, rate-limited | Verify a password-reset OTP and issue a short-lived reset token |
| POST | `/auth/reset-password` | Public, rate-limited | Reset the password using a verified reset token |
| POST | `/auth/reactivation/request` | Public, rate-limited | Request an email OTP for an inactive USER/STAFF account |
| POST | `/auth/reactivation/verify` | Public, rate-limited | Verify the OTP and reactivate the account |

`/auth/refresh` is `@Public()` and validates, rotates, and checks reuse/revocation of the refresh token in the request body. The logout and session routes require the normal JWT access token. `RefreshTokenDto` requires a non-empty `refreshToken` string.

`POST /auth/login` is limited to five requests per IP address per 60 seconds. Separately, five incorrect password attempts within a 15-minute window lock the account for 15 minutes. Login rate-limit responses use `429 Too Many Requests`; incorrect credentials and an active lockout return `401 Unauthorized`.

`POST /auth/change-password` requires `currentPassword` and `newPassword` in the JSON body. The current password must be correct, the account must be active, and `newPassword` must be 8-200 characters, contain uppercase and lowercase letters, a number, and a special character, and differ from the current password. A successful change updates the password and revokes every refresh-token session for the user; the response `data` value is `null`. Already-issued access tokens are not revoked and remain valid until expiration; the user must sign in again to create a new refresh-token session. Unlike password changes, a deactivated account is rejected by JWT validation on protected requests, and refresh-token rotation rejects inactive accounts.

`POST /auth/forgot-password` requires an `email` string and is limited to five requests per IP address per 60 seconds. It returns the same generic response whether the account exists or is active, and sends a five-digit OTP by email only when a reset can be created. OTPs expire after five minutes and may be resent after a 120-second cooldown. Email delivery failures invalidate only the OTP issuance associated with that email attempt and return `503 Service Unavailable`.

`POST /auth/verify-reset-otp` requires `email` and the five-digit `otp` and is limited to five requests per IP address per 60 seconds. A valid OTP is consumed and returns a `resetToken` plus `expiresIn: 300`; invalid, expired, or exhausted OTP requests return `400 Bad Request`. OTPs permit five failed verification attempts.

`POST /auth/reset-password` requires the 64-character `resetToken` from OTP verification, `newPassword`, and matching `confirmNewPassword`, and is limited to five requests per IP address per 60 seconds. The reset token expires after five minutes and can be used once. The new password must contain at least 8 characters and include uppercase, lowercase, numeric, and special characters. A successful reset changes the password and revokes all refresh-token sessions. Soft-deleted or inactive users cannot reset their password. The endpoint returns `400 Bad Request` for invalid, expired, or reused tokens, mismatched confirmation, or a password that matches the current password.

`POST /auth/reactivation/request` accepts an `email` and returns the same generic response whether the account is eligible or email delivery fails; an OTP is sent only for an inactive, non-soft-deleted USER or STAFF account. `POST /auth/reactivation/verify` accepts the email and five-digit OTP. The OTP uses the existing password-reset OTP storage, hash, five-minute expiry, 120-second resend cooldown, and five-attempt limit; both reactivation endpoints are limited to five requests per IP address per 60 seconds. A valid, unused OTP reactivates the account and consumes the OTP. Previously active refresh-token sessions are revoked, and the user must log in again. Soft-deleted accounts and ADMIN accounts cannot use self-reactivation. A successful reactivation records an `AUTH` / `ACCOUNT_REACTIVATED` event with the verified account as actor and target.

## 4. Users

All routes require JWT authentication. `RolesGuard` enforces role metadata where declared, and service-level authorization additionally enforces ownership and account-management rules.

| Method | Endpoint | Controller role/access | Purpose |
|---|---|---|---|
| POST | `/users` | ADMIN | Create STAFF or ADMIN account |
| GET | `/users/filter` | ADMIN | List/filter users |
| PATCH | `/users/:id` | No role metadata | Update a user; service receives actor context |
| DELETE | `/users/:id` | No role metadata; authenticated USER/STAFF may target self, ADMIN may target another user | Soft-delete and deactivate an account; admins cannot delete their own account |
| PATCH | `/users/:id/status` | No role metadata; authenticated USER/STAFF may target self, ADMIN may target another user | USER/STAFF can deactivate only their own account; reactivation requires the email OTP flow; ADMIN can change another account but cannot change their own |

The update, delete, and status routes have no `@Roles()` metadata in the controller. `UsersService` uses the authenticated actor injected by `@CurrentUser()` and enforces service-level authorization; request bodies cannot supply the actor identity or role.

## 5. Complaints

All routes use JWT and RolesGuard at controller level unless noted as a public role-free authenticated route.

| Method | Endpoint | Declared role | Purpose |
|---|---|---|---|
| POST | `/complaints` | ADMIN, USER | Submit complaint |
| GET | `/complaints` | ADMIN | List all complaints |
| GET | `/complaints/my` | USER | List complaints reported by current user |
| GET | `/complaints/track/:trackingCode` | Authenticated | Find complaint by tracking code |
| GET | `/complaints/:id` | Authenticated | Get one complaint |
| GET | `/complaints/:id/history` | Authenticated | Get complaint status history |
| PATCH | `/complaints/:id` | USER, ADMIN | Edit complaint |
| DELETE | `/complaints/:id` | USER, ADMIN | Soft-delete complaint |
| PATCH | `/complaints/:id/review` | ADMIN | Review complaint / set priority |
| PATCH | `/complaints/:id/confirm` | USER | Reporter confirms resolution |
| PATCH | `/complaints/:id/reopen` | USER | Reporter reopens resolved complaint |

The service layer may apply additional ownership and business checks.

Complaint creation accepts an optional `tagIds` array containing up to five unique IDs from the Tag catalogue. The selected tags are saved in the complaint transaction. Both complaint list endpoints continue to accept `tagId` as a catalogue-tag filter. Complaint detail responses preserve the `tags: [{ tagId, name }]` shape, where `tagId` is the catalogue Tag ID. Tags cannot be changed through complaint update.

## 6. Assignments

All routes use JWT and RolesGuard at controller level.

| Method | Endpoint | Declared role | Purpose |
|---|---|---|---|
| POST | `/assignments` | ADMIN | Assign complaint to staff |
| GET | `/assignments` | ADMIN | List assignments |
| GET | `/assignments/my` | STAFF | List current staff member's assignments |
| GET | `/assignments/:id` | ADMIN, STAFF | Get one assignment |
| PATCH | `/assignments/:id/reassign` | ADMIN | Reassign complaint |
| PATCH | `/assignments/:id/accept` | STAFF | Accept assignment |
| PATCH | `/assignments/:id/reject` | STAFF | Reject assignment with reason |
| PATCH | `/assignments/:id/progress` | STAFF | Add progress remark |
| PATCH | `/assignments/:id/resolve` | STAFF | Mark work as resolved |

## 7. Departments and staff profiles

| Method | Endpoint | Declared role | Purpose |
|---|---|---|---|
| POST | `/departments` | ADMIN (controller-level) | Create department |
| GET | `/departments` | ADMIN (controller-level) | List departments |
| GET | `/departments/:id` | ADMIN (controller-level) | Get department |
| PATCH | `/departments/:id` | ADMIN (controller-level) | Update department |
| DELETE | `/departments/:id` | ADMIN (controller-level) | Delete department |
| GET | `/staff-profiles` | ADMIN | List staff profiles |
| POST | `/staff-profiles` | ADMIN | Create staff profile |
| GET | `/staff-profiles/:id` | ADMIN, STAFF | Get staff profile |
| PATCH | `/staff-profiles/:id` | ADMIN | Update staff profile |

## 8. Categories and tags

| Method | Endpoint | Declared role | Purpose |
|---|---|---|---|
| POST | `/categories` | ADMIN | Create category |
| GET | `/categories` | Authenticated | List categories |
| GET | `/categories/:id` | Authenticated | Get category |
| PATCH | `/categories/:id` | ADMIN | Update category |
| DELETE | `/categories/:id` | ADMIN | Delete category |
| POST | `/tags` | ADMIN metadata only | Create tag |
| GET | `/tags` | No role metadata | List tags |
| GET | `/tags/:id` | No role metadata | Get tag |
| PATCH | `/tags/:id` | ADMIN metadata only | Update tag |
| DELETE | `/tags/:id` | ADMIN metadata only | Delete tag |

`JwtAuthGuard` and `RolesGuard` are registered globally through `APP_GUARD` in `AuthModule`. Tag listing and detail routes require JWT authentication; create, update, and delete additionally require the ADMIN role.

Tag assignment is part of complaint creation; there are no separate complaint-tag assignment, listing, or removal routes.

## 9. Attachments, notifications, and feedback

| Method | Endpoint | Declared role/access | Purpose |
|---|---|---|---|
| POST | `/complaint-attachment` | JWT; complaint reporter, currently assigned staff, or ADMIN | Create attachment metadata without uploading a binary file |
| POST | `/complaint-attachment/complaint/:complaintId/upload` | JWT; complaint reporter, currently assigned staff, or ADMIN | Upload a JPEG, PNG, or WebP image using multipart form field `file` |
| GET | `/complaint-attachment/complaint/:complaintId` | JWT; complaint reporter, currently assigned staff, or ADMIN | List attachments for a complaint |
| GET | `/complaint-attachment/:id` | JWT; complaint reporter, currently assigned staff, or ADMIN | Get attachment metadata |
| GET | `/complaint-attachment/:id/image` | JWT; complaint reporter, currently assigned staff, or ADMIN | Stream the uploaded image bytes |
| PATCH | `/complaint-attachment/:id` | JWT; uploader, complaint reporter, or ADMIN | Update metadata; uploaded-image URL and MIME type, complaint, and uploader are immutable |
| DELETE | `/complaint-attachment/:id` | JWT; uploader, complaint reporter, or ADMIN | Delete attachment metadata and its stored image |
| GET | `/notifications` | JWT | List current user's notifications |
| PATCH | `/notifications/read-all` | JWT | Mark current user's notifications as read |
| PATCH | `/notifications/:id/read` | JWT | Mark one notification as read |
| POST | `/complaints/:id/feedback` | USER | Submit complaint feedback |
| GET | `/complaints/:id/feedback` | JWT | Get feedback for a complaint |
| GET | `/feedback` | ADMIN | List feedback |

Complaint authorization reuses the complaint service rules: reporters and ADMIN users may access a complaint, while STAFF users may access a complaint only with an `ACTIVE` or `ACCEPTED` assignment. Upload accepts only JPEG, PNG, or WebP image content, with a maximum size of 5 MiB. Validation checks the declared MIME type, image dimensions, and format-specific structure (including PNG chunk checksums and image-data markers); it does not fully decode image pixels. Multer rejects oversized requests with `413 Payload Too Large`; unsupported or malformed image types return `415 Unsupported Media Type`; a missing `file` field returns `400 Bad Request`.

Metadata-only attachment `fileUrl` values may be HTTP(S) URLs or relative paths. The API stores these values but never fetches them. For uploaded-image records, `fileName` may be edited, but the generated `fileUrl` and detected `fileType` cannot be changed.

Filesystem cleanup failures are logged and surfaced as `500 Internal Server Error`. If final image cleanup fails after a successful metadata deletion, the attachment row has already been deleted and a staged file may remain on disk; the application does not currently run a background cleanup worker.

The binary response from `GET /complaint-attachment/:id/image` is streamed with the stored image MIME type and is not wrapped in the normal JSON response envelope. File paths are resolved only from the server-generated storage name; clients cannot choose storage paths.

Example upload:

```http
POST /complaint-attachment/complaint/7/upload
Authorization: Bearer <access-token>

file: <select a .jpg, .jpeg, .png, or .webp image>
```

Send this as `multipart/form-data`; clients such as Postman set the required boundary automatically.

Successful upload response (standard response envelope):

```json
{
  "success": true,
  "message": "Request successful",
  "data": {
    "attachmentId": 42,
    "complaintId": 7,
    "uploaderId": 10,
    "fileName": "evidence.png",
    "fileUrl": "/complaint-attachment/42/image",
    "fileType": "image/png",
    "storedFileName": "server-generated-uuid",
    "fileSize": 48213,
    "uploadedAt": "2026-12-30T00:00:00.000Z"
  },
  "meta": null
}
```

In Postman, send this request as **Body → form-data** with a `file` field of type **File**. Select a local image and configure a bearer access token; leave `Content-Type` unset so Postman creates the multipart boundary.

## 10. Audit

All routes require JWT authentication and `ADMIN` role (`@Roles(UserRoles.ADMIN)`).

| Method | Endpoint | Declared role | Purpose |
|---|---|---|---|
| GET | `/audit` | ADMIN | Retrieve paginated audit events (`category`, `action`, `actorId`, `targetType`, `targetId`, `from`, `to`) |
| GET | `/audit/:id` | ADMIN | Retrieve a single audit event by ID |

Audit events are recorded internally by services (auth, user management, complaints, assignments, tags, categories, and attachments) and automatically strip sensitive keys such as passwords, tokens, OTPs, and secrets from metadata. Authentication events include `ACCOUNT_REACTIVATED` under the `AUTH` category; self-service account deactivation/deletion uses the `USER` category, while administrator account-management actions use `ADMIN`. Other important actions include `USER_CREATED`, `COMPLAINT_UPDATED`, and `ASSIGNMENT_PROGRESS_UPDATED`.

## 11. DTO references

Request fields and validation rules are defined in the DTO files under each feature's `src/<feature>/dto/` directory. Check the relevant DTO and service before constructing requests or changing API behavior. Swagger at `/api/docs` is the runtime reference for the currently running application.
