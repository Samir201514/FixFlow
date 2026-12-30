---
name: git-workflow
description: Safe Git workflow patterns for FixFlow collaboration, branching, commits, pull requests, merging, rebasing, and conflict resolution. Use when managing branches, preparing PRs, resolving conflicts, or reviewing Git history.
metadata:
  origin: ECC
---

# Git Workflow Patterns

Safe and consistent Git practices for the FixFlow team.

## When to Activate

- Creating or switching branches.
- Updating a feature branch from its target branch.
- Preparing or reviewing pull requests.
- Investigating unexpectedly large PR diffs.
- Resolving merge conflicts.
- Deciding between merge and rebase.
- Recovering from Git mistakes.
- Reviewing commit history or branch status.

## Project Context

FixFlow is a collaborative NestJS backend project hosted on GitHub.

The repository may contain multiple long-lived branches, feature branches, and module-specific branches. Do not assume a universal branching strategy or fixed PR target.

Before suggesting Git operations:

1. Inspect the current branch.
2. Inspect `git status --short`.
3. Inspect staged and unstaged changes.
4. Identify untracked files.
5. Check the configured remotes and relevant branch names.
6. Confirm the actual PR base and head branches when working on a PR.
7. Read the repository's `AGENTS.md` and applicable Git instructions.

**Protect existing work.** Never discard, overwrite, reset, or silently stash user changes.

## Safety Rules

These rules take priority over generic Git workflow recommendations.

- Never recommend `git add .` as a default.
- Never recommend `git reset --hard` as a routine recovery command.
- Never recommend `git clean -fd` or other broad cleanup commands.
- Never recommend force-pushing shared branches.
- Never delete branches without checking whether they contain unmerged work.
- Never use `git checkout -- file` or `git restore file` without confirming that the user's changes can be discarded.
- Never use `git stash pop` without considering possible conflicts and preservation of the stash.
- Never amend a commit that others may already depend on.
- Never switch branches while ignoring a dirty working tree.
- Never assume that a branch named `main` is the correct PR target.

When uncertain, inspect first and explain the consequences before proposing a state-changing command.

## Branching Strategy

Use the team's established branch structure rather than imposing GitFlow or trunk-based development.

Common branch types:

| Type | Example |
|---|---|
| Feature | `feature/user-profile` |
| Bug fix | `fix/login-validation` |
| Module work | `module/auth` |
| Documentation | `docs/api-documentation` |
| Experiment | `experiment/new-approach` |

Use descriptive names and keep changes focused.

### Branch Rules

- Follow the team's agreed base branch.
- Keep feature branches focused on one task or closely related changes.
- Avoid unrelated changes in a single PR.
- Coordinate before changing shared files or shared branches.
- Do not create additional long-lived branches without a team requirement.
- Verify the branch's actual upstream and target before merging.

### Inspect Branch State

```bash
git status --short
git branch --show-current
git branch -vv
git remote -v
git fetch origin
git branch -r
```

Fetching updates remote-tracking references; it does not merge changes into the current branch.

Do not use `git pull` blindly when the intended merge or rebase behavior is unclear.

## Commit Messages

Use Conventional Commit style.

### Format

```text
<type>(<scope>): <description>
```

Examples:

```text
feat(auth): implement refresh token rotation
fix(auth): reject revoked refresh tokens
docs(api): update authentication endpoints
test(auth): cover refresh token reuse detection
refactor(users): simplify profile lookup
chore(deps): update backend dependencies
```

### Common Types

| Type | Purpose |
|---|---|
| `feat` | New functionality |
| `fix` | Bug fix |
| `docs` | Documentation |
| `test` | Tests |
| `refactor` | Internal restructuring |
| `perf` | Performance improvement |
| `chore` | Maintenance |
| `ci` | CI/CD changes |
| `revert` | Reverting a previous commit |

Keep messages specific and explain the purpose of the change.

Avoid vague messages such as:

```text
update
fixed stuff
changes
final
WIP
```

### Stage Specific Changes

Inspect the changes first:

```bash
git status --short
git diff
git diff --cached
```

Stage only the intended files:

```bash
git add path/to/file1 path/to/file2
```

For selected parts of a file:

```bash
git add -p path/to/file
```

Before committing, verify the staged changes:

```bash
git diff --cached
git status --short
```

Do not accidentally include `.env` files, credentials, unrelated documentation, or another contributor's work.

## Merge vs Rebase

### Merge

Merge preserves the existing branch history and creates a merge commit when necessary.

```bash
git fetch origin
git merge origin/<target-branch>
```

Use merge when:

- Integrating a shared branch.
- Preserving the history of team contributions.
- Updating a branch where other contributors may depend on its commits.
- The team prefers merge commits.

