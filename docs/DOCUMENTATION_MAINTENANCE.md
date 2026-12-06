# Documentation Maintenance Guide

Documentation is part of the implementation. Keep it synchronized with the source whenever behavior, setup, architecture, or requirements change. Update the documents that are affected; do not make unrelated edits or rewrite every Markdown file.

The root `AGENTS.md` contains the shared repository rules. `.github/copilot-instructions.md` applies them to GitHub Copilot, and `complaint-management-api/AGENTS.md` applies them within the backend directory. AI agents must follow the instructions that apply to the files they touch.

## Which document should change?

| Change made in the code | Documentation to review/update |
|---|---|
| Project setup, prerequisites, scripts, environment variables | `README.md` |
| Product scope, requirements, user roles, capabilities | `PRD.md` |
| Modules, dependencies, middleware, configuration, application structure | `docs/ARCHITECTURE.md` |
| Routes, DTOs, request/response formats, validation, auth guards | `docs/API_DOCUMENTATION.md` |
| Entities, columns, relationships, indexes, enums, constraints | `docs/DATABASE.md` |
| Roles, permissions, ownership, complaint workflow, status transitions | `docs/BUSINESS_RULES.md` |

A single code change can affect multiple documents. For example, adding a new complaint status may affect the enum in code, API behavior, database representation, and business workflow. Review and update all applicable documents.

## When using AI agents

For coding, debugging, refactoring, and code-review tasks, documentation synchronization is mandatory and must be completed in the same task. Do not wait for the user to request it or leave it as a suggested follow-up. If an agent encounters relevant existing source changes—including manual edits or earlier commits—it must inspect their diffs and synchronize affected docs as part of its current task.

Before work, the agent must:
1. Read `AGENTS.md` and the relevant documentation.
2. Inspect `git status --short`, `git diff`, and `git diff --cached` to see uncommitted changes, including manual changes.
3. If asked to audit existing documentation or inspect previously committed manual changes, review the relevant recent commits/diffs too.
4. Preserve unrelated changes made by the user.

After making or reviewing code changes, the agent must:
1. Compare the actual implementation and changes with the documentation.
2. Update each affected Markdown document in the same task, using the table above to identify the relevant files.
3. Check that examples, endpoint names, fields, environment variables, and described behavior match the implementation.
4. Report which documentation files were updated. If no documentation change is warranted, state that explicitly.

## When coding manually

The same synchronization rule applies to manual changes: update every document affected by the code change as part of the same work, preferably in the same commit. Do not update unrelated documents. Use the table above to identify the right files.

Before committing, review the changed code and documentation together:

```bash
git status --short
git diff
git diff --cached
```

Confirm the relevant documentation is accurate and no unrelated Markdown files were changed. If code was changed manually or in an earlier commit without documentation updates, ask an AI agent to review those changes and synchronize the affected docs; the agent should inspect the relevant Git diffs rather than guess.

## Accuracy rules

- Source code and tests are the authority for what is implemented.
- `PRD.md` describes intended product requirements and must not be used as proof that a feature already works.
- Use **Implemented**, **Partial**, **Planned**, or **Not verified** to distinguish implementation status.
- Do not invent routes, fields, commands, relationships, or behavior.
- Preserve useful existing documentation and update only the affected sections.

## Important limitation: no automatic watcher or commit check

These instructions do not create a continuously running AI watcher. An AI agent synchronizes documentation when it is actively invoked and encounters relevant code changes; it cannot monitor manual edits or write Markdown after its session ends. This repository does not install a Git hook or block commits based on documentation changes. Manual contributors remain responsible for updating affected docs, preferably in the same commit, or asking an AI agent to review completed changes.
