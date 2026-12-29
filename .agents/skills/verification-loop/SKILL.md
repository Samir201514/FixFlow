---
name: verification-loop
description: Verify FixFlow changes with project-configured build, type, lint, test, security, and diff checks. Use after completing a feature or refactor, before creating a PR, or whenever implementation readiness must be established.
---

# Verification Loop Skill

Verify completed work using FixFlow's actual scripts, installed dependencies, project instructions, and local test configuration. Never claim a check passed unless it was actually executed successfully.

## When to Activate

Invoke this skill:

- After completing a feature or significant code change.
- Before creating or updating a PR.
- After fixing build, lint, or test failures.
- After refactoring.
- When assessing whether changes are ready for review or merge.

## Before Verification

1. Read the root `AGENTS.md`, `.github/copilot-instructions.md`, and applicable `.github/instructions/` files.
2. Inspect `complaint-management-api/package.json` for actual scripts.
3. Inspect relevant test configuration and environment settings before running tests.
4. Check the Git state:

```bash
git status --short
git diff --stat
git diff
git diff --cached --stat
git diff --cached
```

5. Identify the actual files changed and the intended PR base branch. Never assume the base branch.
6. Preserve unrelated staged, unstaged, and untracked work. Do not use destructive Git commands or stage everything.

Run commands from `complaint-management-api/` unless the command explicitly requires the repository root.

## Verification Phases

### Phase 1: Build Verification

Run the configured build:

```bash
npm run build
```

Check the actual exit status. Review the complete relevant diagnostics.

If the build fails:
- Identify the first meaningful failure.
- Fix only issues within the requested scope.
- Re-run the build after changes.
- Do not continue treating dependent checks as successful.

Do not report a successful build based only on partial output.

### Phase 2: Type Verification

Inspect `package.json` and `tsconfig.json` for a configured type-check command.

FixFlow does not currently define a dedicated `typecheck` script. Do not invent one or assume that `npx tsc --noEmit` is valid for the project's NestJS configuration.

Use an explicitly configured or verified local type-check command only when its behavior is understood.

Otherwise report:

`Types: NOT APPLICABLE — no dedicated type-check script configured; build verification covers compilation.`

Report type errors separately when a type check is actually executed.

### Phase 3: Lint Verification

Run:

```bash
npm run lint
```

FixFlow uses Oxlint with type-aware checking.

Review:
- Errors and warnings.
- New violations introduced by changed files.
- Whether any suppression or configuration change is justified.

Do not assume ESLint, Prettier, or additional lint plugins are installed.

Report the exit status and relevant diagnostics.

### Phase 4: Test Verification

Before running tests, inspect:
- `vitest.config.ts` and any additional Vitest configuration.
- Test environment variables and database configuration.
- Whether tests use local, dedicated, shared, or production resources.

Never run tests against a production database or shared external service without explicit authorization.

Run the relevant test suite:

```bash
npm test
```

For coverage:

```bash
npm run test:cov
```

For end-to-end tests:

```bash
npm run test:e2e
```

Run only the suites relevant to the change when a narrower test command is appropriate.

Record:
- Tests executed.
- Tests passed and failed.
- Skipped tests.
- Coverage, when measured.
- Tests blocked by missing configuration or unavailable resources.

Do not invent a coverage threshold. Follow existing project configuration and explicit project requirements. Do not apply ECC's generic 80% minimum unless FixFlow has explicitly adopted it.

A command that discovers no tests is not evidence that the feature is tested.

### Phase 5: Security Verification

Review changed files and relevant surrounding code for:

- Exposed credentials, tokens, private keys, and database connection strings.
- Passwords, password hashes, JWT secrets, and refresh-token hashes in API responses or logs.
- Missing authentication or authorization checks.
- Incorrect role enforcement. `@Roles()` alone does not enforce access without the applicable RolesGuard.
- Missing DTO validation or unsafe user input handling.
- SQL injection and unsafe raw queries.
- Sensitive information in error responses and logs.
- Unsafe changes to authentication, session, and refresh-token behavior.
- Insecure environment configuration.
- Unexpected dependency or permission changes.

