---
description: Run a full CodeOtter dual-engine review on local changes or a PR
argument-hint: "[--staged | --base <branch> | <pr-url-or-number>]"
---

Review the requested target using the `codeotter` MCP tools (follow the `codeotter-review` skill):

- Target argument: `$ARGUMENTS`
- If `$ARGUMENTS` looks like a PR URL or number, call `codeotter_get_review` first (on a server) or `codeotter_review_pr`.
- If `$ARGUMENTS` contains `--staged`, call `codeotter_review_local` with `{ staged: true }`.
- If `$ARGUMENTS` specifies `--base <ref>` or a branch name, call `codeotter_review_local` with `{ base: "<ref>" }`.
- Otherwise call `codeotter_review_local` with `{}` (fall back to `{ staged: true }` if working tree is clean).

Present the scores, failing gates, blast radius/outside callers, and verified findings ordered by severity.
