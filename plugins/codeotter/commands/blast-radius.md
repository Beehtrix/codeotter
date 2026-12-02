---
description: Compute structural blast radius, sensitive hotspots, and outside-diff callers (fast, no LLM)
argument-hint: "[--staged | --base <branch>]"
---

Run `codeotter_blast_radius` on the target described by `$ARGUMENTS` (`staged`, `base`, or working tree).

Summarize:
1. Changed files, added/deleted lines, and touched directories
2. Sensitive hotspots (`auth`, `crypto`, `payment`, `migration`, `security`, `infra`, `lockfile`)
3. Exported symbols modified and their outside-diff callers (`file:line`)
4. Any contract or regression risks that should be verified before merge
