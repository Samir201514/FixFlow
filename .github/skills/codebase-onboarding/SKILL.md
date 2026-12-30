---
name: codebase-onboarding
description: Analyze an unfamiliar or existing codebase and produce a concise, evidence-based onboarding guide covering architecture, entry points, conventions, workflows, and common tasks. Use when joining a project, understanding FixFlow, or updating project onboarding documentation.
---

# Codebase Onboarding

Systematically analyze a repository and explain how it works. Focus on verified project structure, architecture, conventions, and practical starting points.

## When to Use

- The user asks to understand or explore the codebase.
- The user is onboarding to a project or repository.
- The user asks for an architecture or directory overview.
- The user asks where to implement a feature.
- The user asks to review or update onboarding documentation.

## Core Principles

1. Verify actual implementation instead of trusting assumptions or old documentation.
2. Do not read every file. Start with repository structure and configuration, then inspect relevant files.
3. Treat source code and tests as evidence of implemented behavior.
4. Treat `PRD.md` as intended product scope, not proof of implementation.
5. Read existing instructions before proposing changes.
6. Preserve existing project instructions and unrelated user changes.
7. Identify unknowns instead of inventing details.
8. Keep the onboarding guide concise and useful to someone new to the project.

## Phase 1: Reconnaissance

Start at the repository root.

Inspect the Git state before doing anything that could modify files:

```bash
git status --short
git branch --show-current
git log -5 --oneline
```

Inspect the repository structure without dumping dependency or build directories:

```bash
find . -maxdepth 2 -type d \
  -not -path './.git*' \
  -not -path '*/node_modules*' \
  -not -path '*/dist*' \
  -not -path '*/build*' \
  | sort
```

Inspect important project files:

- `AGENTS.md`
- `.github/copilot-instructions.md`
- `.github/instructions/`
- `README.md`
- `PRD.md`
- `package.json`
- `tsconfig.json`
- `.env.example`
- `docs/`
- `.github/workflows/`
- `.vscode/`

For FixFlow, inspect the backend separately:

```bash
cd complaint-management-api
```

Identify:

1. Package scripts and dependency versions.
2. TypeScript compiler configuration.
3. NestJS bootstrap and module registration.
4. Controllers, services, modules, DTOs, guards, and decorators.
5. TypeORM entities, repositories, and database configuration.
6. Authentication and authorization implementation.
7. Vitest configuration and test locations.
8. Oxlint configuration.
9. Environment validation and configuration.
10. CI/CD configuration, if present.

Do not assume a file, directory, script, or framework exists just because a generic template mentions it.

## Phase 2: Architecture Mapping

From the evidence gathered, identify the following.

### Technology Stack

Document only technologies that materially shape development:

- Language and runtime.
- Backend framework.
- Database and ORM.
- Authentication approach.
- Validation approach.
- API documentation.
- Testing framework.
- Linting and build tools.
- CI/CD platform, if configured.

Record versions from actual manifests and configuration. Do not guess versions.

### Architecture Pattern

Determine whether the repository is a monolith, monorepo, multi-project repository, or another structure.

Explain the relationship between:
- Application entry point.
- Modules and dependency injection.
- Controllers and services.
- DTO validation.
- Repositories and entities.
- Database.
- Authentication and authorization.
- Global interceptors and exception handling.

### Directory Map

Describe meaningful directories and their responsibilities.

For FixFlow, verify the actual structure before documenting it. Potential areas to inspect include:

- `complaint-management-api/src/`
- `complaint-management-api/test/`
- `docs/`
- `postman/`
- `.github/`
- `.agents/`

Do not assume every listed directory exists or that its contents match an expected template.

### Request Lifecycle

Trace at least one representative API request from entry to response.

Identify:
1. How the request enters the application.
2. Which middleware, guards, and decorators apply.
3. How DTO validation happens.
4. Which controller handles the request.
5. Which service implements the business logic.
6. How data reaches TypeORM and PostgreSQL.
7. How the response interceptor and exception filter shape the result.

Use actual source files and a real route as evidence. Do not describe a generic NestJS lifecycle as if it were verified project behavior.

## Phase 3: Convention Detection

Inspect representative source files, tests, and configuration.

### Naming and Organization

Identify:
- File naming conventions.
- Class and interface naming.
- DTO and entity naming.
- Module organization.
- Test file naming and placement.
- Import conventions, including TypeScript ESM `.js` extensions where used.

### Code Patterns

Identify actual conventions for:
- Dependency injection.
- Controller and service responsibilities.
- Repository access.
- DTO validation.
- Exception handling.
- Logging.
- Authentication and authorization.
- Database transactions.
- Async operations.
- Test organization and assertions.

Do not recommend introducing a new pattern when the existing pattern is appropriate.

### Git Conventions

Inspect recent branches and commits when history is available.

Identify:
- Branch naming patterns.
- Commit message style.
- Likely PR workflow.

