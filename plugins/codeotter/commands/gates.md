---
description: Run CodeOtter pre-merge safety gates before pushing or opening a PR
argument-hint: "[--base <branch>] [--min-score <0-100>]"
---

Run CodeOtter pre-merge safety gates (follow the `codeotter-gates` skill):

- Arguments: `$ARGUMENTS`
- Call `codeotter_blast_radius` and `codeotter_check_gates` with the requested `base`/`staged`/`minScore` options.
- Report a clear PASS or BLOCK verdict, list every failed gate and score below threshold, and propose concrete minimal fixes for any blocker.