Use an installed and configured local security scanner when available. Inspect its configuration and understand its exit codes before execution.

If no suitable scanner is configured:
- Perform a limited manual review.
- Use a carefully scoped local check only when its behavior is understood.
- Never print matched secret values.
- Report the scan's limitations clearly.

Do not claim that a manual review is equivalent to a dedicated secret scanner or comprehensive security audit.

### Phase 6: Diff Review

Review all changes against the intended outcome.

Inspect:

```bash
git status --short
git diff
git diff --cached
```

Review:
- Staged and unstaged modifications.
- New and deleted files.
- Accidental changes outside the task scope.
- Missing tests and error handling.
- API contract and documentation consistency.
- Unintended configuration or dependency changes.
- Whether existing user changes remain intact.

When preparing a PR, compare against its actual target branch. Do not assume `main` or `testing` is the correct base.

Review the complete PR diff, not only the latest commit.

### Phase 7: Documentation Verification

Follow `docs/DOCUMENTATION_MAINTENANCE.md`.

Update only the applicable canonical documentation:

| Change | Documentation |
|---|---|
| Routes, DTOs, authentication | `docs/API_DOCUMENTATION.md` |
| Entities, schema, relationships | `docs/DATABASE.md` |
| Business behavior | `docs/BUSINESS_RULES.md` |
| Architecture or dependencies | `docs/ARCHITECTURE.md` |
| Intended product scope | `PRD.md` |
| Setup or configuration | `README.md` |

Do not create duplicate documentation or claim behavior that is not supported by the implementation.

## Target Environment Acceptance

Local verification does not prove that a change works in staging or production.

When deployment or target-environment verification is required:
- Report local verification separately from target acceptance.
- Record the environment and installed version when known.
- State the evidence from an executed target check.
- Identify the next permitted check or required access.

Do not access production or make external changes without authorization.

For local-only tasks, report target acceptance as not applicable.

## Verification Report

After verification, use this format:

```text
VERIFICATION REPORT
===================

Build:     [PASS/FAIL/BLOCKED/NOT APPLICABLE]
Types:     [PASS/FAIL/BLOCKED/NOT APPLICABLE]
Lint:      [PASS/FAIL/BLOCKED/NOT APPLICABLE]
Tests:     [PASS/FAIL/BLOCKED/NOT APPLICABLE]
           [X/Y passed, Z skipped, coverage if measured]
Security:  [PASS/FAIL/BLOCKED/NOT APPLICABLE]
Diff:      [X files changed]
Docs:      [PASS/FAIL/BLOCKED/NOT APPLICABLE]

Overall:   [READY/NOT READY] for PR

Target:    [VERIFIED/FAILED/NOT PERFORMED/NOT APPLICABLE]
Evidence:  [environment and verification evidence]

Issues to Fix:
1. ...
2. ...

Next permitted step:
[Specific next action or none]
```

Rules:
- A failed required check means NOT READY.
- A blocked required check means NOT READY.
- An unexecuted required check must never be reported as PASS.
- Report unavailable tools and missing prerequisites honestly.
- Do not hide failures behind summaries or partial output.
- A successful build does not prove that tests, security, or target acceptance passed.

## Continuous Verification

For long implementation sessions, verify at meaningful checkpoints:

- After completing a function or related group of functions.
- After completing a controller, service, or other component.
- After fixing a regression.
- Before moving to an unrelated task.
- Before creating or updating a PR.

Use the smallest relevant checks during development, then run the full required verification before handoff.

## Cached Verification

Prefer FixFlow's normal Vitest commands for reliable evidence.

Do not introduce Throng, mise, remote caching, or additional verification dependencies just to accelerate repeated checks. Use an alternative only when the project explicitly adopts and reviews it.

A cached result is not fresh evidence of changes outside its cache inputs.

## Integration with Hooks

This skill complements editor and repository hooks.

Hooks can catch issues during development. This skill provides a deliberate, comprehensive verification process before handoff.

**Verification is evidence, not assumption. Never report success for a check that was not actually completed.**