---
name: typescript-patterns
description: TypeScript patterns for strict, type-safe, maintainable FixFlow backend code. Covers type design, narrowing, generics, async correctness, error handling, module boundaries, and TypeScript ESM. Use when writing, reviewing, or refactoring TypeScript code.
metadata:
  origin: ECC
---

# TypeScript Development Patterns

TypeScript patterns for building robust, type-safe, and maintainable backend applications.

The guiding principle is to make the type system prove as much as possible about the program instead of bypassing it with unsafe casts or broad types.

## When to Activate

- Writing or reviewing TypeScript code.
- Refactoring code to remove unsafe `any` usage.
- Designing interfaces, unions, generics, or module boundaries.
- Debugging TypeScript errors.
- Working with asynchronous operations and error handling.
- Changing TypeScript configuration.
- Reviewing API inputs, service contracts, and database-related types.

## Project Context

FixFlow uses:

- NestJS with TypeScript ESM.
- TypeORM and PostgreSQL.
- `class-validator` and `class-transformer` for DTO validation.
- Vitest for testing.
- Oxlint for linting.

Before changing TypeScript code:

1. Read `AGENTS.md` and `.github/copilot-instructions.md`.
2. Inspect the relevant source files and their callers.
3. Check the existing `tsconfig` files and package scripts.
4. Follow existing naming, typing, and import conventions.

**ESM requirement:** Preserve `.js` extensions in relative TypeScript imports where required by the project's configuration.

Do not introduce a new coding style or compiler configuration without a demonstrated need.

## Core Principles

### 1. Strict Typing

Strict TypeScript checking should be maintained.

- Preserve the existing `strict` compiler configuration.
- Avoid weakening compiler options to silence errors.
- Inspect the current configuration before suggesting additional strictness flags.
- Fix the underlying type problem instead of hiding it with casts.

