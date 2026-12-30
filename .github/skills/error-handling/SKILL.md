---
name: error-handling
description: Error-handling patterns for FixFlow's NestJS and TypeScript backend. Covers NestJS exceptions, global exception handling, typed errors, async failures, retries, logging, and safe API error responses. Use when designing, reviewing, or debugging error handling.
metadata:
  origin: ECC
---

# Error Handling Patterns

Consistent, secure, and predictable error handling for the FixFlow backend.

## When to Activate

- Designing error handling for a new service or module.
- Adding or modifying API endpoints that can fail.
- Reviewing exception handling in controllers, services, or repositories.
- Implementing retries for unreliable external dependencies.
- Debugging swallowed errors, unexpected 500 responses, or cascading failures.
- Updating API error responses or user-facing error messages.

## Project Context

FixFlow uses:

- NestJS with TypeScript ESM.
- TypeORM and PostgreSQL.
- NestJS exceptions such as `BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `NotFoundException`, and `ConflictException`.
- A global exception filter and response interceptor.
- DTO validation with `class-validator` and `class-transformer`.
- Vitest for tests.
- Oxlint for linting.

Before changing error handling, inspect:

1. Root `AGENTS.md`.
2. `.github/copilot-instructions.md` and applicable instructions.
3. Existing global exception filter and response interceptor.
4. Existing controller and service error-handling patterns.
5. `docs/API_DOCUMENTATION.md` and relevant tests.

Follow the existing project response contract. Do not introduce a second, conflicting error format.

## Core Principles

1. **Fail clearly** — surface failures at the appropriate application boundary.
2. **Preserve error meaning** — distinguish validation, authentication, authorization, missing resources, conflicts, and unexpected failures.
3. **Separate user and developer messages** — return safe messages to clients and retain useful diagnostic context in server logs.
4. **Never swallow errors silently** — every `catch` block must handle, rethrow, or appropriately log the failure.
5. **Keep API errors consistent** — use the existing global exception filter and response contract.
6. **Avoid unnecessary complexity** — do not introduce custom error frameworks when NestJS exceptions already solve the problem.

## NestJS Exception Handling

### Use Built-in HTTP Exceptions

Prefer NestJS exceptions for expected API failures.

```typescript
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

if (!user) {
  throw new NotFoundException('User not found');
}

if (!isAuthorized) {
  throw new ForbiddenException('Access denied');
}

if (alreadyExists) {
  throw new ConflictException('Resource already exists');
}
```

Choose the exception that accurately represents the failure.

| Situation | Exception |
|---|---|
| Invalid request or business input | `BadRequestException` |
| Missing or invalid authentication | `UnauthorizedException` |
| Authenticated user lacks permission | `ForbiddenException` |
| Resource does not exist | `NotFoundException` |
| Duplicate or conflicting operation | `ConflictException` |
| Unexpected server failure | `InternalServerErrorException` |

Do not use a generic `BadRequestException` for every failure.

### Preserve Existing Exceptions

When catching an error, do not convert every exception into a generic 500 response.

```typescript
import { HttpException, InternalServerErrorException } from '@nestjs/common';

try {
  return await this.repository.find();
} catch (error: unknown) {
  if (error instanceof HttpException) {
    throw error;
  }

  throw new InternalServerErrorException('Unable to retrieve records');
}
```

Only catch an error when the current layer has a meaningful reason to handle it.

Do not add try/catch blocks around every service or repository call.

### Avoid Leaking Internal Errors

Never return raw database errors, stack traces, SQL statements, file paths, credentials, tokens, or internal configuration to API clients.

Use the existing global exception filter to format unexpected failures.

Do not add controller-level error formatting that bypasses the project's global exception handling.

## Typed Errors and Error Narrowing

Use `unknown` for caught errors.

```typescript
try {
  await this.someService.performOperation();
} catch (error: unknown) {
  if (error instanceof Error) {
    this.logger.error('Operation failed', error.stack);
  } else {
    this.logger.error('Operation failed with a non-Error value');
  }

  throw error;
}
```

Use `instanceof` or other appropriate type narrowing before accessing error properties.

Do not use `any` simply to avoid handling an unknown error type.

### Custom Domain Errors

Introduce custom error classes only when a domain-specific error provides meaningful value that cannot be represented clearly with existing NestJS exceptions.

A custom error must:

- Have a clear purpose and name.
- Preserve relevant error context.
- Avoid exposing internal details to API clients.
- Integrate with the existing global exception filter when it needs special HTTP handling.
- Include tests for its expected behavior.

Do not create a separate `AppError` hierarchy merely to duplicate NestJS exceptions.

## Async Error Handling

### Await Asynchronous Operations

Do not leave promises unhandled.

```typescript
// Correct
const user = await this.usersService.findById(userId);
```

Avoid fire-and-forget operations unless they have an explicit failure-handling strategy.

### Preserve Original Errors

When adding context to an error, retain the original cause where appropriate.

```typescript
try {
  await this.externalService.performOperation();
} catch (error: unknown) {
  throw new Error('External operation failed', { cause: error });
}
```

Only use this approach when the caller or global error handling can process the resulting error correctly.

Do not replace an expected HTTP exception with a generic `Error`.

### Parallel Operations

Use `Promise.all` when every operation must succeed.

Use `Promise.allSettled` when independent operations may fail separately and partial results are meaningful.

Always inspect rejected results rather than silently ignoring them.

## Retry with Exponential Backoff

Retry only operations that are safe to repeat.

Appropriate cases may include:

- Temporary network failures.
- Explicitly transient upstream service failures.
- Temporary rate limiting, when retry guidance is available.

Do not retry:

- Ordinary client errors such as 400, 401, 403, or 404.
- Validation failures.
- Authorization failures.
- Database operations that may have already committed.
- Non-idempotent operations without an idempotency mechanism.

When implementing retries:

- Set a bounded maximum attempt count.
- Use exponential backoff with jitter.
- Respect upstream retry guidance when applicable.
- Set an overall timeout or deadline.
- Log retry attempts without sensitive data.
- Avoid multiplying retries across multiple application layers.

Do not introduce a generic retry utility for a single operation unless reuse is justified.

## Database and Transaction Errors

For TypeORM and PostgreSQL operations:

- Preserve transaction boundaries.
- Use the transaction-scoped `EntityManager` for operations inside a transaction.
- Roll back failed transactions.
- Do not continue as if a transaction succeeded after an exception.
- Handle known uniqueness and constraint conflicts deliberately.
- Avoid exposing raw SQL or database error details to clients.
- Do not blindly retry transaction failures without checking whether the operation is safe to repeat.

For concurrent operations, inspect whether the failure is caused by a race condition, uniqueness constraint, or locking behavior before adding retry logic.

## Logging

Use NestJS `Logger` or the project's existing logging mechanism.

```typescript
import { Logger } from '@nestjs/common';