### Rebase

Rebase replays commits onto a different base and rewrites commit history.

```bash
git fetch origin
git rebase origin/<target-branch>
```

Use rebase only when:

- The branch is private or exclusively controlled by you.
- The team agrees to rebasing.
- You understand that commit hashes will change.
- The branch is not a protected or shared branch.

### Avoid Rebasing Shared Branches

Do not casually rebase:

- `main`, `development`, or `testing`.
- Shared module branches.
- Branches where other contributors have based their work.
- Branches already integrated into another shared branch.

Do not use `git push --force` to overwrite shared history.

If a force update is explicitly approved for a private branch, discuss the impact first and prefer `--force-with-lease`.

## Pull Request Workflow

### Before Opening a PR

Confirm:

- Correct source branch.
- Correct target branch.
- Changes are related to the PR objective.
- Existing work from other contributors is preserved.
- Tests and lint checks pass.
- Documentation is updated.
- No credentials or generated files are included.

Inspect the actual target branch:

```bash
git fetch origin
git status --short
git diff --stat origin/<target-branch>...HEAD
git log --oneline origin/<target-branch>..HEAD
```

The three-dot diff compares changes introduced on the head branch since its merge base with the target branch.

Do not assume that the number of files shown by GitHub is incorrect simply because the PR is intended to contain only recent changes.

### Investigating an Unexpectedly Large PR

When GitHub reports more changed files than expected:

1. Confirm the PR's base branch.
2. Confirm the PR's head branch.
3. Fetch the latest remote references.
4. Inspect the common ancestor.
5. Compare the actual diff against the correct base.
6. Inspect whether earlier commits are missing from the target branch.
7. Check whether the source branch contains unrelated work.

Useful commands:

```bash
git fetch origin

git merge-base origin/<target-branch> origin/<source-branch>

git log --oneline origin/<target-branch>..origin/<source-branch>

git diff --stat origin/<target-branch>...origin/<source-branch>

git diff --name-status origin/<target-branch>...origin/<source-branch>
```

Do not change the PR base, merge another branch, or rewrite history just to reduce the displayed file count without understanding why the diff is large.

### PR Description

Use a clear description:

```markdown
## What
Describe the changes.

## Why
Explain the reason for the changes.

## Implementation
Summarize the important implementation details.

## Testing
- [ ] Build passes
- [ ] Lint passes
- [ ] Relevant tests pass
- [ ] Manual testing completed where applicable

## Documentation
- [ ] Relevant documentation updated

## Notes
Mention dependencies, limitations, or follow-up work.
```

### PR Review Checklist

- [ ] Correct target branch.
- [ ] Changes match the PR objective.
- [ ] No unrelated files or commits.
- [ ] No secrets or credentials.
- [ ] Tests and lint checks pass.
- [ ] Documentation is consistent.
- [ ] No unintentional history rewriting.
- [ ] Conflicts are resolved correctly.

## Conflict Resolution

### Identify Conflicts

```bash
git status
```

Git identifies conflicted files with an unmerged status.

Inspect the relevant files and understand both versions before editing.

Typical conflict markers:

```text
<<<<<<< HEAD
Current branch changes
=======
Incoming branch changes
>>>>>>> incoming-branch
```

The marker labels depend on whether the operation is a merge or rebase.

### Resolve Conflicts Safely

1. Inspect the complete conflicted section.
2. Compare both versions with their surrounding code.
3. Preserve valid changes from both sides where appropriate.
4. Remove conflict markers.
5. Review the resulting file.
6. Run relevant tests.
7. Stage only the resolved files.

```bash
git status
git diff -- path/to/conflicted-file
```

After editing:

```bash
git add path/to/resolved-file
git diff --cached
```

For a merge:

```bash
git merge --continue
```

For a rebase:

```bash
git rebase --continue
```

If the situation is unclear, stop and inspect before continuing.

### Important Conflict Rules

- Never automatically accept `--ours` or `--theirs` for an entire file without reviewing it.
- During a rebase, the meaning of ours and theirs differs from a normal merge.
- Do not overwrite another contributor's implementation simply to make the conflict disappear.
- Do not assume that a successful conflict resolution means the resulting application is correct.
- Run the relevant build and tests after resolution.

If you need to abandon an in-progress operation, inspect the state first. `git merge --abort` and `git rebase --abort` have different effects depending on the operation and working tree.

## Branch Cleanup

Inspect merged branches before deleting anything:

```bash
git branch --merged
git branch -vv
```

Delete a local branch only after confirming it is no longer needed:

```bash
git branch -d <branch-name>
```

Prune stale remote-tracking references when appropriate:

```bash
git fetch --prune origin
```

