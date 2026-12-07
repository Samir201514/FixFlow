# GitHub Copilot instructions for FixFlow

## Project context
- This repository snapshot contains the FixFlow NestJS backend.
- Read the root `AGENTS.md` before making changes.
- Read the relevant documents under `docs/` before changing architecture, API behavior, persistence, or business workflows.
- The implementation is authoritative. Do not assume that a documented or scaffolded feature is fully implemented.

## Coding rules
- Follow the existing NestJS module and service patterns.
- Keep ESM relative imports ending in `.js`.
- Use DTO validation and the existing global `ValidationPipe`.
- Apply authentication and authorization guards where required. `@Roles()` metadata by itself does not enforce access control.
- Preserve the global response and error formats unless the task explicitly requires a change.
- Avoid unrelated refactoring and unnecessary dependencies.
- Never expose passwords, hashes, tokens, secrets, or database credentials.

## Database rules
- Inspect entities and service queries before changing persistence behavior.
- The current TypeORM configuration has `synchronize: true`; do not assume this is safe for production.
- For production-oriented schema changes, discuss migrations rather than relying on automatic synchronization.

## Documentation synchronization (mandatory)

Documentation is part of every coding, debugging, refactoring, and code-review task. When using Copilot or another AI agent, update every affected Markdown document in the same task without waiting for the user to ask. If the agent encounters relevant existing source changes—including manual or earlier edits—it must inspect their diffs and synchronize affected docs during its current task, even if documentation was not specifically requested. Read the root `AGENTS.md` and [`docs/DOCUMENTATION_MAINTENANCE.md`](../docs/DOCUMENTATION_MAINTENANCE.md), inspect `git status --short`, `git diff`, and `git diff --cached` before work, and preserve unrelated user changes.

When coding manually, follow the same rule: update affected documentation in the same work/commit. Do not update unrelated Markdown files. If manual code changes are already present, an AI agent asked to audit them must inspect the relevant Git diffs and bring the affected docs up to date.

Choose documents based on the change:
- Routes, DTOs, auth, validation, status codes, or responses -> `docs/API_DOCUMENTATION.md`.
- Entities, schema, relations, indexes, enums, or persistence -> `docs/DATABASE.md`.
- Roles, ownership, status transitions, assignment, or workflows -> `docs/BUSINESS_RULES.md`.
- Modules, dependencies, configuration, or application structure -> `docs/ARCHITECTURE.md`.
- Product scope, roles, capabilities, or requirements -> `PRD.md`.
- Setup, scripts, environment variables, prerequisites, project overview, or developer instructions -> `README.md`.
- Update multiple documents when needed; state in the completion summary if no documentation change is warranted.

Verify every doc against source and tests. The implementation is authoritative; distinguish **Implemented**, **Partial**, **Planned**, or **Not verified** behavior and do not invent facts. These instructions do not run a background watcher: an agent can update Markdown only while actively working, so manual contributors remain responsible between agent sessions.

## Completion summary
Report the implementation changes, tests/checks and results, documentation updates, and any known limitations.
