---
name: nestjs-patterns
description: NestJS architecture and implementation patterns for FixFlow. Use when building or reviewing modules, controllers, providers, DTOs, guards, interceptors, exception filters, configuration, TypeORM persistence, or backend tests.
metadata:
  origin: ECC
---

# NestJS Development Patterns

Production-quality NestJS patterns adapted for the FixFlow complaint management backend.

## When to Activate

- Building or modifying NestJS modules, controllers, and providers.
- Adding or changing DTO validation, guards, decorators, interceptors, or exception filters.
- Implementing authentication, authorization, and user-related functionality.
- Working with TypeORM entities, repositories, queries, or transactions.
- Configuring environment variables and database connections.
- Writing or reviewing unit and integration tests.

## Project Context

Before making changes:

1. Read the root `AGENTS.md`.
2. Read `.github/copilot-instructions.md`.
3. Read applicable files under `.github/instructions/`.
4. Inspect the existing implementation in `complaint-management-api/src/`.
5. Check relevant tests and documentation before changing behavior.

Follow the existing project architecture. Do not introduce a new architecture or reorganize modules just to match examples in this skill.

Important FixFlow conventions:

- NestJS with TypeScript ESM.
- TypeORM with PostgreSQL.
- DTO validation using `class-validator` and `class-transformer`.
- Vitest for testing.
- Oxlint for linting.
- JWT-based authentication.
- Existing global response interceptor and exception filter.
- Existing environment validation.
- Existing documentation under `docs/`.

Relative TypeScript imports must use `.js` extensions where required by the project's ESM configuration.

## Project Structure

Use the existing feature-based structure under:

`complaint-management-api/src/`

Feature modules generally contain their own controllers, services, DTOs, entities, and module definitions where appropriate.

Shared functionality belongs in the existing common and configuration areas.

Rules:

- Keep feature-specific code within its existing feature.
- Keep shared guards, decorators, filters, and interceptors in the established shared locations.
- Keep DTOs close to the feature that owns them.
- Follow existing naming and folder conventions.
- Avoid creating duplicate services, repositories, or shared abstractions.

## Bootstrap and Global Validation

Inspect `main.ts` before changing application bootstrap behavior.

FixFlow already has global request validation and response/error handling conventions.

- Reuse the existing global `ValidationPipe`.
- Preserve configured whitelist, transformation, and unknown-property handling.
- Do not add route-level validation configuration unnecessarily.
- Do not register duplicate global interceptors or exception filters.
- Ensure tests reflect the actual application configuration where practical.

Do not replace existing bootstrap configuration with a generic example without understanding its effects.

## Modules, Controllers, and Providers

Use NestJS modules to organize feature dependencies.

- Controllers should handle HTTP concerns and delegate business logic.
- Services should contain business rules and coordinate operations.
- Providers should be registered in the appropriate module.
- Export providers only when other modules genuinely need them.
- Avoid circular dependencies and unnecessary `forwardRef()` usage.
- Follow existing dependency injection patterns.

Do not move business logic into controllers or introduce repository abstractions without a clear benefit.

## DTOs and Validation

Use `class-validator` and `class-transformer` consistently with existing DTOs.

- Validate all externally supplied request data.
- Use appropriate decorators for strings, numbers, enums, arrays, optional fields, and nested objects.
- Use transformation only when it is necessary and consistent with the global validation configuration.
- Avoid accepting fields that the caller should not control.
- Use dedicated DTOs for different operations when their permissions or accepted fields differ.
- Do not expose sensitive entity properties in API responses.

Never return password hashes, refresh-token hashes, JWT secrets, or other sensitive internal fields.

Do not introduce Zod or another validation library when the existing DTO approach is sufficient.

## Authentication, Authorization, and Request Context

Follow the existing authentication implementation.

- Use the project's JWT authentication guard and existing user request types.
- Use existing role decorators and ensure the appropriate RolesGuard is applied.
- A `@Roles()` decorator alone does not enforce authorization.
- Perform resource-specific authorization in the service layer.
- Do not trust user IDs, ownership, or organization information supplied by request bodies when they should come from the authenticated context.
- Use explicit types for authenticated request objects.
- Preserve existing refresh-token hashing, rotation, revocation, expiry, and reuse-detection behavior when modifying authentication.