Do not assume the default branch is the correct PR target. Confirm the actual target branch when reviewing a PR.

If Git history is unavailable or too shallow, report that conventions could not be reliably determined.

## Phase 4: Produce Onboarding Guide

Produce a concise guide directly in the conversation unless the user explicitly requests a file.

Use this structure:

```markdown
# FixFlow Codebase Onboarding Guide

## Overview
[What the project does, its users, and its current scope.]

## Technology Stack
| Layer | Technology | Verified Version |
|---|---|---|
| Language | ... | ... |
| Runtime | ... | ... |
| Backend | ... | ... |
| Database | ... | ... |
| ORM | ... | ... |
| Authentication | ... | ... |
| Testing | ... | ... |
| Linting | ... | ... |

## Architecture
[How the major components connect.]

## Key Entry Points
- Application bootstrap: [verified path]
- Root module: [verified path]
- Authentication: [verified path]
- Main feature modules: [verified paths]
- Database configuration: [verified path]
- API documentation: [verified path]

## Directory Map
| Directory | Responsibility |
|---|---|
| ... | ... |

## Request Lifecycle
[Trace one real request.]

## Development Conventions
- Naming:
- Validation:
- Error handling:
- Database access:
- Authentication:
- Testing:
- Git:

## Common Commands
[Only commands verified in package.json or project configuration.]

## Where to Look
| I want to... | Start here |
|---|---|
| Add an API endpoint | ... |
| Change business logic | ... |
| Add a database entity | ... |
| Change authentication | ... |
| Add tests | ... |
| Update API documentation | ... |

## Known Unknowns
[Unverified, incomplete, or ambiguous areas.]
```

Keep the guide scannable. Do not copy the README or list every dependency.

## Existing Project Instructions

FixFlow already uses:

- `AGENTS.md`
- `.github/copilot-instructions.md`
- `.github/instructions/`
- `docs/DOCUMENTATION_MAINTENANCE.md`

Read these before recommending instruction changes.

Do not generate a `CLAUDE.md` file. Do not create another instruction system or duplicate existing guidance.

If the user explicitly requests instruction updates:
1. Inspect the existing instructions first.
2. Identify missing or outdated information.
3. Propose the smallest useful update.
4. Preserve existing project-specific rules.
5. Explain what changed.
6. Do not overwrite unrelated content.

## FixFlow-Specific Guidance

When analyzing FixFlow, pay particular attention to:

- NestJS modules, controllers, and services.
- TypeORM entities, repositories, and PostgreSQL configuration.
- DTO validation with class-validator and class-transformer.
- JWT authentication and refresh-token/session behavior.
- Guards and role-based authorization.
- Global response interceptor and exception filter.
- Swagger API documentation.
- Vitest tests and Oxlint checks.
- Existing Postman collections.
- Documentation ownership and maintenance requirements.

Important constraints:

- `@Roles()` alone does not enforce authorization without the applicable RolesGuard.
- Do not expose passwords, password hashes, JWT secrets, refresh tokens, or database credentials.
- Do not assume Jest, Prisma, Zod, Next.js, or Supabase are used.
- TypeORM `synchronize` is not production-safe; verify the current configuration before describing migration workflows.
- Do not assume a migration command or migration directory exists without checking.
- Do not invent business rules from entity names or route names.

## Documentation and Git Safety

When updating documentation, follow `docs/DOCUMENTATION_MAINTENANCE.md`.

Use the canonical documentation ownership:

| Subject | Document |
|---|---|
| Product scope | `PRD.md` |
| API routes and DTOs | `docs/API_DOCUMENTATION.md` |
| Database schema | `docs/DATABASE.md` |
| Business behavior | `docs/BUSINESS_RULES.md` |
| Architecture | `docs/ARCHITECTURE.md` |
| Setup | `README.md` |

Before editing:
- Inspect staged, unstaged, and untracked changes.
- Preserve existing implementation and documentation work.
- Avoid unrelated refactoring.
- Never use `git add .`, `git reset --hard`, or `git clean -fd` as onboarding shortcuts.

## Best Practices

1. Start with structure and configuration, not every source file.
2. Read representative files to verify conventions.
3. Trace real application behavior.
4. Distinguish verified facts from assumptions.
5. Use exact repository paths.
6. Keep the guide concise and actionable.
7. Identify missing documentation without automatically creating more documents.
8. Explain where a new developer should begin for common tasks.

## Anti-Patterns

- Reading every file without a reason.
- Copying generic framework architecture into the guide.
- Inventing dependencies, scripts, routes, or directory purposes.
- Treating intended product scope as implemented functionality.
- Replacing existing project instructions.
- Generating a duplicate README or `CLAUDE.md`.
- Making code changes during a read-only onboarding task.
- Reporting uncertain findings as verified.

**A useful onboarding guide explains the actual repository, not the repository it is expected to be.**