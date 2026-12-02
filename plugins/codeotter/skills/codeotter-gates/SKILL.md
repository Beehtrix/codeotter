---
name: codeotter-gates
description: >-
  Run CodeOtter pre-merge safety gates and structural blast-radius checks before
  committing, pushing, or opening a pull request. Use when verifying merge
  readiness, checking CI gates, or inspecting outside-diff callers.
---

# CodeOtter Pre-Merge Gates

Verify that a branch meets quality thresholds, passes all safety gates, and accounts for downstream callers before pushing or opening a pull request.

## Workflow

1. **Inspect structural impact first (instant, zero model tokens):**
   - Call `codeotter_blast_radius` (pass `{ base: "main" }` for a feature branch or `{ staged: true }` before committing).
   - Note any touched hotspots (`auth`, `crypto`, `payment`, `migration`, `security`, `infra`, `lockfile`) and outside-diff callers.
   - If exported symbols changed signature or semantics, inspect the listed `outsideImpact.callers` sites.

2. **Run merge gates:**
   - Call `codeotter_check_gates` with `{ base, staged, minScore }` (default `minScore: 60`).
   - On a remote CodeOtter server, call `codeotter_get_gates` (with `repo`) to inspect custom blocking checks, and `codeotter_get_review` or `codeotter_review_pr` to evaluate the PR.

3. **Decide and remediate:**
   - If `passed: true`: summarize scores and proceed with commit/push/PR creation.
   - If `passed: false`: list every failing gate and whether quality is below `minScore`. Do **not** bypass failing security or blocking custom gates—propose minimal fixes, apply them if the user approves, and re-run `codeotter_check_gates` until green.