Never bypass authentication or authorization to make an endpoint easier to implement.

## Exception Handling

Use NestJS framework exceptions for expected HTTP errors.

Follow FixFlow's existing global exception filter and response format.

- Use appropriate exceptions such as `BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `NotFoundException`, and `ConflictException`.
- Do not return arbitrary error objects directly from controllers.
- Do not expose stack traces, SQL errors, secrets, or internal implementation details to clients.
- Avoid swallowing errors or returning success after failed operations.
- Preserve useful error context for server-side diagnosis.

Do not create another global exception filter unless there is a demonstrated requirement.

## Configuration and Environment Variables

Follow the existing configuration and environment-validation implementation.

- Validate required environment variables during application startup.
- Access configuration through the established configuration service or typed configuration helpers.
- Never hardcode credentials, tokens, database URLs, or secrets.
- Update `.env.example` when adding or changing environment variables.
- Do not commit real `.env` files or secret values.
- Keep environment-specific behavior centralized.

Do not introduce a separate configuration system unnecessarily.

## TypeORM and PostgreSQL Persistence

Follow existing TypeORM entities, repositories, and data-access patterns.

- Use entity relationships and column types consistent with the existing schema.
- Avoid unnecessary queries and N+1 query patterns.
- Select only the data needed when appropriate.
- Use parameterized query mechanisms; never concatenate untrusted input into SQL.
- Use transactions for workflows that require multiple writes to succeed or fail together.
- Handle concurrent updates and uniqueness conflicts deliberately.
- Preserve database constraints and existing relationships.
- Do not expose ORM entities directly when doing so could reveal internal fields.

Important project consideration:

TypeORM `synchronize` is enabled in the current setup and is not production-safe. Do not treat it as a production migration strategy. Review the existing database configuration and migration approach before changing schema-related behavior.

For schema changes, update the relevant database documentation and follow the project's migration requirements.

## Testing

Use Vitest, following existing test conventions.

Available backend scripts include:

- `npm run build`
- `npm run lint`
- `npm test`
- `npm run test:cov`
- `npm run test:e2e`

Run commands from `complaint-management-api/`.

Testing principles:

- Test providers and business logic independently.
- Mock dependencies at the appropriate boundaries.
- Test authentication and authorization behavior.
- Test DTO validation and relevant HTTP error responses.
- Test important database interactions and transaction behavior.
- Include regression tests for fixed defects.
- Use Arrange-Act-Assert structure where appropriate.
- Use descriptive test names that explain expected behavior.

Do not introduce Jest-specific APIs or configuration into this Vitest project.

## Documentation

Keep documentation synchronized with implementation changes.

Relevant documentation:

- API routes, DTOs, and authentication: `docs/API_DOCUMENTATION.md`
- Database schema and relationships: `docs/DATABASE.md`
- Business behavior and constraints: `docs/BUSINESS_RULES.md`
- Architecture and module responsibilities: `docs/ARCHITECTURE.md`
- Project scope: `PRD.md`

Update only the documentation affected by the change. Do not invent implemented behavior that is not supported by the source code.

## Production and Security Considerations

- Validate all external input.
- Enforce authentication and authorization at the correct boundaries.
- Protect sensitive user and authentication data.
- Avoid insecure defaults and hardcoded secrets.
- Handle unexpected failures centrally.
- Use transactions for multi-step operations requiring atomicity.
- Consider rate limiting and audit logging where relevant to the endpoint.
- Avoid logging passwords, tokens, credentials, or sensitive personal information.
- Do not introduce background-processing infrastructure unless the feature requires it.

## Implementation Checklist

Before completing a NestJS change:

- [ ] Existing project patterns were inspected.
- [ ] Controllers remain thin and services own business logic.
- [ ] DTO validation follows the established approach.
- [ ] Authentication and authorization are enforced correctly.
- [ ] TypeORM operations preserve data integrity.
- [ ] Errors follow the existing response format.
- [ ] Tests cover the changed behavior.
- [ ] Relevant documentation is updated.
- [ ] Build and applicable tests are verified.
- [ ] Unrelated user changes remain untouched.

Prefer the smallest correct change that fits FixFlow's existing architecture.