Do not delete remote branches without team approval.

Avoid `git branch -D` unless there is an explicit, verified reason and a recovery plan.

## Stashing Changes

Stashing can be useful when switching branches, but it is not a default solution for every dirty working tree.

Before stashing:

```bash
git status --short
git diff
git diff --cached
```

If necessary, stash only selected tracked files:

```bash
git stash push -m "description" -- path/to/file
```

Inspect available stashes:

```bash
git stash list
```

Apply without immediately deleting the stash:

```bash
git stash apply stash@{0}
```

Verify the restored changes before considering whether the stash can be dropped.

Never assume a stash contains all untracked files. Use `-u` only when intentionally including untracked files and after inspecting what they contain.

## Undoing Git Mistakes

Always inspect the current state before choosing a recovery operation.

```bash
git status --short
git log --oneline -5
git reflog -10
```

### Undo an Unpushed Commit While Keeping Changes

```bash
git reset --soft HEAD~1
```

This moves the branch pointer but keeps the changes staged.

### Undo a Commit Without Losing File Changes

```bash
git reset --mixed HEAD~1
```

This keeps the file changes in the working tree but unstages them.

### Reverse a Commit Safely

For a commit already shared with others:

```bash
git revert <commit-hash>
```

Review the generated changes before committing.

### Recovering a Lost Commit

Inspect:

```bash
git reflog
```

If the commit is recoverable, create a backup branch pointing to its hash before attempting recovery:

```bash
git branch backup/recovered-work <commit-hash>
```

Never use destructive recovery commands before identifying which changes would be lost.

## Gitignore and Secrets

Keep local secrets and generated files out of version control.

Common patterns:

```gitignore
node_modules/
dist/
coverage/
.env
.env.*
!.env.example
*.log
```

Do not blindly replace the existing `.gitignore`. Inspect it first and preserve project-specific exceptions.

For FixFlow:

- Keep real environment files private.
- Commit safe example configuration only.
- Never commit database passwords, JWT secrets, or refresh-token secrets.
- Inspect staged files before every commit.
- If a secret was committed, removing it from the latest commit is not sufficient; follow the project's secret-rotation and repository-remediation process.

## Common FixFlow Workflows

### Start Work on a Feature

First inspect the repository and identify the team's correct base branch.

```bash
git status --short
git branch --show-current
git branch -vv
git fetch origin
```

Only after confirming the working tree and target branch:

```bash
git switch <base-branch>
git pull --ff-only origin <base-branch>
git switch -c feature/<feature-name>
```

Do not run these commands if they would interfere with existing uncommitted work.

### Push a Feature Branch

```bash
git status --short
git diff
git diff --cached
git push -u origin <branch-name>
```

Only push after confirming the intended commits and branch.

### Update a PR

Inspect the current branch, working tree, and PR target before merging or rebasing.

Do not blindly merge `main` or `testing` into the current branch.

### Sync With a Team Branch

Use the exact branch agreed by the team:

```bash
git fetch origin
git log --oneline HEAD..origin/<target-branch>
```

Review incoming commits before integrating them.

## Anti-Patterns

Avoid:

- Committing directly to a protected branch.
- Staging everything with `git add .`.
- Resetting or cleaning the repository to fix ordinary issues.
- Rebasing shared branches.
- Force-pushing shared branches.
- Deleting branches without inspecting their commits.
- Blindly accepting one side of a conflict.
- Changing the PR base without understanding the branch history.
- Treating every large PR diff as a GitHub display bug.
- Committing `.env` files or credentials.
- Amending commits already shared with collaborators.
- Stashing unrelated work without a clear reason.

## Quick Reference

| Task | Command |
|---|---|
| Check working tree | `git status --short` |
| Current branch | `git branch --show-current` |
| List branches | `git branch -vv` |
| Fetch remote changes | `git fetch origin` |
| View commit history | `git log --oneline --graph -15` |
| View unstaged changes | `git diff` |
| View staged changes | `git diff --cached` |
| Stage specific file | `git add path/to/file` |
| Create branch | `git switch -c branch-name` |
| Switch branch | `git switch branch-name` |
| Merge target branch | `git merge origin/target-branch` |
| Rebase private branch | `git rebase origin/target-branch` |
| Continue merge | `git merge --continue` |
| Continue rebase | `git rebase --continue` |
| Abort merge | `git merge --abort` |
| Abort rebase | `git rebase --abort` |
| Push branch | `git push origin branch-name` |
| Inspect lost commits | `git reflog` |
| Revert commit | `git revert commit-hash` |

## Final Principle

Git operations must preserve the work of every contributor. Inspect first, understand the branch relationships, choose the smallest safe operation, and verify the result.