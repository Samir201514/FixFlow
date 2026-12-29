---
name: build-fix
description: Diagnose and fix FixFlow build errors, TypeScript errors, failing tests, and CI issues
disable-model-invocation: true
---

# Build Error Resolution

Diagnose errors systematically. Fix root causes instead of hiding symptoms or weakening checks.

## 1. Capture the Full Error

Identify:
- Complete error message and stack trace.
- File and line number.
- Command that failed.
- Relevant environment or dependency information.

Do not assume the last error line identifies the root cause.

## 2. Inspect Before Fixing

- Read `AGENTS.md` and applicable nested instructions.
- Inspect the affected source files and related implementations.
- Check `package.json`, lockfile, TypeScript configuration, and test configuration when relevant.
- Inspect `git status --short`, `git diff`, and `git diff --cached`.
- Preserve unrelated user changes.

## 3. Categorize the Error

| Category | Common signals |
|---|---|
| TypeScript | Type incompatibility, missing properties |
| Import/module | Cannot find module, missing export |
| ESM | Incorrect import extension, module resolution |
| NestJS | Dependency injection, module registration |
| Database | TypeORM query, entity, relation, connection errors |
| Validation | DTO or ValidationPipe errors |
| Test | Vitest assertion or mock failures |
| Dependency | Package or version conflicts |
| Environment | Missing variables, ENOENT, command not found |
| Lint | ESLint or formatting errors |

## 4. Fix the Root Cause

- Fix incorrect types instead of using unnecessary `any` or unsafe casts.
- Preserve `.js` extensions in relative ESM imports.
- Verify exports and module registration before changing imports.
- Check NestJS providers and module imports/exports for DI failures.
- Inspect entity definitions and queries before changing database behavior.
- Fix incorrect tests only when the test itself contradicts the intended behavior.
- Do not weaken validation or authorization to make tests pass.
- Do not add lint suppressions unless genuinely necessary and explained.
- Do not delete lockfiles or `node_modules` as a first step.
- Do not add or upgrade dependencies without justification.

## 5. Verify the Fix

Run the relevant existing commands, such as:

- The failing Vitest test.
- The relevant test suite.
- TypeScript/build checks.
- Lint checks, if configured.

Use actual package scripts from `package.json`; do not invent commands.

Confirm that:
- The original error is resolved.
- No new errors were introduced.
- Existing related tests still pass.

## 6. Documentation

Update every affected Markdown document according to `docs/DOCUMENTATION_MAINTENANCE.md`.

## Rules

- Never use `--no-verify` to bypass checks.
- Never use `@ts-ignore` merely to silence errors.
- Never remove tests to hide failures.
- Never expose secrets in logs or reports.
- Never overwrite unrelated user changes.
- Explain any check that could not be executed.

## Final Report

Include:
- Root cause.
- Files changed.
- Fix applied.
- Commands executed and results.
- Documentation updated.
- Remaining issues or limitations.