private readonly logger = new Logger(MyService.name);
```

Log enough information to diagnose failures:

- Operation or service context.
- Relevant non-sensitive resource identifiers.
- Error message and stack when appropriate.
- Retry attempt or external dependency context when relevant.

Never log:

- Passwords or password hashes.
- JWTs, refresh tokens, or authorization headers.
- Database credentials or secrets.
- Sensitive personal information unnecessarily.
- Full request bodies without a clear and safe reason.

Avoid logging the same exception repeatedly at every application layer.

## User-Facing Error Messages

Client-facing messages should be clear and safe.

Examples:

| Internal situation | Safe client message |
|---|---|
| Resource does not exist | The requested resource was not found. |
| Invalid input | Please check your input and try again. |
| Authentication required | Authentication is required. |
| Permission denied | You do not have permission to perform this action. |
| Conflicting operation | This operation conflicts with the current resource state. |
| Unexpected failure | An unexpected error occurred. Please try again later. |

Use the project's existing error response contract and avoid introducing a separate message-mapping system without a real requirement.

## Testing Error Handling

Use Vitest and follow existing test conventions.

Test relevant failure scenarios:

- Missing resources produce the expected HTTP exception.
- Invalid input is rejected by validation.
- Unauthenticated requests receive the expected response.
- Unauthorized operations are rejected.
- Duplicate operations produce the expected conflict response.
- Unexpected errors are handled by the global exception filter.
- Database failures do not expose internal details.
- Failed transactions do not leave partial changes.
- Retry logic stops after its configured limit.
- Errors are not silently swallowed.

Use mocks only where appropriate. Test observable behavior rather than implementation details.

## Error Handling Checklist

Before merging code that changes error handling:

- [ ] Expected failures use appropriate NestJS exceptions.
- [ ] Existing global exception handling remains consistent.
- [ ] No duplicate or conflicting error response format was introduced.
- [ ] Unexpected errors do not expose internal details.
- [ ] Caught errors are narrowed safely using `unknown`.
- [ ] Every catch block handles, rethrows, or appropriately logs the error.
- [ ] Async failures are not silently ignored.
- [ ] Retry logic is bounded and only retries safe, transient failures.
- [ ] Transaction failures preserve data integrity.
- [ ] Logs contain useful context without secrets or unnecessary personal data.
- [ ] Tests cover relevant failure scenarios.
- [ ] `docs/API_DOCUMENTATION.md` is updated if API error behavior or documented responses change.

## Anti-Patterns

Avoid:

- Catching errors and returning `null` without an explicit contract.
- Returning HTTP 200 for failed operations.
- Converting every exception into `InternalServerErrorException`.
- Returning raw database or framework errors to clients.
- Using `any` for caught errors.
- Logging and swallowing exceptions.
- Retrying every failed request.
- Retrying non-idempotent operations without protection.
- Adding unnecessary custom error hierarchies.
- Creating a second global exception handler.
- Adding React, Next.js, Express, Zod, or other unrelated framework patterns to this backend.

## Related Skills

- `nestjs-patterns`
- `backend-patterns`
- `typescript-patterns`
- `postgres-patterns`
- `database-migrations`
- `security-review`
- `tdd`
