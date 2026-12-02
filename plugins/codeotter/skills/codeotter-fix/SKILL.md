---
name: codeotter-fix
description: >-
  Fetch stored CodeOtter pull request findings and self-contained fix prompts,
  verify each finding against the current branch, and apply minimal tested fixes.
  Use when addressing CodeOtter review comments or clearing failed merge gates.
---

# CodeOtter Fix Findings

Resolve CodeOtter review findings cleanly without introducing unrelated churn.

## Workflow

1. **Load findings & prompts:**
   - On a connected CodeOtter server, call `codeotter_get_fix_prompts` with `{ pr, repo }` (or `codeotter_get_review` for structured finding objects).
   - In local mode, call `codeotter_review_pr` with `{ pr }` or `codeotter_review_local`.
   - When triaging a team backlog, call `codeotter_review_next` to see the highest-priority open PRs first.

2. **Verify every finding against the actual code:**
   - Read each referenced `file:line` and surrounding context before editing.
   - If a finding is a false positive or already fixed on the branch, skip it and explain why.

3. **Apply minimal fixes:**
   - Follow `AGENTS.md` / `CLAUDE.md` and any rules returned by `codeotter_get_learned_rules`.
   - Make the smallest change needed per finding; do not refactor unrelated code.
   - Add or update tests when the defect is testable, then run the repository's test suite and typecheck.

4. **Re-verify:**
   - Run `codeotter_check_gates` (or `codeotter_review_local`) on the updated diff to confirm findings are cleared and no new regressions were introduced.
