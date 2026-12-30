---
name: security-review
description: Review FixFlow for security vulnerabilities and authorization weaknesses
disable-model-invocation: true
---

# Security Review

Review the FixFlow codebase for security vulnerabilities. Focus on real, exploitable risks and provide evidence from the existing implementation.

## 1. Understand the Context

- Read `AGENTS.md` and applicable nested instructions.
- Read relevant documentation under `docs/`.
- Inspect the affected modules, controllers, services, DTOs, entities, guards, decorators, and configuration.
- Verify actual implementation instead of trusting documentation alone.
- Inspect Git changes without overwriting unrelated user work.

## 2. Authentication and Sessions

Review:
- Password hashing and password handling.
- JWT signing, verification, expiration, and configuration.
- Refresh-token storage, hashing, rotation, reuse detection, and revocation.
- Logout and session-management behavior.
- Inactive-user handling.
- Sensitive authentication data in responses and logs.

## 3. Authorization and Ownership

Review:
- Whether protected routes enforce authentication.
- Whether role restrictions are actually enforced by guards.
- Whether users can access or modify another user's resources.
- Whether ownership checks exist in services, not only controllers.
- Whether privileged operations are properly restricted.
- Whether authorization can be bypassed through direct API requests.

## 4. Input and Database Security

Review:
- DTO validation and transformation.
- Unexpected or mass-assigned properties.
- SQL injection risks in raw queries.
- Unsafe TypeORM query construction.
- Database relationship and ownership constraints.
- Sensitive data exposure through entity serialization.

## 5. Configuration and Information Exposure

Review:
- Secrets and credentials accidentally committed or logged.
- Environment variable validation.
- Unsafe default configuration.
- Detailed stack traces or internal errors exposed to clients.
- Passwords, password hashes, tokens, and sensitive personal data in responses.

Never print secret values in the review report.

## 6. API and Dependency Security

Review applicable risks:
- Missing authentication or authorization.
- Insecure resource access.
- Excessive data exposure.
- Missing input validation.
- Unsafe error handling.
- Dependency vulnerabilities using the project's existing audit tools.

Do not report irrelevant vulnerability categories without evidence.

## 7. Findings Format

For every finding, include:

| Field | Details |
|---|---|
| Severity | Critical, High, Medium, or Low |
| Location | File and relevant line or code section |
| Evidence | Actual code or behavior demonstrating the issue |
| Impact | What an attacker could achieve |
| Recommendation | Smallest practical mitigation |

Classify findings accurately. Do not report speculation as a confirmed vulnerability.

## 8. Review Rules

- Do not modify files during the review unless explicitly requested.
- Do not expose secrets or sensitive user data.
- Do not weaken authentication, authorization, or validation.
- Do not introduce unnecessary dependencies.
- Preserve unrelated user changes.
- Distinguish confirmed vulnerabilities from potential risks.
- If a secret was genuinely exposed, identify the exposure without repeating its value and recommend appropriate rotation.

## Final Report

Include:
- Overall security assessment.
- Findings grouped by severity.
- Evidence and affected files.
- Recommended fixes.
- Areas reviewed with no findings.
- Areas that could not be verified.
