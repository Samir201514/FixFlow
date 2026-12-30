---
applyTo: "complaint-management-api/src/**/*.ts, complaint-management-api/test/**/*.ts"
---

# FixFlow Backend Instructions

## TypeScript and ESM

- Follow the existing strict TypeScript configuration.
- Keep `.js` extensions on relative imports.
- Add explicit parameter and return types to exported functions and public APIs where useful.
- Avoid `any`. Prefer `unknown` for untrusted values and narrow types safely.
- Follow existing interfaces, enums, and type conventions. Do not replace established enums with unions without a concrete reason.
- Avoid unnecessary abstractions, generic utilities, and unrelated refactoring.

## NestJS

- Follow existing module, controller, provider, service, guard, decorator, and dependency-injection patterns.
- Keep controllers focused on HTTP concerns and services responsible for business logic.
- Use existing DTO validation with `class-validator`, `class-transformer`, and the global `ValidationPipe`.
- Do not introduce Zod or another validation library without explicit justification.
- Use NestJS exceptions and preserve the existing global exception filter and response interceptor behavior.
- Use NestJS `Logger` or the project's existing logging approach. Avoid `console.log` in production code.
- Do not introduce React, frontend hooks, or frontend-specific patterns.

## Authentication and authorization

- Enforce authentication and authorization through the existing guards and decorators.
- Remember that `@Roles()` metadata alone does not enforce authorization; verify that the appropriate guard is applied.
- Verify resource ownership and role permissions in the relevant service/controller execution path.
- Do not expose passwords, password hashes, access tokens, refresh tokens, secrets, or sensitive session data.
- Preserve refresh-token rotation, expiration, revocation, and reuse-detection behavior when modifying authentication.

## Database and TypeORM

- Inspect the existing entities, relations, repositories, and service queries before changing persistence behavior.
- Follow existing TypeORM patterns and PostgreSQL conventions.
- Use transactions when multiple related database operations must succeed or fail together.
- Consider race conditions, uniqueness constraints, foreign keys, and query performance when relevant.
- Do not introduce Supabase-specific assumptions or RLS policies without an explicit project requirement.
- The current TypeORM configuration enables `synchronize`; do not treat it as a production-safe migration strategy.
- Discuss migrations before production-oriented schema changes.

## API behavior

- Preserve existing response-envelope and exception-response formats.
- Follow existing route naming, DTO, pagination, filtering, and status-code conventions.
- Do not invent endpoints, fields, or business rules. Inspect implementation and tests first.
- Update affected API documentation whenever routes, DTOs, validation, authentication, authorization, or response behavior changes.

## Testing and verification

- Use Vitest and the existing project test conventions. Do not use Jest APIs.
- Write or update tests for changed behavior, including relevant failure and authorization cases.
- Follow Arrange-Act-Assert where appropriate.
- Run relevant tests and checks using the existing package scripts.
- Do not impose arbitrary test-coverage targets.
- Do not claim a test, build, or lint check passed unless it was actually run.

## Scope and safety

- Inspect `git status --short`, `git diff`, and `git diff --cached` before changing files.
- Preserve all unrelated staged, unstaged, and untracked user changes.
- Make the smallest sufficient change for the requested task.
- Never delete lockfiles, reset branches, discard user changes, or remove caches as a routine build-fix strategy.
- Never expose secrets in source code, logs, API responses, documentation, or commits.

## Documentation

- Follow the documentation-maintenance requirements in the root `AGENTS.md`.
- Update every affected document in the same task.
- Treat implementation and tests as authoritative for implemented behavior.
- State which documentation files were updated, or why no documentation update was necessary.