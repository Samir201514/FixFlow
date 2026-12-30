---
name: tdd
description: Follow RED-GREEN-IMPROVE test-driven development using FixFlow's Vitest setup
disable-model-invocation: true
---

# Test-Driven Development Workflow

Follow the RED → GREEN → IMPROVE cycle when implementing new behavior or fixing bugs.

Do not write implementation code before creating and running a relevant failing test, unless the task is explicitly limited to documentation, configuration, or another change where a test-first approach is not applicable.

## 1. RED — Write a failing test

- Inspect existing tests and follow their structure.
- Identify the expected behavior and edge cases.
- Write a test that describes the required behavior.
- Run the relevant test and confirm it fails for the expected reason.
- Use Arrange-Act-Assert structure.
- Use descriptive test names that explain behavior.

## 2. GREEN — Minimal implementation

- Implement only what is necessary to pass the failing test.
- Follow existing NestJS module and service patterns.
- Preserve ESM imports with `.js` extensions.
- Use existing DTO validation and authorization patterns.
- Avoid unnecessary abstractions and dependencies.
- Run the relevant test again and confirm it passes.

## 3. IMPROVE — Refactor safely

- Improve readability and remove duplication where justified.
- Keep behavior unchanged.
- Run relevant tests after meaningful changes.
- Do not introduce unrelated refactoring.

## Test Layer Checklist

Use applicable test levels:

- [ ] Unit tests for services and isolated business logic.
- [ ] Integration tests for database and module interactions.
- [ ] E2E tests for important API workflows.

## FixFlow Testing Rules

- Use Vitest and `vi.fn()` for mocks, not Jest APIs.
- Follow the repository's existing test configuration and conventions.
- Mock external boundaries appropriately.
- Test both successful and failure scenarios.
- Verify authentication, authorization, ownership, and validation where relevant.
- Do not make assertions that always pass.
- Do not skip or weaken tests just to get a passing result.

## Quality Gates

Before finishing:

- [ ] Relevant tests pass.
- [ ] New behavior and important edge cases are covered.
- [ ] No existing tests were unnecessarily removed or weakened.
- [ ] Build and type checks pass where applicable.
- [ ] No unrelated changes were introduced.
- [ ] All affected Markdown documentation is synchronized.

Do not invent a coverage target. If coverage is configured, report the actual result and compare it with the project's existing baseline.

## Final Report

Summarize:
- Tests added or modified.
- RED, GREEN, and IMPROVE results.
- Commands executed and their results.
- Documentation updated.
- Known limitations.
