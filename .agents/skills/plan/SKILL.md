---
name: plan
description: Research the FixFlow codebase and create a phased implementation plan before coding
disable-model-invocation: true
---

# Implementation Planner

Before implementing a feature or making a significant change, research the existing FixFlow codebase and produce a structured plan. Do not write implementation code during this planning task.

## Steps

### 1. Understand the goal
- Restate the requirement in one sentence.
- Identify ambiguities, missing requirements, and assumptions.
- Identify acceptance criteria.

### 2. Research the existing implementation
- Read `AGENTS.md` and applicable nested agent instructions.
- Read relevant documentation under `docs/`.
- Inspect related modules, controllers, services, DTOs, entities, guards, decorators, configuration, and tests.
- Identify existing utilities and patterns that can be reused.
- Verify actual implementation instead of assuming documented functionality exists.

### 3. Identify dependencies
List only necessary:
- Existing or new packages.
- API or service integrations.
- Environment variables.
- Database/entity/relation changes.
- Configuration changes.

Do not introduce a dependency if existing project functionality can solve the requirement.

### 4. Break work into phases

Use only applicable phases:

- Phase 1: Data model and persistence.
- Phase 2: Business logic and unit tests.
- Phase 3: Controllers, DTOs, validation, and API integration.
- Phase 4: Integration and end-to-end testing.
- Phase 5: Documentation and final verification.

Each phase should contain small, ordered tasks.

### 5. Identify risks
Consider:
- Authentication and authorization.
- Data ownership and access control.
- Database consistency and existing data.
- Backward compatibility.
- Error handling and validation.
- Regression risks.

### 6. Define completion criteria
Include relevant checks:
- Tests pass.
- TypeScript/build checks pass.
- No new lint errors.
- Security and authorization requirements are satisfied.
- All affected documentation is synchronized.
- Existing user changes are preserved.

Do not invent a coverage requirement if the repository has no established coverage target.

## Output Format

## Goal
[One-sentence summary]

## Existing Implementation
[Relevant files, modules, and current behavior]

## Reuse Opportunities
- [Existing utility or pattern]

## Dependencies and Changes
- [Packages, environment variables, database changes]

## Implementation Phases

### Phase 1 — [Name]
- [ ] Task A
- [ ] Task B

### Phase 2 — [Name]
- [ ] Task A
- [ ] Task B

## Risks
- [Risk and mitigation]

## Definition of Done
- [ ] Implementation meets acceptance criteria.
- [ ] Relevant tests pass.
- [ ] Build/type checks pass.
- [ ] Security and authorization reviewed.
- [ ] Affected documentation updated.
- [ ] No unrelated changes introduced.

## Important Rules
- Do not modify files during planning.
- Follow FixFlow's existing architecture and conventions.
- Preserve all unrelated user changes.
- Do not claim planned functionality is already implemented.
