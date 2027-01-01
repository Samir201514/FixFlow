# FixFlow Architecture

## 1. System overview

The supplied archive is a NestJS REST API backend. Its main runtime entry point is `src/main.ts`, which bootstraps `AppModule`.

```text
HTTP Client
    |
    v
NestJS application (src/main.ts)
    |
    +-- Global ValidationPipe
    +-- ResponseInterceptor
    +-- HttpExceptionFilter
    +-- RequestIdMiddleware
    +-- LoggerMiddleware
    |
    v
Feature controllers
    |
    v
Feature services
    |
    v
TypeORM repositories / entities
    |
    v
PostgreSQL
```

The diagram represents the broad application structure. Individual modules may have additional dependencies and service-level checks.

## 2. Technology

| Area | Technology in package/config |
|---|---|
| Runtime | Node.js (ESM) |
| Framework | NestJS 12 |
| Language | TypeScript |
| Database | PostgreSQL |
| ORM | TypeORM |
| Authentication | Passport JWT and `@nestjs/jwt` |
| Password hashing | bcrypt |
| DTO validation | class-validator, class-transformer, Joi |
| Image metadata parsing | image-size |
| API documentation | @nestjs/swagger |
| HTTP security headers | Helmet |
| Tests | Vitest, Supertest |
| Lint / format | Oxlint, Prettier |

See `package.json` and `src/config/env.validation.ts` for the exact dependencies and configuration.

## 3. Application bootstrap and global behavior

`src/main.ts` configures:

- Helmet security headers for HTTP responses.
- A global `ValidationPipe` with `transform: true`, `whitelist: true`, and `forbidNonWhitelisted: true`.
- `ResponseInterceptor` for successful responses.
- `HttpExceptionFilter` for exception responses.
- Swagger UI at `/api/docs`, with bearer authentication documented.
- The listening port from `PORT`.

`src/app.module.ts` configures the global ConfigModule, feature modules, PostgreSQL TypeORM connection, and request middleware.

The middleware sequence registered in `AppModule` is `RequestIdMiddleware` followed by `LoggerMiddleware` for all routes.

## 4. Feature modules

| Module | Responsibility represented by source |
|---|---|
| Auth | Registration, login, JWT profile, refresh/logout sessions, password changes, OTP-verified password resets, and account self-reactivation |
| Users | User account management |
| Complaints | Complaint submission, lookup, review, update, confirmation, reopening, and catalog-tag association |
| Complaint assignments | Assign, reassign, accept, reject, progress, resolve |
| Complaint history | Complaint status history |
| Complaint attachments | JWT-protected metadata CRUD and Multer-based local image storage; validates JPEG, PNG, and WebP structure and delegates complaint access checks to ComplaintsService |
| Categories | Complaint categories and default priority |
| Tags | Tag catalogue CRUD; associated with complaints through the direct ManyToMany relation |
| Departments | Department management |
| Staff profiles | Staff-to-department profile records |
| Notifications | User notification listing and read state |
| Feedback | Complaint feedback |
| Audit | Implemented under `src/audit/` as a `@Global()` module (`AuditModule`) registered in `AppModule`, providing `AuditService` and admin-only read endpoints (`GET /audit`, `GET /audit/:id`) |

## 5. Authentication and authorization

The project defines `USER`, `STAFF`, and `ADMIN` roles (`UserRoles`). JWT authentication (`JwtAuthGuard`) and role authorization (`RolesGuard`) are registered globally via `APP_GUARD` in `AuthModule`. Routes marked with `@Public()` bypass both guards; protected routes enforce `@Roles()` metadata globally.

## 6. Response handling

Successful controller results pass through `ResponseInterceptor`, which produces this envelope:

```json
{
  "success": true,
  "message": "Request successful",
  "data": {},
  "meta": null
}
```

The actual `message`, `data`, and `meta` values depend on the service return value.

`HttpExceptionFilter` formats errors with `success: false`, `statusCode`, `error`, `message`, `method`, `path`, `requestId`, and `timestamp`.

## 7. Configuration

Configuration is loaded from `.env` by `ConfigModule`. `.env.example` and `src/config/env.validation.ts` define the expected variables. The JWT secret variable is `JWT_SECRET_KEY` (not `JWT_SECRET`).

Authentication configuration includes `JWT_EXPIRES_IN` (default `15m`) and `REFRESH_TOKEN_TTL_DAYS` (default `7`). Refresh tokens are stored as SHA-256 hashes and use session-based rotation and revocation.

The login route and public password-reset/account-reactivation OTP routes use the existing `ThrottlerGuard` configuration (five requests per IP address per 60 seconds); the authentication service also locks accounts for 15 minutes after five incorrect passwords in a 15-minute window.

Password reset email delivery uses `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. OTP values are hashed with `OTP_HASH_SECRET`, stored in `password_reset_otps`, expire after five minutes, and are consumed after successful verification or five failed attempts. Verification issues a one-time reset token whose hash is stored in `password_reset_tokens`; the token expires after five minutes and is consumed when used to reset the password.

The Nest TypeORM configuration uses `autoLoadEntities: true` and currently enables `synchronize: true`. Migration registration and automatic migration execution are commented out in application startup, although the standalone `src/database/data-source.ts` and explicit migration scripts remain available. Synchronization is not production-safe; production deployments require a reviewed migration strategy. The existing reviewed migration upgrades an existing legacy database, and this repository does not yet include a baseline migration for a new empty database.

## 8. Testing

The package scripts include:

- `npm run test`
- `npm run test:watch`
- `npm run test:cov`
- `npm run test:e2e`

The supplied archive contains a default app controller unit test and an app e2e test. It does not demonstrate comprehensive coverage of all modules or authorization/business rules.

## 9. Architecture limitations to keep visible

- `AuditModule` records structured audit events (`AUTH`, `USER`, `COMPLAINT`, `ASSIGNMENT`, `ADMIN`) with sensitive-key sanitization. Auth, user, complaint, assignment, tag, category, and attachment workflows record important mutations through `AuditService`; ordinary public registration remains distinct from administrator user creation.
- `TagsController` enforces `@Roles(UserRoles.ADMIN)` on `POST`, `PATCH`, and `DELETE` via the global `JwtAuthGuard` and `RolesGuard`.
- `HttpExceptionFilter` maps `HttpException`, `MulterError` (`LIMIT_FILE_SIZE` -> `413`, others -> `400`), and TypeORM `QueryFailedError` (`23505` -> `409`, `23503`/`22P02`/`23502` -> `400`) without leaking internal SQL or stack traces.
- The attachment API stores JPEG, PNG, and WebP files on local disk (maximum 5 MiB) and stores their metadata plus generated storage name in PostgreSQL. `UPLOAD_DIR` selects the local directory; files are not served statically and are streamed through an authenticated attachment route.
- TypeORM schema synchronization is currently enabled and should be treated as development-only. The application startup has migration registration disabled; production schema changes require a separately reviewed migration workflow.
