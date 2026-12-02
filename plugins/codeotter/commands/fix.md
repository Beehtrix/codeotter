---
description: Fetch CodeOtter findings for a PR and apply minimal, tested fixes
argument-hint: "<pr-url-or-number> [repo]"
---

Address CodeOtter review findings for `$ARGUMENTS` (follow the `codeotter-fix` skill):

1. Call `codeotter_get_fix_prompts` (or `codeotter_review_pr` in local mode) for the target PR.
2. Verify each finding against the current files before editing. Skip any finding that does not hold and explain why.
3. Apply the smallest targeted fix per valid finding, respecting `AGENTS.md` / `CLAUDE.md` and team learned rules.
4. Run relevant tests/linters and re-run `codeotter_check_gates` to confirm the fix.