Options such as `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `noImplicitOverride` can improve safety, but do not enable them blindly in an existing project.

### 2. Avoid Unsafe `any`

`any` disables type checking. Prefer `unknown` when the input type is not known, then narrow it safely.

Bad:

\`\`\`typescript
function parseInput(value: any) {
  return value.user.name;
}
\`\`\`

Better:

\`\`\`typescript
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getUserName(value: unknown): string {
  if (!isRecord(value)) {
    throw new TypeError('Expected an object');
  }

  const user = value['user'];

  if (!isRecord(user) || typeof user['name'] !== 'string') {
    throw new TypeError('Invalid user data');
  }

  return user['name'];
}
\`\`\`

Use `any` only when an external library or unavoidable boundary requires it. Keep its scope small and document the reason.

### 3. Explicit Public Contracts, Inferred Local Variables

Give exported functions and important service boundaries explicit parameter and return types.

Bad:

\`\`\`typescript
export function formatUser(user) {
  return user.name;
}
\`\`\`

Better:

\`\`\`typescript
interface User {
  name: string;
}

export function formatUser(user: User): string {
  return user.name;
}
\`\`\`

Let TypeScript infer straightforward local variables rather than adding unnecessary annotations everywhere.

### 4. Type Design

Choose types according to the shape and behavior of the data.

- Use interfaces for object contracts that may be extended.
- Use type aliases for unions, intersections, and utility types.
- Use discriminated unions for states with different possible outcomes.
- Use generics when the output type depends on the input type.
- Use explicit option types for functions with multiple configuration parameters.
- Prefer simple, readable types over unnecessarily complex type-level programming.

Example:

\`\`\`typescript
type OperationResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

function getMessage<T>(result: OperationResult<T>): string {
  if (result.success) {
    return 'Operation completed';
  }

  return result.error;
}
\`\`\`

Do not introduce a generic `Result` abstraction throughout FixFlow when existing NestJS exception handling is more appropriate.

### 5. Narrowing and Runtime Safety

Validate untrusted data at system boundaries.

Examples of boundaries:

- HTTP request bodies and parameters.
- External API responses.
- Environment variables.
- Files and message payloads.
- Database values that may be nullable.

Use type predicates and explicit checks instead of assuming a value has the expected shape.

\`\`\`typescript
function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => typeof item === 'string')
  );
}
\`\`\`

For HTTP input, use FixFlow's existing DTO validation with `class-validator` and the global `ValidationPipe`. Do not introduce Zod or another validation framework unnecessarily.

Remember that TypeScript types disappear at runtime. A type annotation does not validate incoming data.

### 6. Readonly and Mutation

Use `readonly` when a function should not modify an input collection.

\`\`\`typescript
interface LineItem {
  amount: number;
}

function calculateTotal(items: readonly LineItem[]): number {
  return items.reduce((total, item) => total + item.amount, 0);
}
\`\`\`

Prefer clear immutable updates where appropriate.

Do not add defensive copies everywhere when the existing code does not need them.

## Error Handling

### 1. Handle Errors at the Appropriate Boundary

Avoid wrapping every function in unnecessary `try/catch` blocks.

- Use NestJS exceptions for expected HTTP failures.
- Let unexpected failures propagate to the existing global exception filter.
- Catch errors when the current layer can meaningfully recover, translate, or add useful context.
- Never silently swallow errors.

Example:

\`\`\`typescript
async function findUser(id: string): Promise<User> {
  const user = await this.userRepository.findOne({
    where: { id },
  });

  if (!user) {
    throw new NotFoundException('User not found');
  }

  return user;
}
\`\`\`

Follow the actual entity and repository types in the project when implementing similar code.

### 2. Treat Caught Errors as Unknown

Do not assume a caught value is an `Error`.

\`\`\`typescript
try {
  await performOperation();
} catch (error: unknown) {
  if (error instanceof Error) {
    this.logger.error(error.message);
  } else {
    this.logger.error('An unknown error occurred');
  }

  throw error;
}
\`\`\`

Follow existing logging and exception-handling conventions. Never log passwords, tokens, secrets, or sensitive user data.

### 3. Preserve Error Context

When creating a new error to add context, preserve the original cause where appropriate.

\`\`\`typescript
try {
  await performOperation();
} catch (error: unknown) {
  throw new Error('Operation failed', { cause: error });
}
\`\`\`

Do not replace useful original error information with a vague message.

### 4. Avoid Silent Failure

Avoid:

- Empty `catch` blocks.
- Returning success after a failed operation.
- Ignoring rejected promises.
- Converting unexpected failures into empty arrays or objects without justification.
- Logging an error and continuing when the operation must fail.

## Async Patterns

### 1. Use async/await Consistently

Prefer async/await for readable asynchronous control flow.

\`\`\`typescript
async function getUser(id: string): Promise<User> {
  const user = await this.userService.findById(id);
  return user;
}
\`\`\`

Avoid unnecessary nested `.then()` and `.catch()` chains.

### 2. Choose Promise.all or Promise.allSettled Deliberately

Use `Promise.all` when all independent operations must succeed.

\`\`\`typescript
const [user, complaints] = await Promise.all([
  this.userService.findById(userId),
  this.complaintService.findByUserId(userId),
]);
\`\`\`

Use `Promise.allSettled` when partial results are acceptable and individual failures need separate handling.

Do not use concurrent execution for operations that depend on each other's results or require sequential consistency.

### 3. Avoid Unbounded Concurrency

Do not launch hundreds of database or external API operations simultaneously without considering resource limits.

- Respect database connection-pool limits.
- Use pagination for large datasets.
- Apply controlled concurrency where necessary.
- Prefer bulk database operations when they fit the use case.

Do not introduce a concurrency library for a small operation that can be handled with existing project capabilities.

### 4. Handle Cancellation and Timeouts

For long-running external operations, consider timeouts and cancellation where supported.

Use `AbortSignal` when the underlying API supports it.

Do not add custom timeout wrappers without checking whether the underlying operation can actually be cancelled.

## Null and Undefined Discipline

Handle nullable and optional values explicitly.

\`\`\`typescript
function findUser(id: string): User | undefined {
  return users.get(id);
}

const user = findUser('user-1');

if (user === undefined) {
  throw new NotFoundException('User not found');
}
\`\`\`

Rules:

- Distinguish `null` from `undefined` when the contract requires it.
- Avoid unsafe non-null assertions.
- Do not use optional chaining to hide invalid states.
- Avoid truthiness checks when `0`, `false`, or an empty string are valid values.
- Respect nullable database columns and TypeORM entity definitions.

## Module Boundaries and Imports

### 1. Keep Module Responsibilities Clear

- Keep feature-specific types close to their owning feature.
- Avoid importing implementation details from unrelated modules.
- Use existing NestJS module exports and dependency injection.
- Avoid circular dependencies.
- Keep shared types in established shared locations when genuinely needed.

Do not reorganize the project into a new domain/application/infrastructure architecture merely to follow a generic example.

### 2. Prefer Named Exports

Follow the existing project convention and prefer explicit named exports for shared code.

Avoid unnecessary barrel files and deep re-export chains.

### 3. Preserve TypeScript ESM Imports

FixFlow uses TypeScript ESM conventions.

Example:

\`\`\`typescript
import { UsersService } from '../users/users.service.js';
import type { User } from '../users/types/user.type.js';
\`\`\`

Use `import type` for types when appropriate and consistent with the existing configuration.

Do not remove `.js` extensions from relative imports.

## Dependencies and Build

### 1. Avoid Unnecessary Dependencies

Prefer built-in JavaScript and TypeScript features when sufficient.

Before adding a package:

1. Check whether the project already has an equivalent dependency.
2. Check whether the built-in platform APIs are sufficient.
3. Consider maintenance, security, and compatibility.
4. Explain why the dependency is necessary.

### 2. Respect Existing Compiler Configuration

Before changing `tsconfig`:

- Inspect the actual configuration and inherited configurations.
- Understand the effect on the existing source code.
- Avoid changing module or module-resolution settings without necessity.
- Do not weaken strictness to hide errors.

### 3. Verify Through Existing Scripts

Run commands from `complaint-management-api/`.

\`\`\`bash
npm run build
npm run lint
npm test
\`\`\`

For additional test coverage:

\`\`\`bash
npm run test:cov
\`\`\`

Do not assume that `npx tsc --noEmit` is the project's supported type-check command. Check the TypeScript configuration and build setup first.

Do not introduce ESLint or Prettier commands unless those tools are actually configured in the project.

## Performance and Readability

- Prefer simple types over clever type-level constructions.
- Avoid repeated expensive computations when a clear cache is justified.
- Avoid unnecessary object copying in frequently executed code.
- Avoid unbounded asynchronous operations.
- Use pagination for potentially large database results.
- Keep abstractions proportional to the problem.
- Optimize only after identifying a meaningful performance concern.

Type-level complexity can make code harder to maintain even when it has no runtime cost.

## Type Testing

Use Vitest for runtime tests and type-related assertions supported by the installed version.

- Test public function contracts when type behavior is important.
- Use TypeScript's `satisfies` operator when checking object shapes without unnecessarily widening literal types.
- Prefer compile-time checking over runtime tests for purely static type guarantees.
- Do not introduce another test framework for type tests without a clear need.

## Anti-Patterns to Avoid

- **Using `any` as a shortcut:** prefer `unknown` and safe narrowing.
- **Unnecessary type assertions:** never use `as` to pretend an unchecked value is safe.
- **Non-null assertions:** prove the value exists instead.
- **Broad catch blocks:** catch only where the failure can be handled meaningfully.
- **Silent catches:** never hide failures.
- **Unnecessary Promise concurrency:** preserve ordering and transaction requirements.
- **Unbounded operations:** respect database and external-service capacity.
- **Duplicated types:** reuse the existing contract when appropriate.
- **Overengineering:** avoid unnecessary generics, utility types, abstractions, and dependencies.
- **Compiler weakening:** do not disable strict checks to make an error disappear.
- **Incorrect ESM imports:** preserve `.js` extensions in relative imports.
- **Introducing Zod or Jest:** use the project's existing validation and testing tools.

## Implementation Checklist

Before completing a TypeScript change:

- [ ] Types accurately represent the data.
- [ ] Public function contracts are explicit where useful.
- [ ] Unsafe `any` and unchecked casts are avoided.
- [ ] Nullable and optional values are handled correctly.
- [ ] Async operations handle failures and concurrency appropriately.
- [ ] Imports follow TypeScript ESM conventions.
- [ ] Existing module boundaries are respected.
- [ ] No unnecessary dependencies or compiler changes were introduced.
- [ ] Build, lint, and relevant tests are verified.
- [ ] Relevant documentation is updated when behavior or contracts change.

Prefer boring, explicit, maintainable TypeScript over clever abstractions or unnecessary type complexity.

## Related Skills

- `nestjs-patterns` — NestJS architecture and backend implementation.
- `backend-patterns` — general backend architecture.
- `postgres-patterns` — PostgreSQL and database patterns.
- `security-review` — security review and vulnerability detection.
- `tdd-workflow` — test-driven development.