
---
name: docs-governance
description: Documentation governance and integrity guidance for FixFlow. Use when organizing project documentation, deciding which document owns a fact, auditing documentation consistency, or resolving documentation ownership and duplication.
---

# Documentation Governance

## Purpose

Keep FixFlow documentation accurate, discoverable, consistent, and aligned with the implemented application.

Documentation supports development and maintenance. It does not override source code, tests, the PRD, or maintainer decisions.

Do not introduce a second project-management system or unnecessary documentation structure.

## When to Activate

- The user asks to organize or improve project documentation.
- It is unclear which document should own a particular fact.
- Documentation appears duplicated, contradictory, outdated, or incomplete.
- A change affects multiple documentation areas.
- The user requests a documentation consistency review.

Do not activate for ordinary documentation edits when the destination is already clear.

## Documentation Ownership

Use FixFlow's existing documentation structure.

| Information | Canonical location |
|---|---|
| Contributor and agent instructions | `AGENTS.md` |
| Copilot-specific instructions | `.github/copilot-instructions.md` |
| Documentation maintenance rules | `docs/DOCUMENTATION_MAINTENANCE.md` |
| Project scope and intended requirements | `PRD.md` |
| API routes, DTOs, authentication and responses | `docs/API_DOCUMENTATION.md` |
| Database entities, relationships and schema | `docs/DATABASE.md` |
| Business rules and workflows | `docs/BUSINESS_RULES.md` |
| Architecture and component responsibilities | `docs/ARCHITECTURE.md` |
| Setup and development instructions | `README.md` |

Before adding or changing documentation, inspect the existing owner and its relevant sections.

If one document already owns the information, update it instead of creating another document.

## Authority and Evidence

Use these principles:

1. Source code and tests establish implemented behavior.
2. `PRD.md` describes intended project scope and requirements.
3. API and database documentation describe the verified implementation.
4. Architecture and business-rule documentation explain design and domain behavior.
5. README and instruction files provide navigation and development guidance.

Never claim that a feature works merely because documentation describes it.

When implementation and documentation disagree:
- Identify the exact contradiction.
- Inspect relevant code, callers, DTOs, entities, and tests.
- Determine whether the implementation or documentation is outdated.
- Report unresolved uncertainty rather than inventing behavior.

## Documentation Review

When auditing documentation:

1. Inspect `git status --short`.
2. Inspect staged and unstaged diffs.
3. Identify relevant documentation files.
4. Check internal links and referenced file paths.
5. Check API routes, DTOs, entities, and business rules against implementation.
6. Identify duplicated or contradictory information.
7. Check examples and commands against the actual project configuration.
8. Report missing information and unresolved questions.

A documentation review should distinguish:

- **Verified:** supported by current source code or tests.
- **Outdated:** contradicted by current implementation.
- **Missing:** necessary information is not documented.
- **Unverified:** evidence is insufficient to establish correctness.

Do not treat a valid Markdown link as proof that its destination contains accurate information.

## Documentation Updates

When application behavior changes, update the relevant documentation in the same task.

Examples:

- New or changed endpoint → `docs/API_DOCUMENTATION.md`
- New or changed DTO or authentication behavior → `docs/API_DOCUMENTATION.md`
- Entity, relationship, or schema change → `docs/DATABASE.md`
- Business workflow or validation rule change → `docs/BUSINESS_RULES.md`
- Architecture or module responsibility change → `docs/ARCHITECTURE.md`
- Setup, environment, or development command change → `README.md`

Keep updates focused. Do not rewrite unrelated documentation.

Preserve existing formatting, terminology, and organization.

Never invent:
- API endpoints or response fields.
- Database columns or relationships.
- Authentication or authorization behavior.
- Business requirements.
- Test results or completion status.

## Scope and Safety

- Preserve unrelated user changes.
- Never discard existing documentation or application changes.
- Do not create additional documentation files without a clear ownership need.
- Do not create empty documentation placeholders.
- Do not archive or delete historical information without explicit approval.
- Do not expose credentials, tokens, passwords, or sensitive data in examples.
- Do not modify application code during a documentation-only review.

## Completion Criteria

A documentation governance task is complete when:

- The correct canonical document has been identified.
- Relevant claims have been checked against available evidence.
- Contradictions and missing information are reported or corrected.
- No unnecessary duplicate documentation has been introduced.
- Existing user changes remain preserved.
- Required documentation updates are included in the task.

## Related Skills

- `plan` — planning implementation work.
- `refactor` — restructuring existing code.
- `security-review` — reviewing security-sensitive changes.
- `nestjs-patterns` — NestJS implementation conventions.
- `database-migrations` — database schema evolution.
- `git-workflow` — safe Git operations.
