---
name: codeotter-review
description: >-
  Run a dual-engine CodeOtter code review on local git changes or a pull request
  to obtain calibrated quality/risk scores, blast radius and outside-caller
  impact, pre-merge safety gates, and actionable findings. Use when reviewing
  a branch, staged changes, or an open PR before merge.
---

# CodeOtter Review

Use the connected `codeotter` MCP server to review local diffs or pull requests with CodeOtter's engines (System One calibrated scores/gates when configured + self-checked findings).

## Workflow

1. **Choose the right MCP tool:**
   - Local uncommitted or branch changes: call `codeotter_review_local` with `{ staged: true }` for staged changes, `{ base: "main" }` (or the target branch) for branch diffs, or `{}` for working-tree changes.
   - Raw diff text (or remote server without local git): call `codeotter_review_diff` with `{ diff, title, body }`.
   - Open pull request: call `codeotter_get_review` first on a connected server to read an existing review without re-running models; call `codeotter_review_pr` to run a fresh review.
   - Structural impact only (fast, no LLM): call `codeotter_blast_radius`.

2. **Check repository rules and team learnings:**
   - When connected to a CodeOtter server, optionally call `codeotter_get_learned_rules` for the repository so your follow-up edits respect persistent team rules.
   - `codeotter_review_local` automatically reads `AGENTS.md` and `CLAUDE.md` at the repo root.

3. **Report results concisely to the engineer:**
   - Scores table: Quality, Correctness Risk, Blast Radius, Test Coverage, Readability, PR Hygiene.
   - Any failing pre-merge gates (highlight `security`, `tests`, `guidelines`, and blocking custom checks).
   - Blast radius hotspots and outside-diff callers that may break.
   - Findings ordered by severity (`critical`/`high` → `warning`/`medium` → `suggestion`/`low`), referencing exact `file:line`.

4. **Verify before applying fixes:**
   - Never apply a model finding blindly. Open the referenced file and line first to confirm the bug holds in the current tree.
   - Keep fixes minimal and run the repository's tests after editing.
