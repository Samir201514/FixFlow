---
name: refactor
description: Safely refactor FixFlow code while preserving existing behavior
disable-model-invocation: true
---

# Safe Refactoring

Improve code quality, readability, and maintainability without changing existing behavior or breaking API compatibility.

## 1. Understand Before Refactoring

- Read `AGENTS.md` and applicable nested instructions.
- Read relevant documentation under `docs/`.
- Inspect the affected modules, services, controllers, DTOs, entities, and tests.
- Understand existing dependencies and data flow.
- Inspect `git status --short`, `git diff`, and `git diff --cached`.
- Preserve all unrelated user changes.

## 2. Establish the Baseline

Before making changes:

- Identify the exact code that needs refactoring.
- Run relevant existing tests.
- Run available build and type checks when appropriate.
- Record existing failures separately.
- Identify current API behavior and database interactions that must remain unchanged.

Do not treat pre-existing failures as refactoring regressions.

## 3. Refactoring Principles

- Prefer small, focused changes.
- Remove duplication only when it genuinely improves maintainability.
- Improve naming and readability.
- Simplify unnecessarily complex logic.
- Keep responsibilities clear and consistent with existing NestJS architecture.
- Reuse existing utilities and patterns.
- Avoid unnecessary abstractions, dependencies, and new files.
- Preserve TypeScript ESM imports with `.js` extensions.
- Follow existing Vitest conventions when modifying tests.

## 4. Preserve Behavior

Do not unintentionally change:

- API routes, request DTOs, or response structures.
- HTTP status codes and exception behavior.
- Authentication and authorization rules.
- User ownership and access restrictions.
- Business rules and status transitions.
- Database entities, relations, and persistence behavior.
- Environment variable names or configuration contracts.

If a behavior change is necessary, stop and explain why rather than silently including it in a refactor.

## 5. Testing and Verification

After refactoring:

- Run the same relevant tests used for the baseline.
- Run additional tests when the affected code requires them.
- Run build and TypeScript checks where applicable.
- Compare results with the baseline.
- Investigate any newly introduced failures.

Do not delete, skip, or weaken tests to obtain passing results.

## 6. Documentation

Update affected Markdown documentation according to `docs/DOCUMENTATION_MAINTENANCE.md`.

Do not modify documentation that is unrelated to the refactoring.

## 7. Final Report

Include:

- Refactoring objective.
- Files changed.
- Main improvements.
- Confirmation of behavior preservation.
- Tests and checks executed with results.
- Documentation updated.
- Remaining risks or limitations.

## Important Rules

- Do not perform broad refactoring when a focused change is sufficient.
- Do not change public contracts without explicit approval.
- Do not overwrite unrelated user changes.
- Do not introduce speculative optimizations.
- Keep the changes easy to review.
